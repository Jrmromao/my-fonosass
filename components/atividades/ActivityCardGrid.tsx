'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FREE_SAMPLE_COUNT } from '@/lib/access-constants';
import { PRO_PLAN, YEARLY_DISCOUNT, formatBRL } from '@/lib/pricing';
import { useAuth } from '@clerk/nextjs';
import { Check, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface ActivityCard {
  id: string;
  title: string;
  typeLabel: string;
  free: boolean;
  /** Sharp free-sample image or blurred teaser (/api/public-preview). */
  src: string;
}

interface ActivityCardGridProps {
  cards: ActivityCard[];
  /** Signed-in library page of this topic. */
  libraryPath: string;
  /** "do fonema /s/", "de cores": completes "as N atividades ..." */
  topicPhrase: string;
  totalCount: number;
}

type Interval = 'monthly' | 'yearly';
// null = not checked yet (or visitor); fetched when a signed-in user clicks.
type Access = 'loading' | 'subscribed' | 'not-subscribed' | null;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const PRIMARY = `inline-flex h-11 w-full items-center justify-center rounded-md bg-coral-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-coral-800 disabled:opacity-60 ${focusRing}`;
const SECONDARY = `inline-flex h-10 w-full items-center justify-center rounded-md border border-neutral-200 px-5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 ${focusRing}`;

const signUpThen = (path: string) =>
  `/cadastro?redirect_url=${encodeURIComponent(path)}`;

/**
 * Activity thumbnails on the public topic pages. Clicking one opens a dialog
 * that fits the visitor: sign up and subscribe (paid activity), create a free
 * account (free sample), or just open the library (subscribers). Checkout
 * reuses /painel/assinar?interval=…, which starts Stripe right away.
 */
export default function ActivityCardGrid({
  cards,
  libraryPath,
  topicPhrase,
  totalCount,
}: ActivityCardGridProps) {
  const { isSignedIn } = useAuth();
  const [selected, setSelected] = useState<ActivityCard | null>(null);
  const [interval, setInterval] = useState<Interval>('yearly');
  const [access, setAccess] = useState<Access>(null);

  // Signed-in users: check the plan once, on first open, so subscribers
  // aren't asked to pay again.
  useEffect(() => {
    if (!selected || !isSignedIn || access !== null) return;
    setAccess('loading');
    fetch('/api/subscription/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) =>
        setAccess(
          json?.data?.subscribed || json?.data?.isAdmin
            ? 'subscribed'
            : 'not-subscribed'
        )
      )
      .catch(() => setAccess('not-subscribed'));
  }, [selected, isSignedIn, access]);

  const checkoutPath = `/painel/assinar?interval=${interval}`;
  const priceLabel =
    interval === 'yearly'
      ? `${formatBRL(PRO_PLAN.yearlyPrice)}/ano`
      : `${formatBRL(PRO_PLAN.monthlyPrice)}/mês`;

  return (
    <>
      <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
        {cards.map((card) => (
          <li key={card.id}>
            <button
              type="button"
              onClick={() => setSelected(card)}
              className={`group block w-full rounded-sm text-left ${focusRing}`}
              aria-haspopup="dialog"
            >
              <span className="relative block aspect-[3/4] overflow-hidden rounded-sm border border-neutral-200 bg-white transition-shadow group-hover:shadow-sm">
                <img
                  src={card.src}
                  alt={
                    card.free
                      ? `Prévia da atividade ${card.title}`
                      : `Prévia desfocada da atividade ${card.title}`
                  }
                  width={480}
                  height={640}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-contain"
                />
                {!card.free && (
                  <span className="absolute inset-x-0 bottom-3 flex justify-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-neutral-900 shadow-sm">
                      <Lock className="h-3 w-3" aria-hidden />
                      Na assinatura
                    </span>
                  </span>
                )}
              </span>
              <span className="mt-2 flex items-start justify-between gap-2">
                <span className="text-sm font-medium leading-snug text-neutral-900 group-hover:underline group-hover:decoration-neutral-300 group-hover:underline-offset-4">
                  {card.title}
                </span>
                {card.free && (
                  <span className="shrink-0 rounded bg-coral-700 px-1.5 py-0.5 text-xs font-semibold text-white">
                    Grátis
                  </span>
                )}
              </span>
              {card.typeLabel && (
                <span className="mt-1 block text-xs text-neutral-600">
                  {card.typeLabel}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-w-md">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-xl font-bold text-neutral-900">
                  {access === 'subscribed'
                    ? selected.title
                    : selected.free
                      ? 'Esta atividade é grátis'
                      : 'Esta atividade faz parte da assinatura'}
                </DialogTitle>
                <DialogDescription className="text-sm leading-relaxed text-neutral-600">
                  {access === 'subscribed'
                    ? 'Ela já está liberada na sua assinatura.'
                    : selected.free
                      ? `Crie uma conta gratuita para baixar “${selected.title}”. A conta gratuita dá acesso às ${FREE_SAMPLE_COUNT} atividades marcadas como “Grátis”.`
                      : `Assine o plano ${PRO_PLAN.name} para baixar “${selected.title}” e as ${totalCount} atividades ${topicPhrase}, além de toda a biblioteca.`}
                </DialogDescription>
              </DialogHeader>

              {access === 'loading' ? (
                <p className="py-6 text-center text-sm text-neutral-600">
                  Verificando a sua conta…
                </p>
              ) : access === 'subscribed' ? (
                <a href={libraryPath} className={PRIMARY}>
                  Abrir na biblioteca
                </a>
              ) : selected.free ? (
                <a
                  href={isSignedIn ? libraryPath : signUpThen(libraryPath)}
                  className={PRIMARY}
                >
                  {isSignedIn ? 'Baixar na biblioteca' : 'Criar conta grátis'}
                </a>
              ) : (
                <div className="space-y-4">
                  <ul className="space-y-2 text-sm text-neutral-700">
                    {PRO_PLAN.features.map((feature) => (
                      <li key={feature} className="flex gap-2">
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                          aria-hidden
                        />
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <div
                    role="radiogroup"
                    aria-label="Período da assinatura"
                    className="grid grid-cols-2 gap-2"
                  >
                    {(['yearly', 'monthly'] as const).map((value) => {
                      const active = interval === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setInterval(value)}
                          className={`rounded-md border px-3 py-2.5 text-left transition-colors ${focusRing} ${
                            active
                              ? 'border-sun-500 bg-sun-300 text-violet-950'
                              : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                          }`}
                        >
                          <span className="block text-sm font-semibold">
                            {value === 'yearly' ? 'Anual' : 'Mensal'}
                          </span>
                          <span className="block text-xs">
                            {value === 'yearly'
                              ? `${formatBRL(PRO_PLAN.yearlyPrice)}/ano · ${YEARLY_DISCOUNT.percent}% de desconto`
                              : `${formatBRL(PRO_PLAN.monthlyPrice)}/mês`}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <a
                    href={isSignedIn ? checkoutPath : signUpThen(checkoutPath)}
                    className={PRIMARY}
                  >
                    {isSignedIn
                      ? `Assinar · ${priceLabel}`
                      : `Criar conta e assinar · ${priceLabel}`}
                  </a>

                  {!isSignedIn && (
                    <a href={signUpThen(libraryPath)} className={SECONDARY}>
                      Começar com a conta grátis
                    </a>
                  )}

                  <p className="text-center text-xs text-neutral-600">
                    Cancele quando quiser. Pagamento por cartão ou Pix.
                  </p>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
