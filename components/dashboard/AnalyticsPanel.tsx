'use client';

import { Skeleton } from '@/components/ui/skeleton';
import {
  TYPE_LABELS,
  label,
  phonemeLabel,
  subjectLabel,
} from '@/lib/activityLabels';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Clock,
  Download,
  Percent,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';

interface Bucket {
  start: string;
  count: number;
}

interface Analytics {
  kits?: {
    downloadsThisMonth: number;
    top: {
      id: string;
      title: string;
      downloads: number;
      views: number;
      signups: number;
    }[];
  };
  users: {
    total: number;
    thisMonth: number;
    lastMonth: number;
    growth: number | null;
    pro: number;
    conversionRate: number;
    monthly: Bucket[];
  };
  library: {
    published: number;
    publishedThisWeek: number;
    pendingReview: number;
    byPhoneme: { phoneme: string; count: number }[];
    byType: { type: string; count: number }[];
  };
  downloads: {
    thisMonth: number;
    lastMonth: number;
    growth: number | null;
    weekly: Bucket[];
    top: {
      id: string;
      name: string;
      phoneme: string;
      type: string;
      count: number;
    }[];
  };
}

const nf = new Intl.NumberFormat('pt-BR');
const fmt = (n: number) => nf.format(n);

const card =
  'rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900 sm:p-5';

