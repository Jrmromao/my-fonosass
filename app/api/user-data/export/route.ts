import { prisma } from '@/app/db';
import { eventLabel, type EventMetadata } from '@/lib/account/eventTypes';
import { apiError } from '@/lib/api/response';
import { getOrCreateDbUser } from '@/lib/auth/dbUser';
import {
  EXPORT_LINK_TTL_MS,
  MAX_REQUESTS_PER_DAY,
  recordExportDownload,
} from '@/lib/privacy/dataExportRequests';
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

/**
 * LGPD data portability: everything we store about the signed-in user, as a
 * JSON file. Never cacheable (personal data).
 */
export async function GET(request: NextRequest) {
  try {
    const { userId: clerkUserId } = await auth();
    if (!clerkUserId) {
      return apiError('Unauthorized', 401, { noStore: true });
    }

    // Make sure the row exists (webhook may have missed it), then load it.
    await getOrCreateDbUser(clerkUserId);
    const user = await prisma.user.findUnique({
      where: { clerkUserId },
      include: {
        subscriptions: true,
        consentRecords: true,
        publicProfile: true,
        clinic: true,
        clinicMemberships: {
          where: { status: { in: ['ACTIVE', 'ENDED'] } },
          include: { clinic: { select: { name: true, handle: true } } },
        },
        downloadHistory: {
          include: { activity: { select: { id: true, name: true } } },
          orderBy: { downloadedAt: 'desc' },
        },
        resourceDownloads: { orderBy: { downloadedAt: 'desc' } },
        resourceViews: { orderBy: { viewedAt: 'desc' } },
        resourceRatings: { orderBy: { createdAt: 'desc' } },
        downloads: { orderBy: { downloadedAt: 'desc' } },
        dataExportRequests: { orderBy: { requestedAt: 'desc' } },
        dataCorrectionRequests: { orderBy: { requestedAt: 'desc' } },
      },
    });
    if (!user) {
      return apiError('User not found', 404, { noStore: true });
    }

    // LGPD audit trail: every export is tied to a persisted request.
    // ?request=<id> -> a request made from the data-rights dashboard;
    // no param      -> direct download (privacy panel), recorded as a request
    //                  answered on the spot.
    const requestId = request.nextUrl.searchParams.get('request');
    if (requestId) {
      const counted = await recordExportDownload(requestId, user.id);
      if (!counted) {
        return apiError('Solicitação inválida ou expirada.', 404, {
          noStore: true,
        });
      }
    } else {
      // The direct download obeys the same daily cap as the dashboard
      // requests (OWASP 2026-12-25, M8).
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recent = await prisma.dataExportRequest.count({
        where: { userId: user.id, requestedAt: { gte: since } },
      });
      if (recent >= MAX_REQUESTS_PER_DAY) {
        return apiError(
          'Limite de exportações por dia atingido. Tente novamente amanhã.',
          429,
          { noStore: true }
        );
      }
      const now = new Date();
      await prisma.dataExportRequest.create({
        data: {
          userId: user.id,
          format: 'JSON',
          reason: 'Download direto (painel de privacidade)',
          status: 'COMPLETED',
          requestedAt: now,
          completedAt: now,
          expiresAt: new Date(now.getTime() + EXPORT_LINK_TTL_MS),
          downloadCount: 1,
        },
      });
    }

    const data = {
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        createdAt: user.createdAt.toISOString(),
      },
      subscription: user.subscriptions
        ? {
            tier: user.subscriptions.tier,
            status: user.subscriptions.status,
            currentPeriodStart: user.subscriptions.currentPeriodStart,
            currentPeriodEnd: user.subscriptions.currentPeriodEnd,
          }
        : null,
      consents: user.consentRecords.map((c) => ({
        type: c.consentType,
        purpose: c.purpose,
        granted: c.granted,
        grantedAt: c.grantedAt,
        withdrawnAt: c.withdrawnAt,
      })),
      publicProfile: user.publicProfile
        ? {
            displayName: user.publicProfile.displayName,
            crfa: user.publicProfile.crfa,
            uf: user.publicProfile.uf,
            cityIbgeCode: user.publicProfile.cityIbgeCode,
            neighborhood: user.publicProfile.neighborhood,
            specialties: user.publicProfile.specialties,
            ageGroups: user.publicProfile.ageGroups,
            modalities: user.publicProfile.modalities,
            bio: user.publicProfile.bio,
            whatsapp: user.publicProfile.whatsapp,
            instagram: user.publicProfile.instagram,
            website: user.publicProfile.website,
            slug: user.publicProfile.slug,
            published: user.publicProfile.published,
            publishedAt: user.publicProfile.publishedAt,
            includeFamilyPage: user.publicProfile.includeFamilyPage,
            hasPhoto: !!user.publicProfile.photoKey,
            createdAt: user.publicProfile.createdAt,
            updatedAt: user.publicProfile.updatedAt,
          }
        : null,
      // Clinics (docs/specs/clinicas, R10): her clinic and her memberships.
      clinic: user.clinic
        ? {
            handle: user.clinic.handle,
            name: user.clinic.name,
            cnpj: user.clinic.cnpj,
            showCnpj: user.clinic.showCnpj,
            cep: user.clinic.cep,
            street: user.clinic.street,
            number: user.clinic.number,
            complement: user.clinic.complement,
            neighborhood: user.clinic.neighborhood,
            uf: user.clinic.uf,
            cityIbgeCode: user.clinic.cityIbgeCode,
            whatsapp: user.clinic.whatsapp,
            phone: user.clinic.phone,
            hours: user.clinic.hours,
            instagram: user.clinic.instagram,
            website: user.clinic.website,
            bio: user.clinic.bio,
            status: user.clinic.status,
            published: user.clinic.published,
            hasLogo: !!user.clinic.logoKey,
            hasCover: !!user.clinic.coverKey,
            photoCount: user.clinic.photoKeys.length,
            story: user.clinic.story,
            foundedYear: user.clinic.foundedYear,
            techLeadName: user.clinic.techLeadName,
            techLeadCrfa: user.clinic.techLeadCrfa,
            techLeadDeclaredAt: user.clinic.techLeadDeclaredAt,
            amenities: user.clinic.amenities,
            theme: user.clinic.theme,
            services: user.clinic.services,
            ageGroups: user.clinic.ageGroups,
            createdAt: user.clinic.createdAt,
            updatedAt: user.clinic.updatedAt,
          }
        : null,
      clinicMemberships: user.clinicMemberships.map((m) => ({
        clinicName: m.clinic.name,
        clinicHandle: m.clinic.handle,
        status: m.status,
        billing: m.billing,
        acceptedAt: m.acceptedAt,
        endedAt: m.endedAt,
        accessUntil: m.accessUntil,
        continuationChoice: m.continuationChoice,
      })),
      downloads: user.downloadHistory.map((d) => ({
        activityId: d.activity.id,
        activityName: d.activity.name,
        fileName: d.fileName,
        downloadedAt: d.downloadedAt,
      })),
      // Billing and access history (docs/specs/historico-conta, R4).
      accountHistory: (
        await prisma.accountEvent.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: 'desc' },
        })
      ).map((e) => ({
        createdAt: e.createdAt,
        type: e.type,
        description: eventLabel(e.type, (e.metadata ?? {}) as EventMetadata),
        metadata: e.metadata,
        emailStatus: e.emailStatus,
      })),
      // Resource activity and legacy downloads (OWASP 2026-12-25, M8).
      resourceDownloads: user.resourceDownloads.map((d) => ({
        resourceId: d.resourceId,
        downloadedAt: d.downloadedAt,
      })),
      resourceViews: user.resourceViews.map((v) => ({
        resourceId: v.resourceId,
        viewedAt: v.viewedAt,
      })),
      resourceRatings: user.resourceRatings.map((r) => ({
        resourceId: r.resourceId,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
      legacyDownloads: user.downloads.map((d) => ({
        exerciseId: d.exerciseId,
        downloadedAt: d.downloadedAt,
      })),
      privacyRequests: {
        exports: user.dataExportRequests.map((r) => ({
          id: r.id,
          status: r.status,
          requestedAt: r.requestedAt,
          completedAt: r.completedAt,
          expiresAt: r.expiresAt,
          reason: r.reason,
        })),
        corrections: user.dataCorrectionRequests.map((r) => ({
          id: r.id,
          description: r.description,
          status: r.status,
          requestedAt: r.requestedAt,
          resolvedAt: r.resolvedAt,
          resolutionNote: r.resolutionNote,
        })),
      },
    };

    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition':
          'attachment; filename="almanaque-da-fala-meus-dados.json"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    logger.error('export', 'Error exporting user data', error);
    return apiError('Internal server error', 500, { noStore: true });
  }
}
