import { prisma } from '@/app/db';
import { typesByRetention } from '@/lib/account/eventTypes';
import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { DELETION_FLAG } from '@/lib/auth/dbUser';
import { deleteLogoForErasure } from '@/lib/clinics/service';
import { deletePhotoForErasure } from '@/lib/public-profile/service';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { stripe } from '@/lib/stripe';
import { auth, clerkClient } from '@clerk/nextjs/server';
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { logger } from '@/lib/logger';

const bodySchema = z.object({ confirmDeletion: z.literal(true) });

/**
 * LGPD erasure: flags the Clerk user, cancels the Stripe subscription,
 * deletes the user's rows (keeping only anonymous counters and an anonymous
 * deletion record) and then the Clerk login. Accounts that authored content (admins) are refused:
 * deleting them would delete the library, so they go through the DPO.
 */
export async function POST(request: NextRequest) {
  try {
    const security = await SecurityMiddleware.apply(request, {
      requireAuth: true,
      requireCSRF: true,
      rateLimitType: 'general',
      validateInput: false,
    });
    if (!security.success) return security.response!;

    const { userId: clerkUserId } = await auth();
    if (!clerkUserId) {
      return apiError('Unauthorized', 401, { noStore: true });
    }

    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return apiError('Deletion confirmation required', 400, { noStore: true });
    }

    const user = await prisma.user.findUnique({
      where: { clerkUserId },
      select: {
        id: true,
        email: true,
        role: true,
        subscriptions: { select: { paymentId: true } },
        publicProfile: { select: { photoKey: true } },
        clinic: {
          select: {
            name: true,
            logoKey: true,
            coverKey: true,
            photoKeys: true,
            members: {
              where: { status: 'ACTIVE', userId: { not: null } },
              select: { user: { select: { email: true, fullName: true } } },
            },
          },
        },
        _count: {
          select: {
            createdActivities: true,
            reviewedActivities: true,
            createdResources: true,
          },
        },
      },
    });
    if (!user) {
      return apiError('User not found', 404, { noStore: true });
    }

    const authoredContent =
      user._count.createdActivities +
      user._count.reviewedActivities +
      user._count.createdResources;
    if (user.role === 'ADMIN' || authoredContent > 0) {
      return apiError('ACCOUNT_HAS_CONTENT', 409, { noStore: true });
    }

    const clerk = await clerkClient();

    // 1. Flag the Clerk user before touching data, so nothing can recreate
    //    the row while (or after) it is erased: neither getOrCreateDbUser nor
    //    the webhook's user.updated, which this very call triggers.
    try {
      await clerk.users.updateUserMetadata(clerkUserId, {
        privateMetadata: { [DELETION_FLAG]: new Date().toISOString() },
      });
    } catch (error) {
      logger.error('delete', 'Could not flag Clerk user for deletion', error);
      return apiError('DELETION_FLAG_FAILED', 502, { noStore: true });
    }
    const unflag = async () => {
      try {
        await clerk.users.updateUserMetadata(clerkUserId, {
          privateMetadata: { [DELETION_FLAG]: null },
        });
      } catch (error) {
        logger.error('delete', 'Could not clear the deletion flag', error);
      }
    };

    // 2. Stop billing: if this fails, nothing has been deleted yet.
    const subscriptionId = user.subscriptions?.paymentId;
    if (subscriptionId) {
      try {
        await stripe.subscriptions.cancel(subscriptionId);
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== 'resource_missing') {
          logger.error(
            'delete',
            'Stripe cancel failed during account deletion',
            error
          );
          await unflag();
          return apiError('BILLING_CANCEL_FAILED', 502, { noStore: true });
        }
      }
    }

    // 3. Erase every row tied to the user, in one transaction.
    await prisma.$transaction([
      prisma.consentAuditLog.deleteMany({
        where: { consentRecord: { userId: user.id } },
      }),
      prisma.consentRecord.deleteMany({ where: { userId: user.id } }),
      prisma.downloadHistory.deleteMany({ where: { userId: user.id } }),
      prisma.download.deleteMany({ where: { userId: user.id } }),
      prisma.downloadLimit.deleteMany({ where: { userId: user.id } }),
      prisma.resourceDownload.deleteMany({ where: { userId: user.id } }),
      prisma.resourceView.deleteMany({ where: { userId: user.id } }),
      prisma.resourceRating.deleteMany({ where: { userId: user.id } }),
      prisma.dataRetentionLog.deleteMany({ where: { userId: user.id } }),
      prisma.subscription.deleteMany({ where: { userId: user.id } }),
      // Also cascades with the user; explicit so the list stays complete.
      prisma.publicProfile.deleteMany({ where: { userId: user.id } }),
      // Clinics (docs/specs/clinicas, R10): her clinic (cascades to its team
      // and handle) and her memberships in other clinics.
      prisma.clinic.deleteMany({ where: { ownerId: user.id } }),
      prisma.clinicMember.deleteMany({ where: { userId: user.id } }),
      // Pending invitations sent to this e-mail still hold it (userId null);
      // erase them too instead of waiting for expiry (OWASP 2026-12-25, M8).
      prisma.clinicMember.deleteMany({
        where: {
          userId: null,
          invitedEmail: user.email.toLowerCase(),
          status: 'INVITED',
        },
      }),
      // Account history: billing and access events are kept for their legal
      // retention, with internal ids only (LGPD art. 16); the rest goes now.
      prisma.accountEvent.deleteMany({
        where: { userId: user.id, type: { in: typesByRetention(false) } },
      }),
      // Nothing left to send them to.
      prisma.accountEvent.updateMany({
        where: { userId: user.id, emailStatus: { in: ['PENDING', 'FAILED'] } },
        data: { emailStatus: null },
      }),
      prisma.user.delete({ where: { id: user.id } }),
      // Anonymous proof of the deletion (no id, email or name).
      prisma.accountDeletion.create({
        data: { hadSubscription: !!subscriptionId },
      }),
    ]);
    // Proof of the erasure in the audit trail (ids only; OWASP 2026-12-25, M3).
    await recordAudit({
      action: AuditAction.ACCOUNT_DELETE,
      actorType: 'USER',
      actorId: user.id,
      targetType: 'user',
      targetId: user.id,
      request,
    });

    // Anonymous monthly download counters (ActivityDownloadStat) are kept:
    // they never referenced the user.

    // Public profile photo in S3 (perfil público). Best effort: the row that
    // pointed at it is gone, so the object is never served again.
    const photoKey = user.publicProfile?.photoKey;
    if (photoKey) await deletePhotoForErasure(photoKey);

    // Clinic logo and a notice to the team (R10). Best effort.
    if (user.clinic) {
      if (user.clinic.logoKey) await deleteLogoForErasure(user.clinic.logoKey);
      if (user.clinic.coverKey) {
        await deleteLogoForErasure(user.clinic.coverKey);
      }
      for (const key of user.clinic.photoKeys) {
        await deleteLogoForErasure(key);
      }
      const clinicName = user.clinic.name;
      const { EmailService } = await import('@/services/emailService');
      for (const member of user.clinic.members) {
        if (!member.user) continue;
        await EmailService.sendClinicDeleted({
          to: member.user.email,
          userName: member.user.fullName,
          clinicName,
          accessUntil: null,
        });
      }
    }

    // 4. Last step: the login. Data is already gone if this fails; the flag
    //    stops it from being recreated until support finishes the deletion.
    try {
      await clerk.users.deleteUser(clerkUserId);
    } catch (error) {
      logger.error(
        'delete',
        'Clerk user deletion failed after data deletion',
        error
      );
      return apiError('LOGIN_DELETE_FAILED', 500, { noStore: true });
    }

    return apiOk(undefined, { noStore: true });
  } catch (error) {
    logger.error('delete', 'Error deleting account', error);
    return apiError('Internal server error', 500, { noStore: true });
  }
}
