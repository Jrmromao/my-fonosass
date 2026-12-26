import { apiError, NO_STORE_HEADERS } from '@/lib/api/response';
import { findCityByCode } from '@/lib/geo/municipios';
import { contentDisposition } from '@/lib/files/filename';
import { logger } from '@/lib/logger';
import { buildFamilyPagePdf } from '@/lib/public-profile/familyPage';
import { toOwnerView } from '@/lib/public-profile/ownerView';
import { guardProfileOwner } from '@/lib/public-profile/routeGuard';
import { getOwnProfile, isProfileVisible } from '@/lib/public-profile/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * "Para a família" sheet as a PDF (R10, design D8). The QR code points to
 * the public profile only while it is live.
 */
export async function GET(request: NextRequest) {
  const guard = await guardProfileOwner(request, {
    mutation: false,
    rateLimitType: 'general', // builds a PDF
  });
  if ('response' in guard) return guard.response;

  try {
    const profile = await getOwnProfile(guard.user.id);
    if (!profile) {
      return apiError('Salve o perfil antes de baixar a folha.', 404, {
        noStore: true,
      });
    }
    if (!profile.includeFamilyPage) {
      return apiError('A folha para a família está desligada no perfil.', 404, {
        noStore: true,
      });
    }

    const visible = await isProfileVisible(guard.user.id);
    const view = toOwnerView(profile, visible);
    const city = findCityByCode(profile.uf, profile.cityIbgeCode);
    const pdf = await buildFamilyPagePdf({
      displayName: profile.displayName,
      crfa: profile.crfa,
      whatsapp: profile.whatsapp,
      cityLabel: city ? `${city.name}/${profile.uf}` : profile.uf,
      // QR: the short link when configured, else the full link (R4, Q2).
      profileUrl: visible ? (view.shortUrl ?? view.profileUrl) : null,
    });

    return new Response(Buffer.from(pdf), {
      headers: {
        ...NO_STORE_HEADERS,
        'Content-Type': 'application/pdf',
        'Content-Disposition': contentDisposition('para-a-familia.pdf'),
      },
    });
  } catch (error) {
    logger.error('public-profile', 'Failed to build family page', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível gerar a folha.', 500, { noStore: true });
  }
}
