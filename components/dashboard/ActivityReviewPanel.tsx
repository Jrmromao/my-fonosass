'use client';

import { BatchWorkspace } from '@/components/batch/BatchWorkspace';
import { ActivityPagesViewer } from '@/components/dashboard/ActivityPagesViewer';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LoadingBlock } from '@/components/ui/spinner';
import { subjectLabel } from '@/lib/activityLabels';
import { cn } from '@/lib/utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCheck,
  Clock,
  FileText,
  Inbox,
  UserRound,
  X,
} from 'lucide-react';
import { useState } from 'react';

export interface PendingActivity {
  id: string;
  name: string;
  phoneme: string;
  type: string;
  status: string;
  createdAt: string;
  description: string;
  author?: string | null;
  pageCount?: number;
  thumbnailUrl?: string | null;
  files?: { id: string; s3Key: string; fileType: string }[];
  /** From the batch upload: joined and completed in its own workspace. */
  fromBatch?: boolean;
}

export const PENDING_KEY = ['admin-pending-activities'];

/** Pending activities, shared by the Revisão tab and its count badge. */
export function usePendingActivities(enabled = true) {
  return useQuery<PendingActivity[]>({
    queryKey: PENDING_KEY,
    enabled,
    queryFn: async () => {
      const res = await fetch('/api/admin/activities/pending');
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error('failed');
      return data.activities ?? [];
    },
    staleTime: 30_000,
    // Others (and the batch upload) add to the queue between visits.
    refetchOnMount: 'always',
    // Each read signs new image addresses: not on every window focus.
    refetchOnWindowFocus: false,
  });
}

const dateFmt = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

export function ActivityReviewPanel() {
  const { data } = usePendingActivities();
  if (!data?.some((a) => a.fromBatch)) return <SingleReview />;
  const others = data.some((a) => !a.fromBatch);
  return <BatchWorkspace others={others ? <SingleReview /> : null} />;
}

