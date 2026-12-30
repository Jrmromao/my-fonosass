'use client';

import {
  type PendingActivity,
  PENDING_KEY,
  usePendingActivities,
} from '@/components/dashboard/ActivityReviewPanel';
import { LoadingBlock } from '@/components/ui/spinner';
import { useConfirm } from '@/components/ui/use-confirm';
import { useCSRF } from '@/hooks/useCSRF';
import { shortName } from '@/lib/activities/batch';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { BatchReview } from './BatchReview';
import type { BatchMetadata } from './BatchReviewForm';
import { MergeGrid } from './MergeGrid';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700';

/**
 * The Revisão tab: one queue of everything pending, with joining pages as a
 * tool on the side (docs/specs/envio-em-lote).
 */
export function BatchWorkspace() {
  const queryClient = useQueryClient();
  const { csrfToken, fetchCSRFToken } = useCSRF();
  /** A quick click can come before the token has arrived. */
  const token = async () => csrfToken ?? (await fetchCSRFToken()) ?? '';
  const { data, isLoading, isError, refetch } = usePendingActivities();
  const [joining, setJoining] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [published, setPublished] = useState(0);
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  // Once, when the queue appears: the whole working area in view, past the
  // page banner. Not on phones, where the page is read from the top.
  const reveal = useCallback((node: HTMLDivElement | null) => {
    if (node && window.matchMedia('(min-width: 1024px)').matches) {
      node.scrollIntoView?.({ block: 'start' });
    }
  }, []);

  // Oldest first (upload order): the API sends the newest first.
  const queue = (data ?? [])
    .filter((a) => a.status === 'PENDING_REVIEW')
    .reverse();

  const patchItem = (id: string, patch: Partial<PendingActivity>) =>
    queryClient.setQueryData<PendingActivity[]>(PENDING_KEY, (prev = []) =>
      prev.map((a) => (a.id === id ? { ...a, ...patch } : a))
    );

  /** Out of the queue, on to the next one. */
  const leaveQueue = (id: string, status: string, saved?: BatchMetadata) => {
    const index = queue.findIndex((a) => a.id === id);
    const next = queue[index + 1] ?? queue[index - 1];
    setCurrentId(next?.id ?? null);
    patchItem(id, { ...saved, status });
  };

  const post = async (url: string, body?: unknown) => {
    setProblem(null);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': await token(),
      },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (!res?.ok) {
      setProblem(json?.error ?? 'Não foi possível concluir.');
      return false;
    }
    return true;
  };

  const reload = (id: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: PENDING_KEY }),
      queryClient.invalidateQueries({
        queryKey: ['admin-activity-pages', id],
      }),
    ]);

  const merge = async (ids: string[]) => {
    if (!(await post('/api/admin/activities/merge', { ids }))) return false;
    await reload(ids[0]);
    return true;
  };

  const split = async (id: string) => {
    if (!(await post(`/api/admin/activities/${id}/split`))) return false;
    await reload(id);
    return true;
  };

  const undoPublish = async () => {
    if (!undo) return;
    if (await post(`/api/admin/activities/${undo.id}/undo-approval`)) {
      patchItem(undo.id, { status: 'PENDING_REVIEW' });
      setCurrentId(undo.id);
      setPublished((n) => n - 1);
    }
    setUndo(null);
  };

  const reject = async (activity: PendingActivity) => {
    const ok = await confirm({
      title: 'Rejeitar esta atividade?',
      description: `“${shortName(activity.name)}” sai da fila e não é publicada.`,
      confirmText: 'Rejeitar',
      destructive: true,
    });
    if (ok && (await post(`/api/admin/activities/${activity.id}/discard`))) {
      leaveQueue(activity.id, 'REJECTED');
    }
  };

  if (isLoading) return <LoadingBlock label="Carregando revisões..." />;
  if (isError) {
    return (
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Não foi possível carregar as revisões.{' '}
        <button
          type="button"
          onClick={() => refetch()}
          className="font-semibold underline underline-offset-4"
        >
          Tentar de novo
        </button>
      </p>
    );
  }

  const bar = `inline-flex h-10 items-center gap-1 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 ${focusRing}`;
  const status = (
    <p role="status" className="text-sm text-neutral-600 dark:text-neutral-400">
      {published > 0
        ? `${published} de ${published + queue.length} publicadas`
        : queue.length === 1
          ? '1 pendente'
          : `${queue.length} pendentes`}
    </p>
  );

  return (
    <div ref={reveal} className="scroll-mt-3 space-y-4">
      {queue.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {joining ? (
            <>
              <button
                type="button"
                className={bar}
                onClick={() => setJoining(false)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
                Voltar para a fila
              </button>
              {status}
            </>
          ) : (
            <>
              {status}
              <button
                type="button"
                className={bar}
                onClick={() => setJoining(true)}
              >
                Juntar páginas
              </button>
            </>
          )}
        </div>
      )}

      {problem && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          {problem}
        </p>
      )}

      {queue.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-neutral-200 bg-white px-6 py-20 text-center dark:border-neutral-800 dark:bg-neutral-900">
          <p className="font-display text-xl font-bold">
            {published > 0
              ? published === 1
                ? '1 atividade publicada'
                : `${published} atividades publicadas`
              : 'Nada para revisar'}
          </p>
          <Link
            href="/painel/biblioteca"
            className={`inline-flex h-10 items-center rounded-lg bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 ${focusRing}`}
          >
            Ver na biblioteca
          </Link>
        </div>
      ) : joining ? (
        <MergeGrid queue={queue} onMerge={merge} onSplit={split} />
      ) : (
        <BatchReview
          queue={queue}
          currentId={currentId}
          onSelect={setCurrentId}
          onSaved={patchItem}
          onPublished={(id, saved) => {
            setUndo({ id, name: saved.name });
            setPublished((n) => n + 1);
            leaveQueue(id, 'PUBLISHED', saved);
          }}
          onReject={(a) => void reject(a)}
        />
      )}

      {undo && (
        <div className="fixed bottom-20 left-4 z-50 flex items-center gap-4 rounded-xl bg-neutral-900 px-4 py-3 text-sm text-white shadow-lg dark:bg-neutral-100 dark:text-neutral-900 md:bottom-4">
          <span>“{undo.name}” publicada</span>
          <button
            type="button"
            onClick={() => void undoPublish()}
            className="font-bold text-emerald-300 hover:underline dark:text-emerald-800"
          >
            Desfazer
          </button>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
