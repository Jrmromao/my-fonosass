import { requireClinic } from './permissions';
import type { EventMetadata } from '@/lib/account/eventTypes';
import { recordAccountEvent } from '@/lib/account/history';
import 'server-only';
import { prisma } from '@/app/db';
import { logger } from '@/lib/logger';
import { AuditAction } from '@/lib/audit/audit';
import { isUniqueViolation } from '@/lib/public-handle';
import { Prisma, type ClinicBilling, type ClinicMember } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { clinicCoversWhere, clinicPayingWhere } from './access';
import { ClinicError, INVITE_NOT_FOUND } from './errors';
import { askToContinue, graceEnd, type StopReason } from './lifecycle';
import { DAY_MS, INVITE_LIMITS, MAX_CLINICS_PER_PROFESSIONAL } from './options';
import {
  findOwnStripeSubscription,
  isCancelScheduledInStripe,
  setCancelAtPeriodEnd,
  cancelOverdueSubscription,
  findOwnBilling,
  type OwnBilling,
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

const requireTeamClinic = (userId: string) => requireClinic(userId, 'team');

/** Who acted, when it was not the responsible person (shown in the history). */
const byActor = (actorId: string, ownerId: string): EventMetadata =>
  actorId === ownerId ? {} : { actorUserId: actorId };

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
  /** The owner herself on her team: her subscription is what pays the clinic. */
  isOwner?: boolean;
  role?: 'PROFESSIONAL' | 'ADMIN';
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
export async function getTeam(
  clinicId: string,
  viewer: 'responsible' | 'admin' = 'responsible'
): Promise<TeamView> {
  const now = new Date();
  const clinic = await prisma.clinic.findUniqueOrThrow({
    where: { id: clinicId },
    select: { seatLimit: true, ownerId: true },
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
      isOwner: m.userId === clinic.ownerId,
      role: m.role,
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
      // Her own payments are not an administrator's business.
      ownSubscriptionEndsAt:
        viewer === 'responsible' &&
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
  const clinic = await requireTeamClinic(ownerId);
  if (billing === 'CLINIC') await requireClinic(ownerId, 'billing');
  if (clinic.status !== 'APPROVED' || clinic.suspended) {
    throw new ClinicError(
      403,
      'Os convites ficam disponíveis depois que a clínica for aprovada.'
    );
  }
  if (billing === 'CLINIC') {
    const own = await prisma.user.count({
      where: {
        id: clinic.ownerId,
        email: { equals: email, mode: 'insensitive' },
      },
    });
    if (own) throw new ClinicError(422, OWNER_PAYS_HERSELF);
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
      const expiredInvite =
        existing.status === 'INVITED' && existing.expiresAt <= now;
      if (!expiredInvite) {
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
    // A former member keeps what she was promised until she accepts.
    const keepPromise = existing !== null && holdsPromise(existing, now);
    if (existing?.status === 'INVITED' && !keepPromise) {
      await tx.clinicMember.delete({ where: { id: existing.id } });
    }
    const reset = {
      role: 'PROFESSIONAL' as const,
      ownCancelScheduled: false,
      endedAt: null,
      accessUntil: null,
      continuationAskedAt: null,
      continuationChoice: null,
      reminderSentAt: null,
      endNoticeSentAt: null,
    };
    const data = {
      invitedEmail: email,
      tokenHash,
      status: 'INVITED' as const,
      billing,
      pendingBilling: null,
      invitedAt: now,
      expiresAt,
      acceptedAt: null,
      ...(keepPromise ? {} : reset),
    };
    // A former member is invited again on the same row (unique clinicId+userId).
    return existing && (existing.status === 'ENDED' || keepPromise)
      ? tx.clinicMember.update({ where: { id: existing.id }, data })
      : tx.clinicMember.create({ data: { clinicId: clinic.id, ...data } });
  });

  await recordAccountEvent({
    userId: clinic.ownerId,
    clinicId: clinic.id,
    type: 'clinic_invite_sent',
    metadata: {
      paid: billing === 'CLINIC',
      ...byActor(ownerId, clinic.ownerId),
    },
  });
  // On her own history, if the address already has an account. The clinic
  // never sees it, so it learns nothing about the address (R3).
  const invited = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  });
  if (invited) {
    await recordAccountEvent({
      userId: invited.id,
      type: 'invite_received',
      metadata: { clinicName: clinic.name },
    });
  }
  await sendInviteEmail(email, clinic.name, token, billing, expiresAt);
  return { id: member.id };
}

/** New link and e-mail for a pending invitation (counts toward the hourly limit). */
export async function resendInvite(
  ownerId: string,
  memberId: string
): Promise<void> {
  const clinic = await requireTeamClinic(ownerId);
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

/** The departure, on her history and on the clinic's. */
async function recordDeparture(
  member: ClinicMember,
  reason: StopReason,
  actorId: string
): Promise<void> {
  if (!member.userId) return;
  const left = reason === 'left';
  const clinic = await prisma.clinic.findUnique({
    where: { id: member.clinicId },
    select: { id: true, name: true, ownerId: true },
  });
  if (!clinic) return;
  await recordAccountEvent({
    userId: member.userId,
    type: left ? 'left_clinic' : 'removed_from_clinic',
    metadata: { clinicName: clinic.name },
  });
  await recordAccountEvent({
    userId: clinic.ownerId,
    clinicId: clinic.id,
    type: left ? 'clinic_member_left' : 'clinic_member_removed',
    metadata: {
      memberUserId: member.userId,
      ...(left ? {} : byActor(actorId, clinic.ownerId)),
    },
  });
}

/** Access or a choice a former member was promised and still holds. */
function holdsPromise(member: ClinicMember, now: Date): boolean {
  return (
    member.userId !== null &&
    (member.ownCancelScheduled ||
      (member.accessUntil !== null && member.accessUntil > now))
  );
}

/**
 * Drop a pending invitation. One sent to a former member returns her row to
 * ENDED, so the promise made to her survives.
 */
async function releaseInvite(member: ClinicMember, now: Date): Promise<void> {
  if (!holdsPromise(member, now)) {
    await prisma.clinicMember.delete({ where: { id: member.id } });
    return;
  }
  await prisma.clinicMember.update({
    where: { id: member.id },
    data: {
      status: 'ENDED',
      endedAt: member.endedAt ?? now,
      invitedEmail: null,
      tokenHash: null,
      pendingBilling: null,
    },
  });
}

/**
 * End a membership. Pending invitations are dropped. An active member paid
 * by a clinic that still covers her keeps GRACE_DAYS of access and gets the
 * "quer continuar?" question (R4c, R4d).
 */
async function endMembership(
  member: ClinicMember,
  reason: StopReason,
  actorId: string
): Promise<void> {
  if (member.status === 'INVITED') {
    await releaseInvite(member, new Date());
    return;
  }
  if (member.status !== 'ACTIVE') return;
  await recordDeparture(member, reason, actorId);
  const now = new Date();
  const covered =
    member.billing === 'CLINIC' &&
    (await prisma.clinic.count({
      where: { id: member.clinicId, ...clinicCoversWhere(now) },
    })) > 0;
  // Keeps the row of someone moved to "Só vincular" while still in grace.
  const keepRow = covered || holdsPromise(member, now);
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
    data: {
      status: 'ENDED',
      endedAt: now,
      pendingBilling: null,
      role: 'PROFESSIONAL',
    },
  });
  if (covered) await askToContinue([member.id], accessUntil, reason);
}

