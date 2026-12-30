'use client';

import { PageHeader } from '@/components/layout/PageHeader';
import { TONES } from '@/components/library/tones';
import { EmptyState } from '@/components/panel/EmptyState';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useConfirm } from '@/components/ui/use-confirm';
import { useCSRF } from '@/hooks/useCSRF';
import { KitListSkeleton } from './KitSkeletons';
import { notify } from '@/lib/ui/notify';
import { useQuery } from '@tanstack/react-query';
import { Layers, MoreHorizontal, Plus } from 'lucide-react';
import Link from 'next/link';
import { type EditableKit, KITS_PATH } from './kitShared';
import { KitStack } from './KitStack';

type AdminKit = EditableKit & {
  id: string;
  slug: string;
  views: number;
  signups: number;
  downloads: number;
};

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700';

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** The kit list; each kit opens in its own editor page. */
export function KitsPanel() {
  const { data, isLoading, isError, refetch } = useQuery<AdminKit[]>({
    queryKey: ['admin-kits'],
    queryFn: async () => {
      const res = await fetch('/api/admin/kits');
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error('kits');
      return json.data;
    },
  });

  const copy = async (slug: string) => {
    const url = `${window.location.origin}/kit/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      notify.success('Link copiado.', url);
    } catch {
      window.prompt('Copie o link do kit:', url);
    }
  };

  const { csrfToken, fetchCSRFToken } = useCSRF();
  const [confirm, confirmDialog] = useConfirm();

  const remove = async (kit: AdminKit) => {
    const ok = await confirm({
      title: `Excluir “${kit.title || 'Kit sem título'}”?`,
      description:
        'O link deixa de funcionar e as contagens são apagadas. Não dá para desfazer.',
      confirmText: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/kits/${kit.id}`, {
      method: 'DELETE',
      headers: {
        'X-CSRF-Token': csrfToken ?? (await fetchCSRFToken()) ?? '',
      },
    }).catch(() => null);
    if (!res?.ok) return notify.error('Não foi possível excluir o kit.');
    notify.success('Kit excluído.');
    await refetch();
  };

  // The same button as "Nova atividade" in the library.
  const create = (
    <Link
      href={`${KITS_PATH}/novo`}
      className={`inline-flex h-9 w-fit items-center gap-2 rounded-md bg-neutral-900 px-4 text-sm font-semibold text-white hover:bg-neutral-800 focus-visible:ring-offset-2 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200 ${focusRing}`}
    >
      <Plus className="h-4 w-4" aria-hidden />
      Novo kit
    </Link>
  );

  return (
    <div className="h-full">
      <PageHeader
        band={TONES.sun.band}
        title="Kits"
        description="Junte atividades, conte como você usa e compartilhe o link com colegas."
        actions={data?.length ? create : undefined}
      />
      <div className="p-4">
        {isLoading ? (
          <KitListSkeleton />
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
              Crie o primeiro e copie o link para enviar.
            </EmptyState>
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-700 dark:bg-neutral-900">
            {data.map((kit) => (
              <li
                key={kit.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-neutral-50 dark:hover:bg-neutral-800"
              >
                <Link
                  href={`${KITS_PATH}/${kit.id}`}
                  className={`flex min-w-0 flex-1 basis-64 items-center gap-4 rounded-lg text-left ${focusRing}`}
                >
                  <KitStack ids={kit.activities.map((a) => a.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {kit.title || 'Kit sem título'}
                    </span>
                    <span className="block text-xs text-neutral-600 dark:text-neutral-400">
                      {kit.published
                        ? `No ar · ${plural(kit.views, 'visita', 'visitas')} · ${plural(kit.downloads, 'download', 'downloads')} · ${plural(kit.signups, 'conta nova', 'contas novas')}`
                        : `Rascunho · ${plural(kit.activities.length, 'atividade', 'atividades')}`}
                    </span>
                  </span>
                </Link>
                {kit.published && (
                  <button
                    type="button"
                    onClick={() => copy(kit.slug)}
                    className={`h-9 rounded-md border border-neutral-300 bg-white px-3 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 ${focusRing}`}
                  >
                    Copiar link
                  </button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`Mais opções de ${kit.title || 'Kit sem título'}`}
                    className={`rounded-md p-2 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800 ${focusRing}`}
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`${KITS_PATH}/${kit.id}`}>Editar</Link>
                    </DropdownMenuItem>
                    {kit.published && (
                      <DropdownMenuItem asChild>
                        <a
                          href={`/kit/${kit.slug}?origem=biblioteca`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Ver página
                        </a>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      className="text-red-700 dark:text-red-300"
                      onSelect={() => void remove(kit)}
                    >
                      Excluir
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}
