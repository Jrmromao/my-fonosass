import { apiError, NO_STORE_HEADERS } from '@/lib/api/response';
import { contentDisposition } from '@/lib/files/filename';
import { createS3Client } from '@/lib/files/s3Client';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { findCityByCode } from '@/lib/geo/municipios';
import { logger } from '@/lib/logger';
import { buildBusinessCardPdf } from '@/lib/public-profile/businessCard';
import { specialtyLabel } from '@/lib/public-profile/options';
import { toOwnerView } from '@/lib/public-profile/ownerView';
import { guardProfileOwner } from '@/lib/public-profile/routeGuard';
import { getOwnProfile, isProfileVisible } from '@/lib/public-profile/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Profile photo from the private bucket; the card falls back to the initial. */
async function loadPhoto(key: string): Promise<Uint8Array | null> {
  try {
    const object = await createS3Client().send(
      new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET_NAME, Key: key })
    );
    return (await object.Body?.transformToByteArray()) ?? null;
  } catch (error) {
    logger.warn('public-profile', 'Business card without photo', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return null;
  }
}

/**
 * Print-ready business card (A4, 10 cards of 9 x 5 cm, cut marks). Only
 * for a live profile: the QR code and the @ must lead to a working page.
 */
export async function GET(request: NextRequest) {
  const guard = await guardProfileOwner(request, {
    mutation: false,
    rateLimitType: 'general', // builds a PDF
  });
  if ('response' in guard) return guard.response;

  try {
    const profile = await getOwnProfile(guard.user.id);
    if (!profile?.slug) {
      return apiError('Salve o perfil antes de gerar o cartão.', 404, {
        noStore: true,
      });
    }
    const visible = await isProfileVisible(guard.user.id);
    const view = toOwnerView(profile, visible);
    const profileUrl = view.profileUrl;
    if (!visible || !profileUrl) {
      return apiError(
        'Publique o perfil para gerar o cartão: o QR code leva até ele.',
        409,
        { noStore: true }
      );
    }
    const city = findCityByCode(profile.uf, profile.cityIbgeCode);
    const pdf = await buildBusinessCardPdf({
      displayName: profile.displayName,
      crfa: profile.crfa,
      whatsapp: profile.whatsapp,
      username: profile.slug,
      cityLabel: city ? `${city.name}/${profile.uf}` : profile.uf,
      specialties: profile.specialties.map(specialtyLabel).slice(0, 3),
      // QR and printed link: the short link when configured (R8).
      profileUrl: view.shortUrl ?? profileUrl,
      photo: profile.photoKey ? await loadPhoto(profile.photoKey) : null,
    });
    return new Response(Buffer.from(pdf), {
      headers: {
        ...NO_STORE_HEADERS,
        'Content-Type': 'application/pdf',
        'Content-Disposition': contentDisposition(
          `cartao-de-visita-${profile.slug}.pdf`
        ),
      },
    });
  } catch (error) {
    logger.error('public-profile', 'Failed to build business card', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível gerar o cartão.', 500, { noStore: true });
  }
}