export function AnalyticsPanel() {
  const { data, isLoading, isError, refetch } = useQuery<{ data: Analytics }>({
    queryKey: ['admin-analytics'],
    queryFn: async () => {
      const res = await fetch('/api/admin/analytics');
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Carregando números">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    );
  }

  const stats = data?.data;
  if (isError || !stats) {
    return (
      <div
        className={cn(card, 'text-sm text-neutral-600 dark:text-neutral-400')}
      >
        Não foi possível carregar os números.{' '}
        <button
          type="button"
          onClick={() => refetch()}
          className="font-semibold text-coral-700 underline underline-offset-4 dark:text-coral-300"
        >
          Tentar de novo
        </button>
      </div>
    );
  }

  const { users, library, downloads, kits } = stats;

  return (
    <div className="space-y-4">
      {/* Headline numbers */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          icon={Download}
          label="Downloads no mês"
          value={fmt(downloads.thisMonth)}
          change={downloads.growth}
          changeLabel="vs. mês anterior"
        />
        <StatCard
          icon={Users}
          label="Usuários"
          value={fmt(users.total)}
          hint={`+${fmt(users.thisMonth)} este mês`}
        />
        <StatCard
          icon={Sparkles}
          label="Assinantes Pro"
          value={fmt(users.pro)}
        />
        <StatCard
          icon={Percent}
          label="Conversão"
          value={`${users.conversionRate.toLocaleString('pt-BR')}%`}
          hint="usuários com Pro ativo"
        />
        <StatCard
          icon={BookOpen}
          label="Atividades publicadas"
          value={fmt(library.published)}
          hint={`+${fmt(library.publishedThisWeek)} nos últimos 7 dias`}
        />
        <StatCard
          icon={Clock}
          label="Pendentes de revisão"
          value={fmt(library.pendingReview)}
          tone={library.pendingReview > 0 ? 'attention' : undefined}
          hint={library.pendingReview > 0 ? 'aguardando você' : 'tudo revisado'}
        />
      </div>

      {/* Trends */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className={cn(card, 'lg:col-span-3')}>
          <SectionTitle
            title="Downloads por semana"
            subtitle={`Últimas ${downloads.weekly.length} semanas`}
          />
          <ColumnChart
            buckets={downloads.weekly}
            label={(d) =>
              d.toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                timeZone: 'UTC',
              })
            }
            describe={(d, n) =>
              `Semana de ${d.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}: ${fmt(n)} downloads`
            }
            everyOther
          />
        </section>
        <section className={cn(card, 'lg:col-span-2')}>
          <SectionTitle
            title="Novos usuários"
            subtitle={`Últimos ${users.monthly.length} meses`}
          />
          <ColumnChart
            buckets={users.monthly}
            label={(d) =>
              d.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' })
            }
            describe={(d, n) =>
              `${d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}: ${fmt(n)} novos usuários`
            }
            tone="violet"
          />
        </section>
      </div>

      {/* Breakdowns */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={card}>
          <SectionTitle title="Mais baixadas" subtitle="Desde o início" />
          {downloads.top.length === 0 ? (
            <Empty text="Ainda não há downloads." />
          ) : (
            <BarList
              rows={downloads.top.map((a) => ({
                key: a.id,
                label: a.name,
                sub: a.type ? subjectLabel(a.phoneme, a.type) : undefined,
                value: a.count,
              }))}
            />
          )}
        </section>
        <section className={card}>
          <SectionTitle
            title="Biblioteca por categoria"
            subtitle="Publicadas"
          />
          {library.byType.length === 0 ? (
            <Empty text="Nenhuma atividade publicada." />
          ) : (
            <BarList
              tone="sun"
              rows={library.byType.map((t) => ({
                key: t.type,
                label: label(TYPE_LABELS, t.type),
                value: t.count,
              }))}
            />
          )}
        </section>
        <section className={card}>
          <SectionTitle
            title="Biblioteca por fonema"
            subtitle="Publicadas, do maior para o menor"
          />
          {library.byPhoneme.length === 0 ? (
            <Empty text="Nenhuma atividade de fonema publicada." />
          ) : (
            <BarList
              tone="sky"
              limit={8}
              rows={library.byPhoneme.map((p) => ({
                key: p.phoneme,
                label: phonemeLabel(p.phoneme),
                value: p.count,
              }))}
            />
          )}
        </section>
      </div>

      {kits && kits.top.length > 0 && (
        <section className={card}>
          <SectionTitle
            title="Kits baixados"
            subtitle={`${fmt(kits.downloadsThisMonth)} neste mês · abaixo, desde o início`}
          />
          <BarList
            rows={kits.top.map((k) => ({
              key: k.id,
              label: k.title,
              sub: `${fmt(k.views)} visitas · ${fmt(k.signups)} contas novas`,
              value: k.downloads,
            }))}
          />
        </section>
      )}

      <p className="pt-2 text-center text-xs text-muted-foreground">
        Dados agregados e anonimizados. Nenhuma informação pessoal é exibida
        nesta página.
      </p>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label: title,
  value,
  hint,
  change,
  changeLabel,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  /** Percent change; null = nothing to compare with. */
  change?: number | null;
  changeLabel?: string;
  tone?: 'attention';
}) {
  return (
    <div
      className={cn(
        card,
        'flex flex-col gap-2',
        tone === 'attention' &&
          'border-sun-300 bg-sun-100/60 dark:border-sun-500/40 dark:bg-sun-500/10'
      )}
    >
      <div className="flex items-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-400">
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="truncate">{title}</span>
      </div>
      <p className="font-display text-2xl font-bold tabular-nums text-violet-950 dark:text-white sm:text-3xl">
        {value}
      </p>
      {change !== undefined ? (
        <p className="text-xs text-neutral-600 dark:text-neutral-400">
          {change === null ? (
            'sem dados do mês anterior'
          ) : (
            <>
              <span
                className={cn(
                  'font-semibold',
                  change > 0 && 'text-emerald-700 dark:text-emerald-400',
                  change < 0 && 'text-red-700 dark:text-red-400'
                )}
              >
                {change > 0 ? '+' : ''}
                {change}%
              </span>{' '}
              {changeLabel}
            </>
          )}
        </p>
      ) : (
        hint && (
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function SectionTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-4">
      <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
        {title}
      </h2>
      {subtitle && (
        <p className="text-xs text-neutral-600 dark:text-neutral-400">
          {subtitle}
        </p>
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="py-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
      {text}
    </p>
  );
}

const BAR_TONES = {
  coral: 'bg-coral-500 dark:bg-coral-400',
  violet: 'bg-violet-500 dark:bg-violet-400',
  sun: 'bg-sun-400',
  sky: 'bg-sky-400',
} as const;

/** Vertical bars, one per period. Screen readers get a list of values. */
function ColumnChart({
  buckets,
  label: labelOf,
  describe,
  tone = 'coral',
  everyOther = false,
}: {
  buckets: Bucket[];
  label: (d: Date) => string;
  describe: (d: Date, n: number) => string;
  tone?: keyof typeof BAR_TONES;
  /** Label every other bar (narrow bars). */
  everyOther?: boolean;
}) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const total = buckets.reduce((sum, b) => sum + b.count, 0);

  return (
    <div>
      <p className="mb-3 text-xs text-neutral-600 dark:text-neutral-400">
        Total no período:{' '}
        <span className="font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
          {fmt(total)}
        </span>
      </p>
      <ul className="sr-only">
        {buckets.map((b) => (
          <li key={b.start}>{describe(new Date(b.start), b.count)}</li>
        ))}
      </ul>
      <div aria-hidden className="flex h-40 items-end gap-1 sm:gap-1.5">
        {buckets.map((b, i) => {
          const d = new Date(b.start);
          const isLast = i === buckets.length - 1;
          return (
            <div
              key={b.start}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
              title={describe(d, b.count)}
            >
              <span className="text-[10px] tabular-nums text-neutral-600 opacity-0 transition-opacity group-hover:opacity-100 dark:text-neutral-400">
                {fmt(b.count)}
              </span>
              <div
                className={cn(
                  'w-full rounded-t-md transition-opacity',
                  b.count === 0
                    ? 'bg-neutral-100 dark:bg-neutral-800'
                    : BAR_TONES[tone],
                  !isLast && b.count > 0 && 'opacity-70 group-hover:opacity-100'
                )}
                style={{ height: `${Math.max(2, (b.count / max) * 100)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div aria-hidden className="mt-2 flex gap-1 sm:gap-1.5">
        {buckets.map((b, i) => (
          <span
            key={b.start}
            className="min-w-0 flex-1 truncate text-center text-[10px] text-neutral-500 dark:text-neutral-400"
          >
            {!everyOther || i % 2 === buckets.length % 2
              ? labelOf(new Date(b.start))
              : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Ranked rows with a bar proportional to the largest value. */
function BarList({
  rows,
  tone = 'coral',
  limit,
}: {
  rows: { key: string; label: string; sub?: string; value: number }[];
  tone?: keyof typeof BAR_TONES;
  limit?: number;
}) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const rest = rows.slice(shown.length);
  const max = Math.max(1, ...rows.map((r) => r.value));

  return (
    <ol className="space-y-3">
      {shown.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-neutral-900 dark:text-neutral-100">
              {r.label}
              {r.sub && (
                <span className="ml-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                  {r.sub}
                </span>
              )}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
              {fmt(r.value)}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
            <div
              className={cn('h-full rounded-full', BAR_TONES[tone])}
              style={{ width: `${(r.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
      {rest.length > 0 && (
        <li className="text-xs text-neutral-600 dark:text-neutral-400">
          +{rest.length} {rest.length === 1 ? 'outro' : 'outros'} com{' '}
          {fmt(rest.reduce((s, r) => s + r.value, 0))} no total
        </li>
      )}
    </ol>
  );
}
