'use client';

import { EmptyState } from '@/components/panel/EmptyState';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/lib/ui/notify';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Layers } from 'lucide-react';
import { useState } from 'react';
import { type EditableKit, KitEditor, NEW_KIT } from './KitEditor';
import { KitStack } from './KitStack';

type AdminKit = EditableKit & {
  id: string;
  slug: string;
  views: number;
  signups: number;
};

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700';

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Admin tab "Kits": the list and, one level down, the editor. */
export function KitsPanel() {
  const client = useQueryClient();
  const [editing, setEditing] = useState<EditableKit | null>(null);
  const { data, isLoading, isError, refetch } = useQuery<AdminKit[]>({
    queryKey: ['admin-kits'],
    queryFn: async () => {
      const res = await fetch('/api/admin/kits');
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error('kits');
      return json.data;
    },
  });

  if (editing) {
    return (
      <KitEditor
        initial={editing}
        onClose={() => {
          setEditing(null);
          void client.invalidateQueries({ queryKey: ['admin-kits'] });
          void client.invalidateQueries({ queryKey: ['kits'] });
        }}
      />
    );
  }

  const copy = async (slug: string) => {
    const url = `${window.location.origin}/kit/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      notify.success('Link copiado.', url);
    } catch {
      window.prompt('Copie o link do kit:', url);
    }
  };

  const create = (
    <button
      type="button"
      onClick={() => setEditing(NEW_KIT)}
      className={`h-10 rounded-md bg-coral-700 px-4 text-sm font-semibold text-white hover:bg-coral-800 focus-visible:ring-offset-2 ${focusRing}`}
    >
      Novo kit
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100">
          Kits
        </h2>
        {!!data?.length && create}
      </div>
      {isLoading ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : isError ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Não foi possível carregar os kits.{' '}
          <button
            type="button"
            onClick={() => refetch()}
            className="font-semibold underline underline-offset-2"
          >
            Tentar de novo
          </button>
        </p>
      ) : !data?.length ? (
        <div className="rounded-2xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900">
          <EmptyState icon={Layers} title="Nenhum kit ainda" action={create}>
            Junte algumas atividades, conte como você usa e compartilhe o link
            com colegas.
          </EmptyState>
        </div>
      ) : (
        <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-700 dark:bg-neutral-900">
          {data.map((kit) => (
            <li
              key={kit.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
            >
              <button
                type="button"
                onClick={() => setEditing(kit)}
                className={`flex min-w-0 flex-1 basis-64 items-center gap-4 rounded-lg text-left ${focusRing}`}
              >
                <KitStack ids={kit.activities.map((a) => a.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    {kit.title}
                  </span>
                  <span className="block text-xs text-neutral-600 dark:text-neutral-400">
                    {kit.published
                      ? `No ar · ${plural(kit.views, 'visita', 'visitas')} · ${plural(kit.signups, 'conta nova', 'contas novas')}`
                      : `Rascunho · ${plural(kit.activities.length, 'atividade', 'atividades')}`}
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-neutral-400 dark:text-neutral-500"
                  aria-hidden
                />
              </button>
              {kit.published && (
                <button
                  type="button"
                  onClick={() => copy(kit.slug)}
                  className={`h-9 rounded-md border border-neutral-300 bg-white px-3 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 ${focusRing}`}
                >
                  Copiar link
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
