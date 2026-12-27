'use client';

import { formatCep } from '@/lib/clinics/address';
import { formatCnpj } from '@/lib/clinics/cnpj';
import { cn } from '@/lib/utils';
import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/components/ui/use-confirm';
import { notify } from '@/lib/ui/notify';
import {
  focusRing,
  formatDateBR,
  GHOST,
  useSend,
} from '@/components/clinics/clientApi';

interface AdminClinic {
  id: string;
  handle: string;
  name: string;
  cnpj: string;
  uf: string;
  cityName: string;
  street: string;
  number: string;
  neighborhood: string;
  cep: string;
  status: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  needsReview: boolean;
  suspended: boolean;
  published: boolean;
  seatLimit: number;
  activeMembers: number;
  submittedAt: string | null;
  ownerName: string;
  ownerEmail: string;
}

const FILTERS = [
  { value: 'pending', label: 'Aguardando aprovação' },
  { value: 'review', label: 'Alterações para revisar' },
  { value: 'approved', label: 'Aprovadas' },
  { value: 'all', label: 'Todas' },
] as const;

const STATUS = {
  DRAFT: 'Rascunho',
  PENDING_REVIEW: 'Aguardando',
  APPROVED: 'Aprovada',
  REJECTED: 'Recusada',
} as const;

/** Admin queue of clinics (docs/specs/clinicas, R2, R4a, R11). */
/** Toast after each moderation action. */
const MODERATED: Record<string, string> = {
  approve: 'Clínica aprovada.',
  reject: 'Clínica recusada.',
  suspend: 'Clínica suspensa.',
  unsuspend: 'Suspensão retirada.',
  reviewed: 'Marcada como revisada.',
};

