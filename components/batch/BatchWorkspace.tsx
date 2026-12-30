'use client';

import {
  type PendingActivity,
  PENDING_KEY,
  usePendingActivities,
} from '@/components/dashboard/ActivityReviewPanel';
import { useConfirm } from '@/components/ui/use-confirm';
import { useCSRF } from '@/hooks/useCSRF';
import { shortName } from '@/lib/activities/batch';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { BatchReview } from './BatchReview';
import type { BatchMetadata } from './BatchReviewForm';
import { MergeGrid } from './MergeGrid';

type Step = 'merge' | 'complete' | 'others';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700';

/**
 * The Revisão tab when there is a batch upload: join pages, then complete and
 * publish (docs/specs/envio-em-lote).
 */
export function BatchWorkspace({ others }: { others: ReactNode }) {
  const queryClient = useQueryClient();
  const { csrfToken, fetchCSRFToken } = useCSRF();
  /** A quick click can come before the token has arrived. */
  const token = async () => csrfToken ?? (await fetchCSRFToken()) ?? '';
  const { data } = usePendingActivities();
  const [step, setStep] = useState<Step>('merge');
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [published, setPublished] = useState(0);
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  // Upload order: the queue the API sends is newest first.
  const queue = (data ?? [])
    .filter((a) => a.fromBatch && a.status === 'PENDING_REVIEW')
    .reverse();
  const otherCount = (data ?? []).filter(
    (a) => !a.fromBatch && a.status === 'PENDING_REVIEW'
  ).length;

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

  const steps: { value: Step; label: string }[] = [
    { value: 'merge', label: '1 · Juntar páginas' },
    { value: 'complete', label: '2 · Completar e publicar' },
    ...(otherCount
      ? [{ value: 'others' as const, label: `Outras (${otherCount})` }]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-neutral-200/70 p-1 dark:bg-neutral-800">
          {steps.map((s) => (
            <button
              key={s.value}
              type="button"
              aria-pressed={step === s.value}
              onClick={() => setStep(s.value)}
              className={`h-9 rounded-lg px-4 text-sm font-semibold ${focusRing} ${step === s.value ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-950 dark:text-neutral-100' : 'text-neutral-600 dark:text-neutral-400'}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <p
          role="status"
          className="text-sm text-neutral-600 dark:text-neutral-400"
        >
          {published > 0
            ? `${published} de ${published + queue.length} publicadas`
            : `${queue.length} para completar`}
        </p>
      </div>

      {problem && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          {problem}
        </p>
      )}

      {step === 'others' && others ? (
        others
      ) : queue.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-neutral-200 bg-white px-6 py-20 text-center dark:border-neutral-800 dark:bg-neutral-900">
          <p className="font-display text-xl font-bold">
            {published > 0
              ? published === 1
                ? '1 atividade publicada'
                : `${published} atividades publicadas`
              : 'Nada para completar'}
          </p>
          <Link
            href="/painel/biblioteca"
            className={`inline-flex h-10 items-center rounded-lg bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 ${focusRing}`}
          >
            Ver na biblioteca
          </Link>
        </div>
      ) : step === 'merge' ? (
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
