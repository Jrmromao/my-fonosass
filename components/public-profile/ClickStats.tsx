'use client';

import { EmptyState } from '@/components/panel/EmptyState';
import { Skeleton } from '@/components/ui/skeleton';
import { MousePointerClick } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface ClickStatsData {
  total: number;
  porDia: { dia: string; cliques: number }[];
  origens: { origem: string; cliques: number }[];
}

/** "2026-12-24" -> "24/12". */
function shortDate(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

function sourceLabel(source: string): string {
  return source === '' ? 'Direto' : source;
}

function clicks(n: number): string {
  return n === 1 ? '1 clique' : `${n.toLocaleString('pt-BR')} cliques`;
}

/**
 * "Cliques (últimos 30 dias)" (docs/specs/encurtador-perfil, R5, R7):
 * total, one bar per day and the top sources. Plain bars, no chart library.
 */
export function ClickStats({
  endpoint,
  className = '',
}: {
  /** /api/painel/perfil-publico/cliques or /api/painel/clinica/cliques */
  endpoint: string;
  className?: string;
}) {
  const [data, setData] = useState<ClickStatsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch(endpoint, { cache: 'no-store' })
      .then((res) => res.json())
      .then(
        (body: { success: boolean; data?: ClickStatsData; error?: string }) => {
          if (cancelled) return;
          if (body.success && body.data) setData(body.data);
          else setError(body.error ?? 'Não foi possível carregar os cliques.');
        }
      )
      .catch(() => {
        if (!cancelled) setError('Não foi possível carregar os cliques.');
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint]);

  const max = Math.max(1, ...(data?.porDia.map((d) => d.cliques) ?? [0]));

  return (
    <div className={className}>
      <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-neutral-100">
        Cliques (últimos 30 dias)
      </h2>
      {error && (
        <p
          role="alert"
          className="mt-2 text-sm text-coral-800 dark:text-coral-300"
        >
          {error}
        </p>
      )}
      {!data && !error && (
        <div role="status" className="mt-3 space-y-3">
          <span className="sr-only">Carregando os cliques…</span>
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
      {data && data.total === 0 && (
        <EmptyState icon={MousePointerClick} title="Ainda não há cliques">
          Coloque o link na bio do Instagram ou envie pelo WhatsApp.
        </EmptyState>
      )}
      {data && data.total > 0 && (
        <>
          <p className="mt-2 font-display text-3xl font-bold text-neutral-900 dark:text-neutral-100">
            {data.total.toLocaleString('pt-BR')}
            <span className="ml-2 text-sm font-normal text-neutral-600 dark:text-neutral-300">
              {data.total === 1 ? 'clique' : 'cliques'}
            </span>
          </p>
          <ol
            aria-label="Cliques por dia"
            className="mt-4 flex h-24 items-end gap-0.5"
          >
            {data.porDia.map((day) => (
              <li
                key={day.dia}
                title={`${shortDate(day.dia)}: ${clicks(day.cliques)}`}
                className="flex h-full flex-1 items-end"
              >
                <span className="sr-only">
                  {shortDate(day.dia)}: {clicks(day.cliques)}
                </span>
                <span
                  aria-hidden
                  className={`w-full rounded-t-sm ${day.cliques > 0 ? 'bg-coral-700' : 'bg-neutral-200 dark:bg-neutral-700'}`}
                  style={{
                    height: `${Math.max(4, (day.cliques / max) * 100)}%`,
                  }}
                />
              </li>
            ))}
          </ol>
          <div
            aria-hidden
            className="mt-1 flex justify-between text-xs text-neutral-500 dark:text-neutral-400"
          >
            <span>{shortDate(data.porDia[0].dia)}</span>
            <span>{shortDate(data.porDia[data.porDia.length - 1].dia)}</span>
          </div>
          {data.origens.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                De onde vieram
              </h3>
              <ul className="mt-2 space-y-1 text-sm">
                {data.origens.map((source) => (
                  <li
                    key={source.origem}
                    className="flex justify-between gap-3 text-neutral-700 dark:text-neutral-200"
                  >
                    <span className="truncate">
                      {sourceLabel(source.origem)}
                    </span>
                    <span className="font-semibold">
                      {source.cliques.toLocaleString('pt-BR')}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