/** Activities created one at a time: read, then approve or reject. */
function SingleReview() {
  const queryClient = useQueryClient();
  const {
    data: everything = [],
    isLoading,
    isError,
    refetch,
  } = usePendingActivities();
  const activities = everything.filter((a) => !a.fromBatch);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Rejecting takes the activity out of the queue: confirm first.
  const [confirmReject, setConfirmReject] = useState<PendingActivity | null>(
    null
  );

  const pending = activities.filter((a) => a.status === 'PENDING_REVIEW');
  const decided = activities.filter((a) => a.status !== 'PENDING_REVIEW');
  const selected = activities.find((a) => a.id === selectedId);

  // Below lg the list and the detail take turns on screen: open the detail
  // at its top, and "Voltar" returns to the list.
  const select = (id: string | null) => {
    setSelectedId(id);
    setActionError(null);
    if (id && window.matchMedia('(max-width: 1023px)').matches) {
      window.scrollTo({ top: 0 });
    }
  };

  // Update the list only after the server confirms, then move on to the
  // next pending activity so a queue can be reviewed in one go.
  const review = async (
    activity: PendingActivity,
    action: 'approve' | 'discard',
    status: 'PUBLISHED' | 'REJECTED'
  ) => {
    setActionError(null);
    setNotice(null);
    setBusy(activity.id);
    try {
      const res = await fetch(
        `/api/admin/activities/${activity.id}/${action}`,
        {
          method: 'POST',
        }
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setActionError(json.error || 'Não foi possível concluir a ação.');
        return;
      }
      const index = pending.findIndex((a) => a.id === activity.id);
      const remaining = pending.filter((a) => a.id !== activity.id);
      queryClient.setQueryData<PendingActivity[]>(PENDING_KEY, (prev = []) =>
        prev.map((a) => (a.id === activity.id ? { ...a, status } : a))
      );
      setNotice(
        `“${activity.name}” ${status === 'PUBLISHED' ? 'foi publicada' : 'foi rejeitada'}.`
      );
      const next = remaining[Math.min(index, remaining.length - 1)];
      setSelectedId(next ? next.id : null);
    } catch {
      setActionError('Não foi possível concluir a ação. Tente novamente.');
    } finally {
      setBusy(null);
    }
  };

  if (isLoading) {
    return <LoadingBlock label="Carregando revisões..." />;
  }

  if (isError) {
    return (
      <p className="rounded-xl border border-neutral-200 p-4 text-sm text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
        Não foi possível carregar as revisões.{' '}
        <button
          type="button"
          onClick={() => refetch()}
          className="font-semibold text-coral-700 underline underline-offset-4 dark:text-coral-300"
        >
          Tentar de novo
        </button>
      </p>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center dark:border-neutral-700">
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
          <CheckCheck className="h-6 w-6" aria-hidden />
        </span>
        <p className="font-semibold text-neutral-900 dark:text-neutral-100">
          Nada para revisar
        </p>
        <p className="mt-1 max-w-sm text-sm text-neutral-600 dark:text-neutral-400">
          Atividades criadas e enviadas para revisão aparecem aqui.
        </p>
      </div>
    );
  }

  const listItem = (activity: PendingActivity) => {
    const done = activity.status !== 'PENDING_REVIEW';
    const isSelected = selectedId === activity.id;
    return (
      <button
        key={activity.id}
        type="button"
        onClick={() => select(activity.id)}
        aria-current={isSelected ? 'true' : undefined}
        className={cn(
          'flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors',
          isSelected
            ? 'border-coral-300 bg-coral-50 shadow-sm dark:border-coral-800 dark:bg-coral-900/20'
            : 'border-transparent hover:bg-white dark:hover:bg-neutral-800/60',
          done && 'opacity-70'
        )}
      >
        <span className="flex h-14 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white ring-1 ring-neutral-200 dark:bg-neutral-800 dark:ring-neutral-700">
          {activity.thumbnailUrl ? (
            <img
              src={activity.thumbnailUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <FileText className="h-5 w-5 text-neutral-400" aria-hidden />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center justify-between gap-2">
            <span
              className={cn(
                'truncate text-sm font-semibold',
                done
                  ? 'text-neutral-500 line-through decoration-neutral-300 dark:text-neutral-400'
                  : 'text-neutral-900 dark:text-white'
              )}
            >
              {activity.name}
            </span>
            {activity.status === 'PUBLISHED' ? (
              <Check
                className="h-4 w-4 shrink-0 text-emerald-500"
                aria-label="Publicada"
              />
            ) : activity.status === 'REJECTED' ? (
              <X
                className="h-4 w-4 shrink-0 text-red-500"
                aria-label="Rejeitada"
              />
            ) : (
              <Clock className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
            )}
          </span>
          <span className="mt-0.5 block truncate text-xs text-neutral-600 dark:text-neutral-400">
            {subjectLabel(activity.phoneme, activity.type)}
            {activity.pageCount !== undefined &&
              ` · ${activity.pageCount} ${activity.pageCount === 1 ? 'pág.' : 'págs.'}`}
          </span>
          <span className="block truncate text-xs text-neutral-500 dark:text-neutral-500">
            {dateFmt(activity.createdAt)}
            {activity.author && ` · ${activity.author}`}
          </span>
        </span>
      </button>
    );
  };

  const actionButtons = (activity: PendingActivity, className?: string) => (
    <div
      className={cn(
        'grid grid-cols-2 gap-2 sm:flex sm:items-center',
        className
      )}
    >
      <Button
        size="sm"
        variant="outline"
        className="h-11 border-red-200 bg-white text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900 dark:bg-neutral-900 dark:text-red-400 dark:hover:bg-red-950/40 dark:hover:text-red-300 sm:h-9"
        disabled={busy === activity.id}
        onClick={() => setConfirmReject(activity)}
      >
        <X className="mr-1 h-4 w-4" aria-hidden />
        Rejeitar
      </Button>
      <Button
        size="sm"
        className="h-11 bg-emerald-600 text-white hover:bg-emerald-700 sm:h-9"
        disabled={busy === activity.id}
        loading={busy === activity.id}
        onClick={() => review(activity, 'approve', 'PUBLISHED')}
      >
        {busy !== activity.id && <Check className="mr-1 h-4 w-4" aria-hidden />}
        Aprovar
      </Button>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* List (hidden on small screens while a detail is open) */}
      <div
        className={cn('space-y-1 lg:col-span-1', selected && 'hidden lg:block')}
      >
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
          Pendentes ({pending.length})
        </p>
        {pending.length === 0 && (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            Tudo revisado.
          </p>
        )}
        {pending.map(listItem)}

        {decided.length > 0 && (
          <>
            <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
              Revisadas agora ({decided.length})
            </p>
            {decided.map(listItem)}
          </>
        )}
      </div>

      {/* Detail */}
      <div className={cn('lg:col-span-2', !selected && 'hidden lg:block')}>
        {selected && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2 mb-3 h-10 lg:hidden"
            onClick={() => select(null)}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden />
            Voltar
          </Button>
        )}
        {actionError && (
          <p
            role="alert"
            className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            {actionError}
          </p>
        )}
        {notice && !actionError && (
          <p
            role="status"
            className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            {notice}
          </p>
        )}
        {selected ? (
          <>
            <div className="rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
              {/* Stays in view while scrolling the pages (desktop). No
                  overflow-hidden on the card: it would break sticky. */}
              <div className="rounded-t-2xl border-b border-neutral-200 bg-white/95 px-4 py-4 backdrop-blur dark:border-neutral-800 dark:bg-neutral-900/95 sm:px-6 lg:sticky lg:top-0 lg:z-10">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <h3 className="break-words font-display text-lg font-semibold text-neutral-900 dark:text-white sm:text-xl">
                      {selected.name}
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        {subjectLabel(selected.phoneme, selected.type)}
                      </Badge>
                      <Badge
                        className={`text-xs ${
                          selected.status === 'PUBLISHED'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
                            : selected.status === 'REJECTED'
                              ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900'
                        }`}
                        variant="outline"
                      >
                        {selected.status === 'PUBLISHED' && 'Publicada'}
                        {selected.status === 'PENDING_REVIEW' && 'Pendente'}
                        {selected.status === 'REJECTED' && 'Rejeitada'}
                      </Badge>
                    </div>
                    <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600 dark:text-neutral-400">
                      <div className="flex items-center gap-1">
                        <dt className="sr-only">Enviada em</dt>
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                        <dd>{dateFmt(selected.createdAt)}</dd>
                      </div>
                      {selected.author && (
                        <div className="flex items-center gap-1">
                          <dt className="sr-only">Autor</dt>
                          <UserRound className="h-3.5 w-3.5" aria-hidden />
                          <dd>{selected.author}</dd>
                        </div>
                      )}
                      {selected.pageCount !== undefined && (
                        <div className="flex items-center gap-1">
                          <dt className="sr-only">Páginas</dt>
                          <FileText className="h-3.5 w-3.5" aria-hidden />
                          <dd>
                            {selected.pageCount}{' '}
                            {selected.pageCount === 1 ? 'página' : 'páginas'}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                  {selected.status === 'PENDING_REVIEW' &&
                    actionButtons(selected, 'hidden shrink-0 lg:flex')}
                </div>
              </div>

              <div className="space-y-6 p-4 sm:p-6">
                <ActivityPagesViewer
                  activityId={selected.id}
                  activityName={selected.name}
                />
                {selected.description?.trim() && (
                  <section>
                    <h4 className="mb-2 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      Descrição
                    </h4>
                    <ExerciseContent description={selected.description} />
                  </section>
                )}
              </div>
            </div>

            {/* Phones and tablets: decision buttons pinned above the tab
                bar while the activity is on screen. */}
            {selected.status === 'PENDING_REVIEW' && (
              <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 mt-3 border-t border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-neutral-800 dark:bg-neutral-900/95 md:bottom-0 md:pr-52 lg:hidden">
                {actionButtons(selected)}
              </div>
            )}
          </>
        ) : (
          <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 text-center dark:border-neutral-700">
            <Inbox className="mb-2 h-6 w-6 text-neutral-400" aria-hidden />
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {pending.length > 0
                ? 'Escolha uma atividade na lista para revisar.'
                : 'Tudo revisado. Nada pendente.'}
            </p>
          </div>
        )}
      </div>

      <AlertDialog
        open={!!confirmReject}
        onOpenChange={(open) => !open && setConfirmReject(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rejeitar esta atividade?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmReject
                ? `“${confirmReject.name}” sai da fila de revisão e não é publicada.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                const target = confirmReject;
                setConfirmReject(null);
                if (target) review(target, 'discard', 'REJECTED');
              }}
            >
              Rejeitar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ExerciseContent({ description }: { description: string }) {
  let data: Record<string, string | string[]>;
  try {
    data = JSON.parse(description);
  } catch {
    return (
      <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
        {description}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {data.objetivo && typeof data.objetivo === 'string' && (
        <div>
          <h4 className="text-xs font-medium text-neutral-600 dark:text-neutral-400 uppercase tracking-wide mb-1">
            Objetivo
          </h4>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">
            {data.objetivo}
          </p>
        </div>
      )}
      {Array.isArray(data.instrucoes) && (
        <div>
          <h4 className="text-xs font-medium text-neutral-600 dark:text-neutral-400 uppercase tracking-wide mb-1">
            Instruções
          </h4>
          <ol className="list-decimal list-inside space-y-1 text-sm text-neutral-700 dark:text-neutral-300">
            {data.instrucoes.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
      )}
      {Array.isArray(data.materiais) && (
        <div>
          <h4 className="text-xs font-medium text-neutral-600 dark:text-neutral-400 uppercase tracking-wide mb-1">
            Materiais
          </h4>
          <ul className="list-disc list-inside text-sm text-neutral-700 dark:text-neutral-300">
            {data.materiais.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {data.tempo && typeof data.tempo === 'string' && (
        <div>
          <h4 className="text-xs font-medium text-neutral-600 dark:text-neutral-400 uppercase tracking-wide mb-1">
            Tempo
          </h4>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">
            {data.tempo}
          </p>
        </div>
      )}
      {data.observacoes && typeof data.observacoes === 'string' && (
        <div>
          <h4 className="text-xs font-medium text-neutral-600 dark:text-neutral-400 uppercase tracking-wide mb-1">
            Observações
          </h4>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">
            {data.observacoes}
          </p>
        </div>
      )}
    </div>
  );
}
