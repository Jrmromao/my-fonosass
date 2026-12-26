// Single source of truth for public plan details (landing page + checkout UI).
// Stripe price IDs stay in env vars; only display values live here.
// These must match the Stripe prices (docs/stripe-brazil-setup.md, step 5):
// the checkout charges the Stripe amount, the site only displays these.

import { shortDomain } from '@/lib/public-profile/shortLink';

export const PRO_PLAN = {
  name: 'Profissional',
  description: 'Para fonoaudiólogos trabalhando com exercícios de fonemas',
  monthlyPrice: 29,
  yearlyPrice: 299,
  features: [
    'Todas as atividades da biblioteca',
    'Downloads ilimitados, prontos para imprimir',
    'Atividades novas todo mês, sem custo extra',
  ],
} as const;

/**
 * Features shown on the pricing card and the subscription panel. The public
 * profile and what comes with it are listed only while its feature flag is on,
 * the short link only with a short domain.
 */
export function planFeatures(): string[] {
  const domain = shortDomain();
  return [
    ...PRO_PLAN.features,
    ...(process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED === 'true'
      ? [
          'Perfil público com link para o WhatsApp, para pais encontrarem você',
          'Seu nome na busca de fonoaudiologia por cidade',
          'Cartão de visita para imprimir, com QR code do seu perfil',
          'Folha "Para a família" com seus contatos e QR code',
          ...(domain
            ? [`Link curto ${domain}/@seunome, com contagem de cliques`]
            : []),
        ]
      : []),
  ];
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

// Yearly plan compared with paying monthly for 12 months. Amounts in cents to
// avoid floating-point noise. The percentage is rounded down so the site never
// advertises a bigger discount than the real one (CDC: clear, accurate offers).
const monthlyYearCents = Math.round(PRO_PLAN.monthlyPrice * 100) * 12;
const yearlyCents = Math.round(PRO_PLAN.yearlyPrice * 100);

export const YEARLY_DISCOUNT = {
  /** 12 × monthly price, e.g. R$ 348,00. */
  monthlyForAYear: monthlyYearCents / 100,
  /** How much the yearly plan saves, e.g. R$ 49,00. */
  amount: (monthlyYearCents - yearlyCents) / 100,
  /** Whole percent, rounded down, e.g. 14. */
  percent: Math.floor(
    ((monthlyYearCents - yearlyCents) / monthlyYearCents) * 100
  ),
  /** Yearly price per month, e.g. R$ 24,92. */
  perMonth: Math.round(yearlyCents / 12) / 100,
} as const;

/** "14% de desconto (economia de R$ 49,00 por ano)". */
export function yearlyDiscountText(): string {
  return `${YEARLY_DISCOUNT.percent}% de desconto (economia de ${formatBRL(
    YEARLY_DISCOUNT.amount
  )} por ano)`;
}
