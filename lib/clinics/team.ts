import 'server-only';
import { prisma } from '@/app/db';
import { logger } from '@/lib/logger';
import { AuditAction } from '@/lib/audit/audit';
import { isUniqueViolation } from '@/lib/public-handle';
import { Prisma, type ClinicBilling, type ClinicMember } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { clinicCoversWhere } from './access';
import { ClinicError, INVITE_NOT_FOUND } from './errors';
import { askToContinue, graceEnd, type StopReason } from './lifecycle';
import { DAY_MS, INVITE_LIMITS, MAX_CLINICS_PER_PROFESSIONAL } from './options';
import {
  findOwnStripeSubscription,
  isCancelScheduledInStripe,
  setCancelAtPeriodEnd,
} from './ownSubscription';
import { countUsedSeats } from './service';

/**
 * Team of a clinic: invitations by e-mail, accepting, leaving, who pays
 * (docs/specs/clinicas, R3, R4, R4a, R4c; D4, D4a, D4b).
 */

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL || 'https://www.almanaquedafala.com.br';

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function newToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

export function inviteUrl(token: string): string {
  return `${APP_URL}/convite-clinica/${token}`;
}

function inviteExpiry(now: Date): Date {
  return new Date(now.getTime() + INVITE_LIMITS.expiresInDays * DAY_MS);
}

const SEATS_FULL = 'Vagas esgotadas. Remova alguém ou peça mais vagas.';

