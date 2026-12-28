import { prisma } from '@/app/db';
import { KitActions } from '@/components/kits/KitActions';
import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { hasActiveSubscription } from '@/lib/access';
import { isKitsEnabled } from '@/lib/features';
import { kitSlugSchema } from '@/lib/kits/schema';
import { countKit, getPublicKit } from '@/lib/kits/service';
import { PRO_PLAN, formatBRL } from '@/lib/pricing';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { isLikelyBot } from '@/lib/public-profile/shortLink';
import { rateLimiters } from '@/lib/security/rateLimiter';
import { auth } from '@clerk/nextjs/server';
import type { Metadata } from 'next';
import Image from 'next/image';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { after, NextRequest } from 'next/server';
import { cache, Suspense } from 'react';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
}

const load = cache(async (raw: string) => {
  const slug = kitSlugSchema.safeParse(raw);
  if (!isKitsEnabled() || !slug.success) return null;
  return getPublicKit(slug.data);
});

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const kit = await load((await params).slug);
  if (!kit) return { title: 'Kit não encontrado' };
  const description = `${kit.activities.length} atividades montadas por ${kit.author.name}.`;
  return {
    title: kit.title,
    description,
    alternates: { canonical: `/kit/${kit.slug}` },
    openGraph: {
      title: kit.title,
      description,
      url: `${SITE_URL}/kit/${kit.slug}`,
      type: 'website',
    },
  };
}

/** Activities this person may download, when she has full access. */
async function fullAccess(clerkUserId: string | null) {
  if (!clerkUserId) return { full: false, admin: false };
  const user = await prisma.user.findUnique({
    where: { clerkUserId },
    select: { id: true, role: true },
  });
  if (!user) return { full: false, admin: false };
  const admin = user.role === 'ADMIN';
  return { full: admin || (await hasActiveSubscription(user.id)), admin };
}

/** One visit, unless it is a preview robot or our own team. */
async function countVisit(slug: string, admin: boolean) {
  const incoming = await headers();
  if (admin || isLikelyBot(incoming.get('user-agent'))) return;
  const request = new NextRequest(`${SITE_URL}/kit/${slug}`, {
    headers: new Headers(incoming),
  });
  after(async () => {
    const limit = await rateLimiters.shortLinkClick.checkAsync(request);
    if (limit.success) await countKit(slug, 'views');
  });
}

export default async function KitPage({ params }: PageProps) {
  const kit = await load((await params).slug);
  if (!kit) notFound();
  const { userId } = await auth();
  const { full, admin } = await fullAccess(userId);
  await countVisit(kit.slug, admin);

  const asDownload = (list: typeof kit.activities) =>
    list.map((a) => ({ id: a.id, name: a.title }));
  const chips = [
    `${kit.activities.length} atividades`,
    kit.ageRange,
    kit.phoneme,
  ].filter(Boolean);

  return (
    // Room for the fixed action bar on phones.
    <div className="min-h-screen bg-white pb-36 text-neutral-900 md:pb-0">
      <SharedNavbar />
      <main id="main-content" className="pb-12 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <header className="rounded-3xl bg-sun-300 px-6 py-8 sm:px-10">
            <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
              {kit.title}
            </h1>
            <ul className="mt-3 flex flex-wrap gap-2">
              {chips.map((chip) => (
                <li
                  key={chip}
                  className="rounded-full bg-white/60 px-3 py-1 text-xs font-semibold text-violet-950"
                >
                  {chip}
                </li>
              ))}
            </ul>
          </header>

          <section className="flex gap-4 border-b border-neutral-100 px-1 py-6">
            {kit.author.photo && (
              <Image
                src={kit.author.photo}
                alt={`Foto de ${kit.author.name}`}
                width={112}
                height={112}
                className="h-14 w-14 shrink-0 rounded-full object-cover object-[50%_30%]"
              />
            )}
            <div>
              <h2 className="font-display text-lg font-bold">
                Como eu uso este kit
              </h2>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-neutral-700">
                {kit.tip}
              </p>
              <p className="mt-2 text-sm text-neutral-600">
                <strong className="text-neutral-900">{kit.author.name}</strong>
                {kit.author.crfa ? ` · ${kit.author.crfa}` : ''}
              </p>
            </div>
          </section>

          <ul className="grid grid-cols-2 gap-4 py-6 sm:grid-cols-4">
            {kit.activities.map((activity) => (
              <li key={activity.id}>
                <div className="relative aspect-[3/4] overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
                  {/* Plain <img>: both preview routes serve sized WebP. */}
                  {activity.free ? (
                    <a
                      href={activity.image.replace('w=512', 'w=1024')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-coral-700"
                    >
                      <img
                        src={activity.image}
                        alt={`${activity.title}, ampliar`}
                        className="h-full w-full object-contain"
                      />
                      <span
                        aria-hidden
                        className="absolute bottom-2 right-2 rounded bg-neutral-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                      >
                        Ampliar
                      </span>
                    </a>
                  ) : (
                    <img
                      src={activity.image}
                      alt={`${activity.title}, amostra desfocada`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span
                    className={`pointer-events-none absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white ${activity.free ? 'bg-emerald-800' : 'bg-neutral-900'}`}
                  >
                    {activity.free ? 'Grátis' : 'Assinatura'}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-semibold">{activity.title}</h3>
                <p className="text-xs text-neutral-600">
                  {activity.description}
                </p>
              </li>
            ))}
          </ul>

          <Suspense>
            <KitActions
              slug={kit.slug}
              title={kit.title}
              url={`${SITE_URL}/kit/${kit.slug}`}
              free={asDownload(kit.activities.filter((a) => a.free))}
              all={full ? asDownload(kit.activities) : null}
            />
          </Suspense>
          {!full && (
            <p className="mt-3 text-center text-xs text-neutral-600">
              Sem cartão para criar a conta. O kit completo faz parte da
              assinatura de {formatBRL(PRO_PLAN.monthlyPrice)} por mês.
            </p>
          )}
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