export function ClinicModerationPanel() {
  const send = useSend();
  const [filter, setFilter] =
    useState<(typeof FILTERS)[number]['value']>('pending');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<AdminClinic[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(
      `/api/admin/clinicas?status=${filter}&pagina=${page}`,
      {
        cache: 'no-store',
      }
    ).catch(() => null);
    const body = (await res?.json().catch(() => null)) as {
      success: boolean;
      data?: AdminClinic[];
      pagination?: { totalPages: number };
      error?: string;
    } | null;
    setLoading(false);
    if (body?.success) {
      setRows(body.data ?? []);
      setTotalPages(body.pagination?.totalPages ?? 1);
      setError(null);
    } else {
      setError(body?.error ?? 'Não foi possível carregar as clínicas.');
    }
  }, [filter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const moderate = async (c: AdminClinic, action: string) => {
    let reason: string | undefined;
    if (action === 'reject') {
      reason = window
        .prompt('Motivo da recusa (a responsável vê este texto):')
        ?.trim();
      if (!reason) return;
    }
    if (
      action === 'suspend' &&
      !(await confirm({
        title: `Suspender ${c.name}?`,
        description:
          'A página sai do ar e a equipe paga pela clínica tem 14 dias de acesso.',
        confirmText: 'Suspender',
        destructive: true,
      }))
    ) {
      return;
    }
    setBusy(c.id);
    const body = await send(`/api/admin/clinicas/${c.id}/moderar`, 'POST', {
      action,
      ...(reason ? { reason } : {}),
    });
    setBusy(null);
    if (body.success) notify.success(MODERATED[action] ?? 'Feito.', c.name);
    else notify.error(body.error);
    await load();
  };

  const seats = async (c: AdminClinic) => {
    const raw = window.prompt(
      'Número de vagas pagas pela clínica (1 a 100):',
      String(c.seatLimit)
    );
    if (!raw) return;
    setBusy(c.id);
    const body = await send(`/api/admin/clinicas/${c.id}/vagas`, 'POST', {
      seatLimit: Number(raw),
    });
    setBusy(null);
    if (body.success) notify.success('Vagas atualizadas.', c.name);
    else notify.error(body.error);
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtro">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => {
              setFilter(f.value);
              setPage(1);
            }}
            className={cn(
              'h-9 rounded-full border px-4 text-sm font-medium',
              focusRing,
              filter === f.value
                ? 'border-neutral-900 bg-neutral-900 text-white'
                : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800'
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-sm text-coral-800 dark:text-coral-300">
          {error}
        </p>
      )}

      <div
        className={cn(
          'overflow-x-auto rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900',
          loading && 'opacity-60'
        )}
        aria-busy={loading}
      >
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-600 dark:border-neutral-800 dark:bg-neutral-800/50 dark:text-neutral-400">
            <tr>
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                Clínica
              </th>
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                Conferência
              </th>
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                Situação
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {rows.length === 0 && !loading && (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-12 text-center text-sm text-neutral-600 dark:text-neutral-300"
                >
                  Nenhuma clínica aqui.
                </td>
              </tr>
            )}
            {rows.map((c) => (
              <tr key={c.id} className="align-top">
                <td className="px-4 py-3">
                  <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {c.name}
                  </p>
                  <p className="text-neutral-600 dark:text-neutral-300">
                    @{c.handle}
                  </p>
                  <a
                    href={`/previa/clinica/${c.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`rounded-sm font-semibold text-neutral-900 underline underline-offset-2 dark:text-neutral-100 ${focusRing}`}
                  >
                    Ver prévia da página
                  </a>
                  <p className="mt-1 text-neutral-600 dark:text-neutral-300">
                    {c.ownerName} · {c.ownerEmail}
                  </p>
                </td>
                <td className="px-4 py-3 text-neutral-700 dark:text-neutral-200">
                  <p>CNPJ {formatCnpj(c.cnpj)}</p>
                  <p>
                    {c.street}, {c.number} - {c.neighborhood}
                  </p>
                  <p>
                    {c.cityName}/{c.uf} · {formatCep(c.cep)}
                  </p>
                </td>
                <td className="px-4 py-3 text-neutral-700 dark:text-neutral-200">
                  <p>
                    {STATUS[c.status]}
                    {c.suspended ? ' · Suspensa' : ''}
                    {c.needsReview ? ' · Revisar alterações' : ''}
                  </p>
                  <p className="text-neutral-600 dark:text-neutral-300">
                    {c.activeMembers} na equipe · {c.seatLimit} vagas
                  </p>
                  {c.submittedAt && (
                    <p className="text-neutral-600 dark:text-neutral-300">
                      Enviada em {formatDateBR(c.submittedAt)}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap justify-end gap-1">
                    {(c.status === 'PENDING_REVIEW' ||
                      c.status === 'REJECTED') && (
                      <button
                        type="button"
                        className={GHOST}
                        disabled={busy === c.id}
                        onClick={() => moderate(c, 'approve')}
                      >
                        Aprovar
                      </button>
                    )}
                    {c.status === 'PENDING_REVIEW' && (
                      <button
                        type="button"
                        className={GHOST}
                        disabled={busy === c.id}
                        onClick={() => moderate(c, 'reject')}
                      >
                        Recusar
                      </button>
                    )}
                    {c.needsReview && (
                      <button
                        type="button"
                        className={GHOST}
                        disabled={busy === c.id}
                        onClick={() => moderate(c, 'reviewed')}
                      >
                        Marcar revisada
                      </button>
                    )}
                    <button
                      type="button"
                      className={GHOST}
                      disabled={busy === c.id}
                      onClick={() => seats(c)}
                    >
                      Vagas
                    </button>
                    <button
                      type="button"
                      className={cn(
                        GHOST,
                        'text-coral-800 dark:text-coral-300 hover:text-coral-900 dark:hover:text-coral-100'
                      )}
                      disabled={busy === c.id}
                      onClick={() =>
                        moderate(c, c.suspended ? 'unsuspend' : 'suspend')
                      }
                    >
                      {c.suspended ? 'Liberar' : 'Suspender'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <button
            type="button"
            className={GHOST}
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Anterior
          </button>
          <span>
            {page} de {totalPages}
          </span>
          <button
            type="button"
            className={GHOST}
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Próxima
          </button>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