/** Lock the clinic row so seat counts are consistent (R4a). */
async function lockClinic(
  tx: Prisma.TransactionClient,
  clinicId: string
): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "public"."clinics" WHERE "id" = ${clinicId} FOR UPDATE`;
}

async function assertSeatFree(
  tx: Prisma.TransactionClient,
  clinicId: string,
  seatLimit: number
): Promise<void> {
  if ((await countUsedSeats(tx, clinicId)) >= seatLimit) {
    throw new ClinicError(422, SEATS_FULL);
  }
}

async function requireOwnerClinic(ownerId: string) {
  const clinic = await prisma.clinic.findUnique({ where: { ownerId } });
  if (!clinic) throw new ClinicError(404, 'Cadastre a clínica primeiro.');
  return clinic;
}

/**
 * Hourly invitation limit per clinic (R3). Counted in audit_events, not in
 * clinic_members: cancelling or expiring an invitation deletes its row, which
 * would otherwise give the quota back. Call inside the clinic-locked
 * transaction; records the send when allowed.
 */
async function consumeInviteQuota(
  tx: Prisma.TransactionClient,
  clinicId: string,
  ownerId: string,
  now: Date
): Promise<void> {
  const sent = await tx.auditEvent.count({
    where: {
      action: AuditAction.CLINIC_INVITE_SENT,
      targetType: 'Clinic',
      targetId: clinicId,
      createdAt: { gt: new Date(now.getTime() - 3_600_000) },
    },
  });
  if (sent >= INVITE_LIMITS.perHour) {
    throw new ClinicError(
      429,
      'Muitos convites em pouco tempo. Tente de novo em uma hora.'
    );
  }
  await tx.auditEvent.create({
    data: {
      action: AuditAction.CLINIC_INVITE_SENT,
      actorType: 'USER',
      actorId: ownerId,
      targetType: 'Clinic',
      targetId: clinicId,
    },
  });
}

// ------------------------------------------------------------ owner side

export interface TeamRow {
  id: string;
  status: 'INVITED' | 'ACTIVE';
  billing: ClinicBilling;
  pendingBilling: ClinicBilling | null;
  email: string | null;
  name: string | null;
  handle: string | null;
  invitedAt: string;
  expiresAt: string | null;
  accessUntil: string | null;
  /** When she joined (shown to the owner only after she accepted). */
  acceptedAt: string | null;
  /** Her own subscription ends on this date; then the clinic seat takes over. */
  ownSubscriptionEndsAt: string | null;
}

export interface TeamView {
  seatLimit: number;
  seatsUsed: number;
  members: TeamRow[];
}

/** Team for the owner's panel (R4a). Never shows whether an invitee has an account. */
export async function getTeam(clinicId: string): Promise<TeamView> {
  const now = new Date();
  const clinic = await prisma.clinic.findUniqueOrThrow({
    where: { id: clinicId },
    select: { seatLimit: true },
  });
  const rows = await prisma.clinicMember.findMany({
    where: {
      clinicId,
      OR: [{ status: 'ACTIVE' }, { status: 'INVITED', expiresAt: { gt: now } }],
    },
    orderBy: [{ status: 'asc' }, { invitedAt: 'asc' }],
    include: {
      user: {
        select: {
          fullName: true,
          publicProfile: { select: { slug: true } },
          subscriptions: { select: { currentPeriodEnd: true } },
        },
      },
    },
  });
  return {
    seatLimit: clinic.seatLimit,
    seatsUsed: await countUsedSeats(prisma, clinicId, now),
    members: rows.map((m) => ({
      id: m.id,
      status: m.status as 'INVITED' | 'ACTIVE',
      billing: m.billing,
      pendingBilling: m.pendingBilling,
      // Invited rows show only the address the owner typed.
      email: m.status === 'INVITED' ? m.invitedEmail : null,
      name: m.status === 'ACTIVE' ? (m.user?.fullName ?? null) : null,
      handle:
        m.status === 'ACTIVE' ? (m.user?.publicProfile?.slug ?? null) : null,
      invitedAt: m.invitedAt.toISOString(),
      expiresAt: m.status === 'INVITED' ? m.expiresAt.toISOString() : null,
      accessUntil: m.accessUntil?.toISOString() ?? null,
      acceptedAt: m.acceptedAt?.toISOString() ?? null,
      ownSubscriptionEndsAt:
        m.status === 'ACTIVE' &&
        m.ownCancelScheduled &&
        m.user?.subscriptions?.currentPeriodEnd &&
        m.user.subscriptions.currentPeriodEnd > now
          ? m.user.subscriptions.currentPeriodEnd.toISOString()
          : null,
    })),
  };
}

async function sendInviteEmail(
  to: string,
  clinicName: string,
  token: string,
  billing: ClinicBilling,
  expiresAt: Date
): Promise<void> {
  const { EmailService } = await import('@/services/emailService');
  await EmailService.sendClinicInvite({
    to,
    clinicName,
    inviteUrl: inviteUrl(token),
    billing,
    expiresAt,
  });
}

/**
 * Invite an e-mail (R3). The answer is the same whether the address has an
 * account or not. Only approved, not suspended clinics can invite.
 */
export async function createInvite(
  ownerId: string,
  email: string,
  billing: ClinicBilling
): Promise<{ id: string }> {
  const clinic = await requireOwnerClinic(ownerId);
  if (clinic.status !== 'APPROVED' || clinic.suspended) {
    throw new ClinicError(
      403,
      'Os convites ficam disponíveis depois que a clínica for aprovada.'
    );
  }
  const now = new Date();
  const { token, tokenHash } = newToken();
  const expiresAt = inviteExpiry(now);

  const member = await prisma.$transaction(async (tx) => {
    await lockClinic(tx, clinic.id);
    await consumeInviteQuota(tx, clinic.id, ownerId, now);
    const existing = await tx.clinicMember.findFirst({
      where: {
        clinicId: clinic.id,
        OR: [
          { invitedEmail: email },
          { user: { email: { equals: email, mode: 'insensitive' } } },
        ],
      },
    });
    if (existing && existing.status !== 'ENDED') {
      if (existing.status === 'INVITED' && existing.expiresAt <= now) {
        await tx.clinicMember.delete({ where: { id: existing.id } });
      } else {
        throw new ClinicError(
          409,
          existing.status === 'ACTIVE'
            ? 'Esta profissional já está na equipe.'
            : 'Este e-mail já tem um convite pendente.'
        );
      }
    }
    if (billing === 'CLINIC') {
      await assertSeatFree(tx, clinic.id, clinic.seatLimit);
    }
    const data = {
      invitedEmail: email,
      tokenHash,
      status: 'INVITED' as const,
      billing,
      pendingBilling: null,
      ownCancelScheduled: false,
      invitedAt: now,
      expiresAt,
      acceptedAt: null,
      endedAt: null,
      accessUntil: null,
      continuationAskedAt: null,
      continuationChoice: null,
      reminderSentAt: null,
      endNoticeSentAt: null,
    };
    // A former member is invited again on the same row (unique clinicId+userId).
    return existing?.status === 'ENDED'
      ? tx.clinicMember.update({ where: { id: existing.id }, data })
      : tx.clinicMember.create({ data: { clinicId: clinic.id, ...data } });
  });

  await sendInviteEmail(email, clinic.name, token, billing, expiresAt);
  return { id: member.id };
}

/** New link and e-mail for a pending invitation (counts toward the hourly limit). */
export async function resendInvite(
  ownerId: string,
  memberId: string
): Promise<void> {
  const clinic = await requireOwnerClinic(ownerId);
  const now = new Date();
  const { token, tokenHash } = newToken();
  const expiresAt = inviteExpiry(now);
  const member = await prisma.$transaction(async (tx) => {
    await lockClinic(tx, clinic.id);
    const row = await tx.clinicMember.findFirst({
      where: { id: memberId, clinicId: clinic.id, status: 'INVITED' },
    });
    if (!row?.invitedEmail) throw new ClinicError(404, INVITE_NOT_FOUND);
    await consumeInviteQuota(tx, clinic.id, ownerId, now);
    if (row.expiresAt <= now && row.billing === 'CLINIC') {
      await assertSeatFree(tx, clinic.id, clinic.seatLimit);
    }
    return tx.clinicMember.update({
      where: { id: row.id },
      data: { tokenHash, invitedAt: now, expiresAt },
    });
  });
  await sendInviteEmail(
    member.invitedEmail!,
    clinic.name,
    token,
    member.billing,
    expiresAt
  );
}

/**
 * End a membership. Pending invitations are deleted. An active member paid
 * by a clinic that still covers her keeps GRACE_DAYS of access and gets the
 * "quer continuar?" question (R4c, R4d).
 */
async function endMembership(
  member: ClinicMember,
  reason: StopReason
): Promise<void> {
  if (member.status === 'INVITED') {
    await prisma.clinicMember.delete({ where: { id: member.id } });
    return;
  }
  if (member.status !== 'ACTIVE') return;
  const now = new Date();
  const covered =
    member.billing === 'CLINIC' &&
    (await prisma.clinic.count({
      where: { id: member.clinicId, ...clinicCoversWhere(now) },
    })) > 0;
  const keepRow = covered || member.ownCancelScheduled;
  if (!keepRow) {
    await prisma.clinicMember.delete({ where: { id: member.id } });
    return;
  }
  // Keep the earlier date if the clinic had already stopped paying.
  const end = graceEnd(now);
  const accessUntil =
    member.accessUntil && member.accessUntil < end ? member.accessUntil : end;
  await prisma.clinicMember.update({
    where: { id: member.id },
    data: { status: 'ENDED', endedAt: now, pendingBilling: null },
  });
  if (covered) await askToContinue([member.id], accessUntil, reason);
}

/** Owner removes a member or cancels an invitation (R4, R4a). */
export async function removeMember(
  ownerId: string,
  memberId: string
): Promise<void> {
  const clinic = await requireOwnerClinic(ownerId);
  const member = await prisma.clinicMember.findFirst({
    where: { id: memberId, clinicId: clinic.id, status: { not: 'ENDED' } },
  });
  if (!member) throw new ClinicError(404, INVITE_NOT_FOUND);
  await endMembership(member, 'removed');
}

/**
 * Owner switches who pays (R4c). CLINIC -> SELF frees the seat with grace.
 * SELF -> CLINIC on an active member waits for her acceptance; on a pending
 * invitation it applies at once (she has not accepted anything yet).
 */
export async function changeBilling(
  ownerId: string,
  memberId: string,
  billing: ClinicBilling
): Promise<void> {
  const clinic = await requireOwnerClinic(ownerId);
  const member = await prisma.clinicMember.findFirst({
    where: { id: memberId, clinicId: clinic.id, status: { not: 'ENDED' } },
    include: { user: { select: { email: true, fullName: true } } },
  });
  if (!member) throw new ClinicError(404, INVITE_NOT_FOUND);
  if (member.billing === billing && !member.pendingBilling) return;

  if (billing === 'SELF') {
    await prisma.clinicMember.update({
      where: { id: member.id },
      data: { billing: 'SELF', pendingBilling: null },
    });
    if (member.status === 'ACTIVE' && member.billing === 'CLINIC') {
      const now = new Date();
      const covered =
        (await prisma.clinic.count({
          where: { id: clinic.id, ...clinicCoversWhere(now) },
        })) > 0;
      if (covered) {
        await askToContinue([member.id], graceEnd(now), 'billing_self');
      }
    }
    return;
  }

  await prisma.$transaction(async (tx) => {
    await lockClinic(tx, clinic.id);
    await assertSeatFree(tx, clinic.id, clinic.seatLimit);
    if (member.status === 'INVITED') {
      await tx.clinicMember.update({
        where: { id: member.id },
        data: { billing: 'CLINIC' },
      });
      return;
    }
    // Holds the seat until she answers; counted as CLINIC below via pendingBilling.
    await tx.clinicMember.update({
      where: { id: member.id },
      data: { pendingBilling: 'CLINIC' },
    });
  });
  if (member.status === 'ACTIVE' && member.user) {
    const { EmailService } = await import('@/services/emailService');
    await EmailService.sendClinicBillingRequest({
      to: member.user.email,
      userName: member.user.fullName,
      clinicName: clinic.name,
    });
  }
}

// ----------------------------------------------------- professional side

export interface ReceivedInvite {
  id: string;
  clinicId: string;
  clinicName: string;
  clinicHandle: string;
  billing: ClinicBilling;
  /** Billing change on an existing membership, not a new invitation. */
  billingChange: boolean;
  expiresAt: string;
  /** Her own Stripe subscription ends on this date if she accepts (R4c). */
  ownSubscriptionEndsAt: string | null;
}

export interface MyClinic {
  id: string;
  clinicId: string;
  clinicName: string;
  clinicHandle: string;
  status: 'ACTIVE' | 'ENDED';
  billing: ClinicBilling;
  accessUntil: string | null;
  continuationAskedAt: string | null;
  continuationChoice: string | null;
  canKeepOwn: boolean;
}

/** Invitation rows addressed to this user (by confirmed e-mail or link). */
function receivedWhere(
  userId: string,
  email: string,
  now: Date
): Prisma.ClinicMemberWhereInput {
  return {
    OR: [
      {
        status: 'INVITED',
        expiresAt: { gt: now },
        OR: [{ userId }, { userId: null, invitedEmail: email.toLowerCase() }],
      },
      { status: 'ACTIVE', userId, pendingBilling: 'CLINIC' },
    ],
  };
}

export async function getMyClinics(
  userId: string,
  verifiedEmail: string
): Promise<{ invites: ReceivedInvite[]; clinics: MyClinic[] }> {
  const now = new Date();
  const [invites, memberships, own] = await Promise.all([
    prisma.clinicMember.findMany({
      where: receivedWhere(userId, verifiedEmail, now),
      include: { clinic: { select: { name: true, handle: true } } },
      orderBy: { invitedAt: 'desc' },
      take: 20,
    }),
    prisma.clinicMember.findMany({
      where: { userId, status: { in: ['ACTIVE', 'ENDED'] } },
      include: { clinic: { select: { name: true, handle: true } } },
      orderBy: { acceptedAt: 'asc' },
      take: 20,
    }),
    findOwnStripeSubscription(userId, now),
  ]);
  return {
    invites: invites.map((m) => {
      const paid = m.billing === 'CLINIC' || m.pendingBilling === 'CLINIC';
      return {
        id: m.id,
        clinicId: m.clinicId,
        clinicName: m.clinic.name,
        clinicHandle: m.clinic.handle,
        billing: m.pendingBilling ?? m.billing,
        billingChange: m.status === 'ACTIVE',
        expiresAt: m.expiresAt.toISOString(),
        ownSubscriptionEndsAt: paid && own ? own.periodEnd.toISOString() : null,
      };
    }),
    clinics: memberships
      .filter(
        (m) =>
          m.status === 'ACTIVE' ||
          (m.accessUntil && m.accessUntil > now) ||
          m.ownCancelScheduled
      )
      .map((m) => ({
        id: m.id,
        clinicId: m.clinicId,
        clinicName: m.clinic.name,
        clinicHandle: m.clinic.handle,
        status: m.status as 'ACTIVE' | 'ENDED',
        billing: m.billing,
        accessUntil: m.accessUntil?.toISOString() ?? null,
        continuationAskedAt: m.continuationAskedAt?.toISOString() ?? null,
        continuationChoice: m.continuationChoice,
        canKeepOwn: m.ownCancelScheduled && !!own,
      })),
  };
}

/** Invitation behind a link (public page). Null when unknown or expired. */
export async function findInviteByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const row = await prisma.clinicMember.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { clinic: { select: { name: true, handle: true } } },
  });
  if (!row || row.status !== 'INVITED') return null;
  return {
    id: row.id,
    clinicName: row.clinic.name,
    clinicHandle: row.clinic.handle,
    billing: row.billing,
    expired: row.expiresAt <= new Date(),
    invitedEmail: row.invitedEmail,
  };
}

const OWN_CANCEL_REQUIRED =
  'Confirme que entendeu o que acontece com a sua assinatura atual.';

/**
 * Accept an invitation or a billing change (R4, R4c). The link only binds
 * when the confirmed primary e-mail matches the invitation (D4). With "A
 * clínica paga" and an own Stripe subscription, the cancellation at period
 * end is scheduled first, only with `confirmOwnCancel`, and undone if the
 * database write fails (D4b).
 */
export async function acceptInvite(params: {
  userId: string;
  verifiedEmail: string;
  memberId: string;
  confirmOwnCancel: boolean;
  /**
   * "Entrar e manter a minha assinatura": join a "A clínica paga" invitation
   * as "Só vincular" (no seat, her billing untouched).
   */
  keepOwn?: boolean;
}): Promise<AcceptOutcome> {
  const now = new Date();
  const member = await prisma.clinicMember.findFirst({
    where: {
      id: params.memberId,
      ...receivedWhere(params.userId, params.verifiedEmail, now),
    },
    include: { clinic: true },
  });
  if (!member) {
    const expired = await prisma.clinicMember.count({
      where: {
        id: params.memberId,
        status: 'INVITED',
        expiresAt: { lte: now },
        OR: [
          { userId: params.userId },
          { invitedEmail: params.verifiedEmail.toLowerCase() },
        ],
      },
    });
    if (expired) {
      throw new ClinicError(
        410,
        'Este convite expirou. Peça um novo à clínica.'
      );
    }
    throw new ClinicError(404, INVITE_NOT_FOUND);
  }
  if (member.clinic.status !== 'APPROVED' || member.clinic.suspended) {
    throw new ClinicError(
      403,
      'Esta clínica não está aceitando a equipe agora.'
    );
  }

  const isBillingChange = member.status === 'ACTIVE';
  // Billing change answered with "keep mine" = decline the change.
  if (isBillingChange && params.keepOwn) {
    await prisma.clinicMember.update({
      where: { id: member.id },
      data: { pendingBilling: null },
    });
    await notifyOwnerOfAcceptance(member.clinicId, params.userId, {
      result: 'self',
      ownSubscriptionEndsAt: null,
    });
    return {
      result: 'self',
      ownCancelScheduled: false,
      ownSubscriptionEndsAt: null,
    };
  }
  const paid =
    !params.keepOwn &&
    (isBillingChange
      ? member.pendingBilling === 'CLINIC'
      : member.billing === 'CLINIC');

  if (!isBillingChange) {
    const clinics = await prisma.clinicMember.count({
      where: { userId: params.userId, status: 'ACTIVE' },
    });
    if (clinics >= MAX_CLINICS_PER_PROFESSIONAL) {
      throw new ClinicError(
        422,
        `Você já está em ${MAX_CLINICS_PER_PROFESSIONAL} clínicas. Saia de uma antes de aceitar.`
      );
    }
  }
  if (paid) {
    const otherSeat = await prisma.clinicMember.count({
      where: {
        userId: params.userId,
        status: 'ACTIVE',
        billing: 'CLINIC',
        NOT: { id: member.id },
      },
    });
    if (otherSeat) {
      throw new ClinicError(
        422,
        'Outra clínica já paga o seu acesso. Você pode entrar nesta equipe com "Só vincular".'
      );
    }
  }

  // Own subscription (D4b): decide before touching anything.
  let own = paid ? await findOwnStripeSubscription(params.userId, now) : null;
  if (own && (await isCancelScheduledInStripe(own.stripeId))) {
    own = null; // already ends at the period end: nothing to change
  }
  if (own && !params.confirmOwnCancel) {
    throw new ClinicError(400, OWN_CANCEL_REQUIRED, {
      ownSubscriptionEndsAt: own.periodEnd.toISOString(),
    });
  }
  if (own) {
    try {
      await setCancelAtPeriodEnd(own.stripeId, true);
    } catch (error) {
      logger.error('clinics', 'Stripe cancel_at_period_end failed', error, {
        memberId: member.id,
      });
      throw new ClinicError(
        502,
        'Não foi possível atualizar a sua assinatura agora. Nada foi alterado; tente de novo.'
      );
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (paid) {
        await lockClinic(tx, member.clinicId);
      }
      await tx.clinicMember.update({
        where: { id: member.id },
        data: isBillingChange
          ? {
              billing: 'CLINIC',
              pendingBilling: null,
              ownCancelScheduled: own ? true : member.ownCancelScheduled,
              accessUntil: null,
              continuationAskedAt: null,
              continuationChoice: null,
            }
          : {
              userId: params.userId,
              status: 'ACTIVE',
              acceptedAt: now,
              invitedEmail: null, // LGPD: no longer needed
              tokenHash: null,
              ownCancelScheduled: !!own,
              // Joined keeping her own subscription: frees the reserved seat.
              ...(params.keepOwn ? { billing: 'SELF' as const } : {}),
            },
      });
    });
  } catch (error) {
    if (own) {
      try {
        await setCancelAtPeriodEnd(own.stripeId, false);
      } catch (undoError) {
        logger.error(
          'clinics',
          'Failed to undo cancel_at_period_end',
          undoError,
          {
            memberId: member.id,
          }
        );
      }
    }
    if (isUniqueViolation(error)) {
      throw new ClinicError(
        422,
        'Outra clínica já paga o seu acesso. Você pode entrar nesta equipe com "Só vincular".'
      );
    }
    throw error;
  }
  const outcome: AcceptOutcome = {
    result: !paid ? 'self' : own ? 'paid_after_own' : 'paid',
    ownCancelScheduled: !!own,
    ownSubscriptionEndsAt: own?.periodEnd ?? null,
  };
  await notifyOwnerOfAcceptance(member.clinicId, params.userId, outcome);
  return outcome;
}

export interface AcceptOutcome {
  /**
   * paid: the clinic pays from now on; paid_after_own: her own subscription
   * runs until the date, then the clinic seat; self: she keeps paying herself.
   */
  result: 'paid' | 'paid_after_own' | 'self';
  ownCancelScheduled: boolean;
  ownSubscriptionEndsAt: Date | null;
}

/**
 * Tell the owner how the acceptance turned out. Only after she accepted, so
 * the clinic never learns whether an address had an account before (R3).
 * Best effort: a failed e-mail never undoes the acceptance.
 */
async function notifyOwnerOfAcceptance(
  clinicId: string,
  userId: string,
  outcome: Pick<AcceptOutcome, 'result' | 'ownSubscriptionEndsAt'>
): Promise<void> {
  try {
    const [clinic, member] = await Promise.all([
      prisma.clinic.findUnique({
        where: { id: clinicId },
        select: {
          name: true,
          owner: { select: { email: true, fullName: true } },
        },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true },
      }),
    ]);
    if (!clinic || !member) return;
    const { EmailService } = await import('@/services/emailService');
    await EmailService.sendClinicInviteAccepted({
      to: clinic.owner.email,
      ownerName: clinic.owner.fullName,
      memberName: member.fullName,
      clinicName: clinic.name,
      result: outcome.result,
      ownSubscriptionEndsAt: outcome.ownSubscriptionEndsAt,
    });
  } catch (error) {
    logger.error('clinics', 'Failed to notify owner of acceptance', error, {
      clinicId,
    });
  }
}

/** Decline an invitation or a billing change (R4). The clinic is not told why. */
export async function declineInvite(params: {
  userId: string;
  verifiedEmail: string;
  memberId: string;
}): Promise<void> {
  const member = await prisma.clinicMember.findFirst({
    where: {
      id: params.memberId,
      ...receivedWhere(params.userId, params.verifiedEmail, new Date()),
    },
  });
  if (!member) throw new ClinicError(404, INVITE_NOT_FOUND);
  if (member.status === 'ACTIVE') {
    await prisma.clinicMember.update({
      where: { id: member.id },
      data: { pendingBilling: null },
    });
    return;
  }
  await prisma.clinicMember.delete({ where: { id: member.id } });
}

/** The professional leaves a clinic (R4). */
export async function leaveClinic(
  userId: string,
  clinicId: string
): Promise<void> {
  const member = await prisma.clinicMember.findFirst({
    where: { clinicId, userId, status: 'ACTIVE' },
  });
  if (!member) throw new ClinicError(404, 'Você não está nesta clínica.');
  await endMembership(member, 'left');
}

/** Undo the cancellation scheduled when she accepted (R4c, D4b). */
export async function keepOwnSubscription(
  userId: string,
  clinicId: string
): Promise<void> {
  const member = await prisma.clinicMember.findFirst({
    where: {
      clinicId,
      userId,
      ownCancelScheduled: true,
      // Only once the clinic stopped paying for her or she left (R4c).
      OR: [{ status: 'ENDED' }, { continuationAskedAt: { not: null } }],
    },
  });
  const own = await findOwnStripeSubscription(userId);
  if (!member || !own) {
    throw new ClinicError(
      409,
      'Não há cancelamento agendado para desfazer, ou o período já terminou.'
    );
  }
  try {
    await setCancelAtPeriodEnd(own.stripeId, false);
  } catch (error) {
    logger.error('clinics', 'Stripe undo cancel failed', error, {
      memberId: member.id,
    });
    throw new ClinicError(
      502,
      'Não foi possível atualizar a sua assinatura agora. Tente de novo.'
    );
  }
  await prisma.clinicMember.update({
    where: { id: member.id },
    data: {
      ownCancelScheduled: false,
      continuationChoice: 'OWN_SUBSCRIPTION',
      // She pays herself from now on; the clinic seat is freed.
      ...(member.status === 'ACTIVE' ? { billing: 'SELF' as const } : {}),
    },
  });
}

/** "Continuar com a conta gratuita" (R4d). */
export async function chooseFreeAccount(
  userId: string,
  clinicId: string
): Promise<void> {
  const result = await prisma.clinicMember.updateMany({
    where: {
      clinicId,
      userId,
      continuationAskedAt: { not: null },
      accessUntil: { gt: new Date() },
    },
    data: { continuationChoice: 'FREE_ACCOUNT' },
  });
  if (!result.count) {
    throw new ClinicError(
      409,
      'Não há nenhuma escolha pendente nesta clínica.'
    );
  }
}

/** Access end date for the checkout trial (R4d): latest open question. */
export async function pendingClinicAccessEnd(
  userId: string,
  now: Date = new Date()
): Promise<Date | null> {
  const row = await prisma.clinicMember.findFirst({
    where: {
      userId,
      continuationAskedAt: { not: null },
      accessUntil: { gt: now },
    },
    orderBy: { accessUntil: 'desc' },
    select: { accessUntil: true },
  });
  return row?.accessUntil ?? null;
}

/** Checkout completed with origin "clinic": she now pays herself (R4d). */
export async function onOwnSubscriptionStarted(userId: string): Promise<void> {
  await prisma.clinicMember.updateMany({
    where: { userId, continuationAskedAt: { not: null } },
    data: {
      continuationChoice: 'OWN_SUBSCRIPTION',
      billing: 'SELF',
      pendingBilling: null,
    },
  });
}
