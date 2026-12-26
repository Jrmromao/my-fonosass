'use client';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { HistoryItem } from '@/lib/account/historyView';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

interface Response {
  success: boolean;
  data?: HistoryItem[];
  pagination?: { page: number; totalPages: number };
}

const when = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

/** Billing and access history (docs/specs/historico-conta, R2 and R6). */
export function AccountHistory({ url }: { url: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError } = useQuery<Response>({
    queryKey: ['account-history', url, page],
    staleTime: 30_000,
    queryFn: async () => {
      const res = await fetch(`${url}?page=${page}`);
      if (!res.ok) throw new Error('history');
      return res.json();
    },
  });

  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (isError || !data?.success) {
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