/** Owner removes a member or cancels an invitation (R4, R4a). */
export async function removeMember(
  ownerId: string,
  memberId: string
): Promise<void> {
  const clinic = await requireTeamClinic(ownerId);
  const member = await prisma.clinicMember.findFirst({
    where: { id: memberId, clinicId: clinic.id, status: { not: 'ENDED' } },
  });
  if (!member) throw new ClinicError(404, INVITE_NOT_FOUND);
  // Only the responsible removes an administrator or herself from the team.
  if (member.role === 'ADMIN' || member.userId === clinic.ownerId) {
    await requireClinic(ownerId, 'roles');
  }
  await endMembership(member, 'removed', ownerId);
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
  const clinic = await requireClinic(ownerId, 'billing');
  const member = await prisma.clinicMember.findFirst({
    where: { id: memberId, clinicId: clinic.id, status: { not: 'ENDED' } },
    include: { user: { select: { email: true, fullName: true } } },
  });
  if (!member) throw new ClinicError(404, INVITE_NOT_FOUND);
  if (member.billing === billing && !member.pendingBilling) return;

  const recordChange = async () => {
    if (!member.userId) return;
    await recordAccountEvent({
      userId: ownerId,
      clinicId: clinic.id,
      type: 'clinic_billing_changed',
      metadata: { memberUserId: member.userId, billing },
    });
  };

  if (billing === 'SELF') {
    await prisma.clinicMember.update({
      where: { id: member.id },
      data: { billing: 'SELF', pendingBilling: null },
    });
    await recordChange();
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

  if (member.userId && (await ownsAClinic(member.userId))) {
    throw new ClinicError(422, OWNER_PAYS_HERSELF);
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
  await recordChange();
  if (member.status === 'ACTIVE' && member.userId) {
    await recordAccountEvent({
      userId: member.userId,
      type: 'billing_requested',
      metadata: { clinicName: clinic.name },
      email: true,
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
  /** An unpaid charge of hers is cancelled if she accepts. */
  ownSubscriptionOverdue: boolean;
}

export interface MyClinic {
  id: string;
  clinicId: string;
  clinicName: string;
  clinicHandle: string;
  role?: 'PROFESSIONAL' | 'ADMIN';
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
  const [invites, memberships, own, overdue] = await Promise.all([
    prisma.clinicMember.findMany({
      where: receivedWhere(userId, verifiedEmail, now),
      include: { clinic: { select: { name: true, handle: true } } },
      orderBy: { invitedAt: 'desc' },
      take: 20,
    }),
    prisma.clinicMember.findMany({
      where: {
        userId,
        OR: [
          { status: { in: ['ACTIVE', 'ENDED'] } },
          // Invited again while still holding the earlier promise.
          { status: 'INVITED', accessUntil: { gt: now } },
          { status: 'INVITED', ownCancelScheduled: true },
        ],
      },
      include: { clinic: { select: { name: true, handle: true } } },
      orderBy: { acceptedAt: 'asc' },
      take: 20,
    }),
    findOwnStripeSubscription(userId, now),
    // PRO but not active: an overdue or pending charge (ended ones are FREE).
    prisma.subscription.count({
      where: {
        userId,
        tier: 'PRO',
        status: { not: 'ACTIVE' },
        paymentId: { not: null },
      },
    }),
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
        ownSubscriptionOverdue: paid && overdue > 0,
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
        role: m.role,
        status:
          m.status === 'ACTIVE' ? ('ACTIVE' as const) : ('ENDED' as const),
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
const CLINIC_NOT_PAYING =
  'A clínica não está com o pagamento em dia para incluir você agora. Nada mudou na sua assinatura; tente mais tarde.';
// Her own subscription is what pays a clinic: a seat would cancel it.
const OWNER_PAYS_HERSELF =
  'Quem é responsável por uma clínica mantém a própria assinatura. Na equipe, use a opção "Só vincular".';

async function ownsAClinic(userId: string): Promise<boolean> {
  return (await prisma.clinic.count({ where: { ownerId: userId } })) > 0;
}

const STRIPE_UNAVAILABLE =
  'Não foi possível atualizar a sua assinatura agora. Nada foi alterado; tente de novo.';

/**
 * The owner's subscription is active now and is not set to end. An unreachable
 * Stripe counts as not in good standing.
 */
async function isClinicInGoodStanding(
  clinic: { id: string; ownerId: string },
  now: Date
): Promise<boolean> {
  const paying = await prisma.clinic.count({
    where: { id: clinic.id, ...clinicPayingWhere(now) },
  });
  if (!paying) return false;
  try {
    const owner = await findOwnStripeSubscription(clinic.ownerId, now);
    return !owner || !(await isCancelScheduledInStripe(owner.stripeId));
  } catch (error) {
    logger.error('clinics', 'Owner subscription lookup failed', error, {
      clinicId: clinic.id,
    });
    return false;
  }
}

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

  if (paid && (await ownsAClinic(params.userId))) {
    throw new ClinicError(422, OWNER_PAYS_HERSELF);
  }

  // A seat is only worth giving up her own subscription if the clinic pays.
  if (paid && !(await isClinicInGoodStanding(member.clinic, now))) {
    throw new ClinicError(409, CLINIC_NOT_PAYING);
  }

  // Own subscription (D4b): decide before touching anything.
  let billing: OwnBilling | null = null;
  if (paid) {
    try {
      billing = await findOwnBilling(params.userId, now);
    } catch (error) {
      logger.error('clinics', 'Stripe subscription lookup failed', error, {
        memberId: member.id,
      });
      throw new ClinicError(502, STRIPE_UNAVAILABLE);
    }
  }
  if (billing && !params.confirmOwnCancel) {
    throw new ClinicError(400, OWN_CANCEL_REQUIRED, {
      ...(billing.kind === 'renewing'
        ? { ownSubscriptionEndsAt: billing.periodEnd.toISOString() }
        : {}),
    });
  }
  // Before the database: it cannot be undone, and she had no access from it,
  // so the worst case is an unaccepted invitation and no pending charge.
  if (billing?.kind === 'overdue') {
    try {
      await cancelOverdueSubscription(billing.stripeId);
    } catch (error) {
      logger.error('clinics', 'Stripe cancel of overdue failed', error, {
        memberId: member.id,
      });
      throw new ClinicError(502, STRIPE_UNAVAILABLE);
    }
  }
  const own = billing?.kind === 'renewing' ? billing : null;
  if (own) {
    try {
      await setCancelAtPeriodEnd(own.stripeId, true);
    } catch (error) {
      logger.error('clinics', 'Stripe cancel_at_period_end failed', error, {
        memberId: member.id,
      });
      throw new ClinicError(502, STRIPE_UNAVAILABLE);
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
              ownCancelScheduled: own ? true : member.ownCancelScheduled,
              endedAt: null,
              // The seat replaces the grace period; "Só vincular" keeps it.
              ...(paid
                ? {
                    accessUntil: null,
                    continuationAskedAt: null,
                    continuationChoice: null,
                    reminderSentAt: null,
                    endNoticeSentAt: null,
                  }
                : {}),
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
  const overdueCancelled = billing?.kind === 'overdue';
  await recordAccountEvent({
    userId: params.userId,
    type: paid ? 'seat_accepted' : 'joined_clinic',
    metadata: {
      clinicName: member.clinic.name,
      until: outcome.ownSubscriptionEndsAt?.toISOString() ?? null,
      overdueCancelled,
    },
    // Only when her own subscription changes: otherwise nothing to warn about.
    email: paid && (outcome.ownCancelScheduled || overdueCancelled),
  });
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
    const clinic = await prisma.clinic.findUnique({
      where: { id: clinicId },
      select: { name: true, ownerId: true },
    });
    if (!clinic) return;
    await recordAccountEvent({
      userId: clinic.ownerId,
      clinicId,
      type: 'clinic_member_joined',
      metadata: {
        memberUserId: userId,
        clinicName: clinic.name,
        paid: outcome.result !== 'self',
        result: outcome.result,
        until: outcome.ownSubscriptionEndsAt?.toISOString() ?? null,
      },
      email: true,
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
  await releaseInvite(member, new Date());
  const clinic = await prisma.clinic.findUnique({
    where: { id: member.clinicId },
    select: { name: true },
  });
  await recordAccountEvent({
    userId: params.userId,
    type: 'invite_declined',
    metadata: { clinicName: clinic?.name ?? null },
  });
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
  await endMembership(member, 'left', userId);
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
      // INVITED: a former member invited again (only she has the flag there).
      OR: [
        { status: { in: ['ENDED', 'INVITED'] } },
        { continuationAskedAt: { not: null } },
      ],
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
  await recordAccountEvent({ userId, type: 'kept_own_subscription' });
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
  await recordAccountEvent({ userId, type: 'chose_free' });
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

/**
 * Promote a team member to administrator or back (R1). Only the responsible.
 */
export async function setMemberRole(
  actorId: string,
  memberId: string,
  role: 'ADMIN' | 'PROFESSIONAL'
): Promise<void> {
  const clinic = await requireClinic(actorId, 'roles');
  const member = await prisma.clinicMember.findFirst({
    where: { id: memberId, clinicId: clinic.id, status: 'ACTIVE' },
  });
  if (!member?.userId || member.userId === clinic.ownerId) {
    throw new ClinicError(404, 'Profissional não encontrada na equipe.');
  }
  if (member.role === role) return;
  const taken = 'Esta profissional já administra outra clínica.';
  if (role === 'ADMIN' && (await ownsAClinic(member.userId))) {
    throw new ClinicError(422, taken);
  }
  try {
    await prisma.clinicMember.update({
      where: { id: member.id },
      data: { role },
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ClinicError(422, taken);
    throw error;
  }
  const granted = role === 'ADMIN';
  await recordAccountEvent({
    userId: member.userId,
    type: granted ? 'role_granted' : 'role_removed',
    metadata: { clinicName: clinic.name },
    email: true,
  });
  await recordAccountEvent({
    userId: clinic.ownerId,
    clinicId: clinic.id,
    type: granted ? 'clinic_role_granted' : 'clinic_role_removed',
    metadata: { memberUserId: member.userId },
  });
}
