import { KitActions } from '@/components/kits/KitActions';
import { SheetImg } from '@/components/kits/SheetImg';
import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import type { KitView } from '@/lib/kits/service';
import { PRO_PLAN, formatBRL } from '@/lib/pricing';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import Image from 'next/image';
import { type ReactNode, Suspense } from 'react';

/** A kit's page: /kit/<slug> and, with a banner, the admin's preview. */
export function KitPublicView({
  kit,
  full,
  banner,
  preview = false,
}: {
  kit: KitView;
  /** The signed-in person may download everything. */
  full: boolean;
  banner?: ReactNode;
  preview?: boolean;
}) {
  const asDownload = (list: typeof kit.activities) =>
    list.map((a) => ({ id: a.id, name: a.title }));
  const facts = [
    `${kit.activities.length} atividades`,
    kit.phoneme,
    kit.ageRange,
    // Not "0 downloads": the number appears once there is one.
    !!kit.downloads &&
      (kit.downloads === 1 ? '1 download' : `${kit.downloads} downloads`),
  ]
    .filter(Boolean)
    .join(' · ');
  const initials = kit.author.name
    .split(/\s+/)
    .filter((part) => /^\p{Lu}/u.test(part))
    .map((part) => part[0])
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .join('');
  // The admin's preview shows what a visitor sees.
  const sharp = (a: { free: boolean }) => a.free || (full && !preview);
  const priceNote = (className: string) =>
    !full && (
      <p className={`text-center text-xs text-neutral-600 ${className}`}>
        Sem cartão para criar a conta. O kit completo faz parte da assinatura de{' '}
        {formatBRL(PRO_PLAN.monthlyPrice)} por mês.
      </p>
    );

  return (
    // Room for the fixed action bar on phones.
    <div className="min-h-screen bg-white pb-36 text-neutral-900 md:pb-0">
      <SharedNavbar />
      <main id="main-content" className="pb-12 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {banner}
          <div className="lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start lg:gap-16">
            {/* Who, how and the one action: in view while the sheets scroll. */}
            <div className="lg:sticky lg:top-28">
              <h1 className="font-display text-3xl font-bold tracking-tight text-violet-950 md:text-4xl">
                {kit.title || 'Título do kit'}
              </h1>
              <p className="mt-2 text-sm text-neutral-600">{facts}</p>

              <section className="mt-6">
                <div className="flex items-center gap-3">
                  {kit.author.photo ? (
                    <Image
                      src={kit.author.photo}
                      alt={`Foto de ${kit.author.name}`}
                      width={112}
                      height={112}
                      className="h-12 w-12 shrink-0 rounded-full object-cover object-[50%_30%]"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sun-300 font-bold text-violet-950"
                    >
                      {initials}
                    </span>
                  )}
                  <p className="text-sm leading-snug">
                    <strong className="block">{kit.author.name}</strong>
                    <span className="text-neutral-500">{kit.author.crfa}</span>
                  </p>
                </div>
                <h2 className="sr-only">Como eu uso este kit</h2>
                <p className="mt-3 whitespace-pre-line leading-relaxed text-neutral-700">
                  {kit.tip || 'Aqui entra como você usa este kit.'}
                </p>
              </section>

              <div className="md:mt-7">
                <Suspense>
                  <KitActions
                    preview={preview}
                    slug={kit.slug}
                    title={kit.title}
                    url={`${SITE_URL}/kit/${kit.slug}`}
                    free={asDownload(kit.activities.filter((a) => a.free))}
                    all={full ? asDownload(kit.activities) : null}
                  />
                </Suspense>
              </div>
              {priceNote('mt-2 hidden md:block')}
            </div>

            <div className="mt-6 lg:mt-0 lg:rounded-3xl lg:bg-cream-100 lg:p-7">
              {/* A bigger kit gets smaller sheets, so more fit on screen. */}
              <ul
                className={`grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-x-5 ${kit.activities.length > 4 ? 'sm:grid-cols-3' : ''}`}
              >
                {kit.activities.map((activity) => (
                  <li key={activity.id}>
                    <div className="relative aspect-[3/4] overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
                      {/* Sharp: free samples for everyone, every sheet for
                      someone with full access. */}
                      <SheetImg
                        src={
                          sharp(activity) && !activity.free
                            ? `/api/activities/${activity.id}/preview?w=480`
                            : activity.image
                        }
                        alt={
                          sharp(activity)
                            ? activity.title
                            : `${activity.title}, amostra desfocada`
                        }
                        loading="lazy"
                        className={`h-full w-full ${sharp(activity) ? 'object-contain' : 'object-cover'}`}
                      />
                      <span
                        className={`pointer-events-none absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white ${activity.free ? 'bg-emerald-800' : 'bg-neutral-900'}`}
                      >
                        {activity.free ? 'Grátis' : 'Assinatura'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold">
                      {activity.title}
                    </h3>
                    <p className="text-xs text-neutral-600">
                      {activity.description}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {priceNote('mt-4 md:hidden')}
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
