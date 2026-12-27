import 'server-only';
import { prisma } from '@/app/db';
import { getClientIp } from '@/lib/security/clientIp';
import type { AuditActorType, Prisma } from '@prisma/client';
import { logger } from '@/lib/logger';

/**
 * Append-only audit trail. Two rules keep it LGPD-safe:
 *  1. ids and action codes only: never names, emails or free text;
 *  2. it can never break the request it describes (errors are swallowed).
 */

/**
 * Months an event is kept. Must match what /lgpd publishes under "Logs de
 * Sistema" (6 meses, the Marco Civil da Internet art. 15 minimum for access
 * logs). If you raise it, change that line on app/lgpd/page.tsx too.
 */
export const AUDIT_RETENTION_MONTHS = 6;

/** Closed list of action codes (keeps the trail searchable and consistent). */
export const AuditAction = {
  WAITING_LIST_READ: 'admin.waiting_list.read',
  LEADS_READ: 'admin.leads.read',
  CORRECTION_RESOLVE: 'admin.correction_request.resolve',
  ACTIVITIES_SYNC: 'admin.activities.sync',
  FREE_SAMPLES_SET: 'admin.free_samples.set',
  FREE_SAMPLES_CLEAR: 'admin.free_samples.clear',
  LIBRARY_TOPIC_UPDATE: 'admin.library_topic.update',
  LIBRARY_TOPIC_RESET: 'admin.library_topic.reset',
  LIBRARY_TOPIC_PUBLIC_UPDATE: 'admin.library_topic.public_update',
  LIBRARY_TOPIC_PUBLIC_RESET: 'admin.library_topic.public_reset',
  ACTIVITY_UPDATE: 'admin.activity.update',
  ACTIVITY_ARCHIVE: 'admin.activity.archive',
  ACTIVITY_RESTORE: 'admin.activity.restore',
  ACTIVITY_DELETE: 'admin.activity.delete',
  ACTIVITY_APPROVE: 'admin.activity.approve',
  ACTIVITY_DISCARD: 'admin.activity.discard',
  ACTIVITY_PUBLISH: 'admin.activity.publish',
  ACTIVITY_UNPUBLISH: 'admin.activity.unpublish',
  ACCOUNT_DELETE: 'user.account.delete',
  MONITORING_CLEAR: 'admin.monitoring.clear',
  CACHE_CLEAR: 'admin.cache.clear',
  USER_INSERT: 'admin.user.insert',
  USER_INVITE: 'admin.user.invite',
  USER_UPDATE: 'admin.user.update',
  USER_REMOVE: 'admin.user.remove',
  AUDIT_READ: 'admin.audit.read',
  PUBLIC_PROFILE_MODERATE: 'admin.public_profile.moderate',
  CLINIC_APPROVE: 'admin.clinic.approve',
  CLINIC_REJECT: 'admin.clinic.reject',
  CLINIC_SUSPEND: 'admin.clinic.suspend',
  CLINIC_UNSUSPEND: 'admin.clinic.unsuspend',
  CLINIC_REVIEWED: 'admin.clinic.reviewed',
  CLINIC_SEATS: 'admin.clinic.seats',
  // Clinic team (actor = the professional or the clinic owner)
  CLINIC_MEMBER_ACCEPT: 'clinic.member.accept',
  CLINIC_MEMBER_BILLING_CHANGE: 'clinic.member.billing_change',
  CLINIC_MEMBER_END: 'clinic.member.end',
  CLINIC_MEMBER_ROLE: 'clinic.member.role',
  CLINIC_MEMBER_KEEP_OWN: 'clinic.member.keep_own_subscription',
  CLINIC_MEMBER_CONTINUATION: 'clinic.member.continuation',
  CLINIC_INVITE_SENT: 'clinic.invite.sent',
  // Security events
  ADMIN_DENIED: 'security.admin_denied',
  APPROVAL_TOKEN_INVALID: 'security.approval_token_invalid',
  CSP_VIOLATION: 'security.csp_violation',
  WEBHOOK_SIGNATURE_INVALID: 'security.webhook_invalid',
} as const;

export type AuditActionCode = (typeof AuditAction)[keyof typeof AuditAction];

/** Small, flat, non-personal context only. */
export type AuditMetadata = Record<string, string | number | boolean | null>;

export interface AuditInput {
  action: AuditActionCode;
  actorType: AuditActorType;
  /** Internal User.id (not the Clerk id, never an email). */
  actorId?: string | null;
  targetType?: string;
  targetId?: string;
  metadata?: AuditMetadata;
  /** Pass the request to record the client IP. */
  request?: Pick<Request, 'headers'>;
  /**
   * For events anyone can trigger (e.g. a wrong approval token): write at most
   * one per actor/IP + action in this window, so the trail can't be used to
   * flood the database.
   */
  throttleMs?: number;
}

function cleanMetadata(
  metadata?: AuditMetadata
): Prisma.InputJsonValue | undefined {
  if (!metadata) return undefined;
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata).slice(0, 10)) {
    out[key.slice(0, 40)] =
      typeof value === 'string' ? value.slice(0, 120) : value;
  }
  return out;
}

/**
 * Record an event. Never throws. Returns true when the event is recorded (or
 * skipped by the throttle) and false when the write failed. Most callers
 * ignore the result (fail open: an audit hiccup must not take admin features
 * down); callers that expose personal data check it and refuse (fail closed).
 */
export async function recordAudit(input: AuditInput): Promise<boolean> {
  try {
    const ip = input.request
      ? getClientIp(input.request as Parameters<typeof getClientIp>[0])
      : null;

    if (input.throttleMs) {
      const recent = await prisma.auditEvent.findFirst({
        where: {
          action: input.action,
          createdAt: { gte: new Date(Date.now() - input.throttleMs) },
          ...(input.actorId ? { actorId: input.actorId } : { ip }),
        },
        select: { id: true },
      });
      if (recent) return true;
    }

    await prisma.auditEvent.create({
      data: {
        action: input.action,
        actorType: input.actorType,
        actorId: input.actorId ?? null,
        targetType: input.targetType,
        targetId: input.targetId,
        ip,
        metadata: cleanMetadata(input.metadata),
      },
    });

    // ~1 in 50 writes also trims events past the retention window, so no
    // scheduled job (or secret) is needed.
    if (Math.random() < 0.02) await purgeExpiredAuditEvents();
    return true;
  } catch (error) {
    logger.error('audit', 'Failed to record event', error, {
      action: input.action,
    });
    return false;
  }
}

export async function purgeExpiredAuditEvents(): Promise<number> {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - AUDIT_RETENTION_MONTHS);
  const { count } = await prisma.auditEvent.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return count;
}
