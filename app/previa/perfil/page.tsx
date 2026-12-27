import { InertPreview } from '@/components/public-profile/InertPreview';
import { ProfilePublicPage } from '@/components/public-profile/ProfilePublicPage';
import { isPublicProfileEnabled } from '@/lib/features';
import { getOwnProfilePreview } from '@/lib/public-profile/preview';
import { auth } from '@clerk/nextjs/server';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Prévia do perfil',
  robots: { index: false, follow: false },
};

/**
 * How families will see the profile, published or not
 * (docs/specs/perfil-clinica-ux, R6). Always the signed-in user's own: there
 * is no id in the URL to tamper with.
 */
export default async function ProfilePreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ moldura?: string }>;
}) {
  if (!isPublicProfileEnabled()) notFound();
  const { userId } = await auth();
  if (!userId) {
    redirect(`/entrar?redirect_url=${encodeURIComponent('/previa/perfil')}`);
  }
  const profile = await getOwnProfilePreview(userId);
  if (!profile) notFound();

  // Inside the panel's frame: the page alone, as families see it.
  const framed = (await searchParams).moldura === '1';

  return (
    <ProfilePublicPage
      profile={profile}
      clinics={[]}
      previewBanner={
        framed ? (
          <InertPreview />
        ) : (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-neutral-400 bg-neutral-50 px-4 py-3 text-sm text-neutral-900"
          >
            <p>
              <strong>Prévia.</strong> É assim que os pais vão ver o seu perfil.
            </p>
            <Link
              href="/painel/perfil-publico"
              className="rounded-sm font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
            >
              Voltar ao painel
            </Link>
          </div>
        )
      }
    />
  );
}
