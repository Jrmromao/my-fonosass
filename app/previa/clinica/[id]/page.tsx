import { InertPreview } from '@/components/public-profile/InertPreview';
import { ClinicPublicPage } from '@/components/clinics/ClinicPublicPage';
import { getClinicPreview, previewAccess } from '@/lib/clinics/service';
import { isClinicsEnabled } from '@/lib/features';
import { profilePath } from '@/lib/public-profile/options';
import { auth } from '@clerk/nextjs/server';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Prévia da clínica',
  robots: { index: false, follow: false },
};

const STATUS_TEXT = {
  DRAFT: 'Rascunho: ainda não foi enviada para aprovação.',
  PENDING_REVIEW: 'Aguardando aprovação.',
  APPROVED: 'Aprovada.',
  REJECTED: 'Recusada: precisa de ajustes antes de ir ao ar.',
} as const;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2';

/**
 * Preview of a clinic page for its owner and for admins approving it
 * (docs/specs/clinicas, R2): the real page layout, whatever the status, with
 * a banner, no structured data and noindex. Anyone else gets a 404, so the
 * page does not reveal which clinics exist.
 */
export default async function ClinicPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ moldura?: string }>;
}) {
  if (!isClinicsEnabled()) notFound();
  const { id } = await params;
  const { userId } = await auth();
  if (!userId) {
    redirect(
      `/entrar?redirect_url=${encodeURIComponent(`/previa/clinica/${id}`)}`
    );
  }
  const access = /^[a-z0-9]{10,40}$/i.test(id)
    ? await previewAccess(userId, id)
    : null;
  if (!access) notFound();
  const preview = await getClinicPreview(id);
  if (!preview) notFound();

  const state = preview.suspended
    ? 'Suspensa pela equipe: fora do ar.'
    : preview.visible
      ? 'No ar: é assim que os visitantes veem a página.'
      : preview.status === 'APPROVED' && !preview.published
        ? 'Aprovada, mas tirada do ar pela responsável.'
        : STATUS_TEXT[preview.status];

  // Inside the panel's frame: the page alone, as visitors see it.
  const framed = (await searchParams)?.moldura === '1';

  return (
    <ClinicPublicPage
      clinic={preview.view}
      previewBanner={
        framed ? (
          <InertPreview />
        ) : (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-neutral-400 bg-neutral-50 px-4 py-3 text-sm text-neutral-900"
          >
            <p>
              <strong>Prévia</strong> da página{' '}
              <span className="whitespace-nowrap">@{preview.view.handle}</span>.{' '}
              {state}
              {preview.needsReview
                ? ' Há alterações de nome, CNPJ ou endereço para revisar.'
                : ''}
            </p>
            <span className="flex gap-3">
              {preview.visible && (
                <Link
                  href={profilePath(preview.view.handle)}
                  className={`rounded-sm font-semibold underline underline-offset-2 ${focusRing}`}
                >
                  Ver a página publicada
                </Link>
              )}
              <Link
                href={
                  access.isOwner
                    ? '/painel/clinica'
                    : '/painel/administracao?tab=clinicas'
                }
                className={`rounded-sm font-semibold underline underline-offset-2 ${focusRing}`}
              >
                {access.isOwner ? 'Voltar ao painel' : 'Voltar à aprovação'}
              </Link>
            </span>
          </div>
        )
      }
    />
  );
}
