'use client';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { HistoryItem } from '@/lib/account/historyView';
import { isClinicsEnabled } from '@/lib/features';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

interface Response {
  success: boolean;
  data?: HistoryItem[];
  pagination?: { page: number; totalPages: number };
}

/** How often an open, visible history asks for news. */
export const HISTORY_REFRESH_MS = 10_000;

const when = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

/** What each history records. Keep in step with lib/account/eventTypes.ts. */
function recorded(scope: 'account' | 'clinic'): string[] {
  if (scope === 'clinic') {
    return [
      'Convites enviados, entradas, saídas e mudanças de quem paga',
      'Alterações na página, envio para aprovação, aprovação e suspensão',
      'Falhas no pagamento da clínica',
    ];
  }
  return [
    'Assinatura: início, pagamentos, falhas de cobrança e cancelamentos',
    ...(isClinicsEnabled()
      ? [
          'Clínicas: convites recebidos e respostas, entrada e saída da equipe e mudanças no acesso pago pela clínica',
        ]
      : []),
  ];
}

function Legend({ scope }: { scope: 'account' | 'clinic' }) {
  return (
    <div className="rounded-2xl bg-violet-50 p-4 text-sm text-neutral-700 dark:bg-violet-950/40 dark:text-neutral-200">
      <p className="font-semibold text-neutral-900 dark:text-neutral-100">
        O que fica registrado aqui
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {recorded(scope).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="mt-2">
        {scope === 'clinic'
          ? 'Os pagamentos e a assinatura de cada profissional não aparecem.'
          : 'Também mostramos se o e-mail de aviso foi enviado. Logins e downloads não são registrados.'}{' '}
        Cobrança e acesso ficam guardados por 5 anos; o restante, por 12 meses.
        O que aconteceu antes de o histórico existir não aparece.
      </p>
    </div>
  );
}

/** Billing and access history (docs/specs/historico-conta, R2 and R6). */
export function AccountHistory({
  url,
  scope = 'account',
  refreshOn,
}: {
  url: string;
  scope?: 'account' | 'clinic';
  /** Refresh at once when this changes (e.g. the screen reloaded its data). */
  refreshOn?: unknown;
}) {
  return (
    <div className="space-y-4">
      <Legend scope={scope} />
      <HistoryList url={url} refreshOn={refreshOn} />
    </div>
  );
}

function HistoryList({ url, refreshOn }: { url: string; refreshOn?: unknown }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, refetch } = useQuery<Response>({
    queryKey: ['account-history', url, page],
    staleTime: 0,
    // Paused by React Query while the browser tab is hidden.
    refetchInterval: HISTORY_REFRESH_MS,
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
    queryFn: async () => {
      const res = await fetch(`${url}?page=${page}`);
      if (!res.ok) throw new Error('history');
      return res.json();
    },
  });

  const seen = useRef(refreshOn);
  useEffect(() => {
    if (seen.current === refreshOn) return;
    seen.current = refreshOn;
    void refetch();
  }, [refreshOn, refetch]);

  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (!data?.success) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Não foi possível carregar o histórico. Atualize a página.
      </p>
    );
  }
  const items = data.data ?? [];
  if (!items.length) {
    return (
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Ainda não há nada no histórico.
      </p>
    );
  }
  const pages = data.pagination?.totalPages ?? 1;

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {items.map((item) => (
          <li key={item.id} className="py-3">
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {item.label}
            </p>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              <time dateTime={item.createdAt}>
                {when.format(new Date(item.createdAt))}
              </time>
              {item.email === 'sent' && ' · E-mail enviado'}
              {item.email === 'not_sent' && ' · E-mail ainda não enviado'}
            </p>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Anterior
          </Button>
          <span className="text-sm text-neutral-600 dark:text-neutral-400">
            Página {page} de {pages}
          </span>
          <Button
            variant="outline"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            Próxima
          </Button>
        </div>
      )}
    </div>
  );
}
