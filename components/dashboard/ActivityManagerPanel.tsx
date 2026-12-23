'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  dialogFullScreenOnMobile,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LoadingBlock } from '@/components/ui/spinner';
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import { ActivityEditDialog } from '@/components/dashboard/ActivityEditDialog';
import { ActivityPagesViewer } from '@/components/dashboard/ActivityPagesViewer';
import { useCSRF } from '@/hooks/useCSRF';
import { useDebounce } from '@/hooks/use-debounce';
import { phonemeLabel, subjectLabel } from '@/lib/activityLabels';
import { PHONEMES } from '@/lib/phonemes';
import { cn } from '@/lib/utils';
import { useCallback, useEffect, useRef, useState } from 'react';
import { logger } from '@/lib/logger';

const STATUS: Record<string, { label: string; className: string }> = {
  PUBLISHED: {
    label: 'Publicada',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  },
  PENDING_REVIEW: {
    label: 'Pendente',
    className:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  },
  REJECTED: {
    label: 'Rejeitada',
    className:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900',
  },
  DRAFT: {
    label: 'Rascunho',
    className:
      'bg-neutral-50 text-neutral-600 border-neutral-200 dark:bg-neutral-800/50 dark:text-neutral-400 dark:border-neutral-800',
  },
  ARCHIVED: {
    label: 'Arquivada',
    className:
      'bg-neutral-100 text-neutral-600 border-neutral-300 dark:bg-neutral-800 dark:text-neutral-400 dark:border-neutral-700',
  },
};

const dateFmt = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

interface Activity {
  id: string;
  name: string;
  description: string;
  phoneme: string;
  type: string;
  status: string;
  isPublic: boolean;
  canDelete?: boolean;
  createdAt: string;
  files?: { id: string; s3Key: string; fileType: string; name: string }[];
}

export function ActivityManagerPanel() {
  const [activities, setActivities] = useState<Activity[]>([]);
  // Full-panel spinner only on the first load; later loads (typing,
  // filters, pages) dim the table so the search box keeps its focus.
  const [loading, setLoading] = useState(true);
  const loadedOnce = useRef(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('all');
  const [phonemeFilter, setPhonemeFilter] = useState('all');
  const [previewActivity, setPreviewActivity] = useState<Activity | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { csrfToken } = useCSRF();
  const [editing, setEditing] = useState<Activity | null>(null);
  const [confirm, setConfirm] = useState<{
    kind: 'archive' | 'delete';
    activity: Activity;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const loadActivities = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '20');
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (phonemeFilter !== 'all') params.set('phoneme', phonemeFilter);
      if (debouncedSearch) params.set('search', debouncedSearch);
      const res = await fetch(`/api/admin/activities/all?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setActivities(data.activities);
        setPagination(data.pagination || { total: 0, totalPages: 1 });
      }
    } catch (err) {
      logger.error('activity-manager', 'Failed to load activities', err);
    } finally {
      setLoading(false);
      loadedOnce.current = true;
    }
  }, [page, statusFilter, phonemeFilter, debouncedSearch]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  // A new filter starts again at page 1.
  useEffect(() => {
    setPage(1);
  }, [statusFilter, phonemeFilter, debouncedSearch]);

  // Only update the row after the server confirms; it refuses e.g. to
  // publish an activity that has not been through review.
  const runAction = async (
    id: string,
    url: string,
    init: RequestInit,
    next: Pick<Activity, 'status' | 'isPublic'>
  ) => {
    setToggling(id);
    setActionError(null);
    try {
      const res = await fetch(url, { method: 'POST', ...init });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setActionError(json.error || 'Não foi possível concluir a ação.');
        return;
      }
      setActivities((prev) =>
        prev.map((a) => (a.id === id ? { ...a, ...next } : a))
      );
    } catch {
      setActionError('Não foi possível concluir a ação. Tente novamente.');
    } finally {
      setToggling(null);
    }
  };

  const approve = (id: string) =>
    runAction(
      id,
      `/api/admin/activities/${id}/approve`,
      {},
      { status: 'PUBLISHED', isPublic: true }
    );

  const setVisibility = (id: string, isPublic: boolean) =>
    runAction(
      id,
      `/api/admin/activities/${id}/toggle-visibility`,
      {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublic }),
      },
      { status: isPublic ? 'PUBLISHED' : 'DRAFT', isPublic }
    );

  // Archive, restore and delete change files in S3, so they only update the
  // list after the server answers (and can take a few seconds).
  const changeActivity = async (
    activity: Activity,
    kind: 'archive' | 'restore' | 'delete'
  ) => {
    setToggling(activity.id);
    setActionError(null);
    setNotice(null);
    try {
      const base = `/api/admin/activities/${activity.id}`;
      const res = await fetch(kind === 'delete' ? base : `${base}/${kind}`, {
        method: kind === 'delete' ? 'DELETE' : 'POST',
        headers: { 'X-CSRF-Token': csrfToken ?? '' },
      });
      const json: { success?: boolean; error?: string } = await res
        .json()
        .catch(() => ({}));
      if (!res.ok || !json.success) {
        setActionError(json.error || 'Não foi possível concluir a ação.');
        return;
      }
      setNotice(
        kind === 'archive'
          ? 'Atividade arquivada.'
          : kind === 'restore'
            ? 'Atividade restaurada. A prévia é gerada de novo na primeira visualização.'
            : 'Atividade excluída.'
      );
      await loadActivities();
    } catch {
      setActionError('Não foi possível concluir a ação. Tente novamente.');
    } finally {
      setToggling(null);
      setConfirm(null);
    }
  };

  if (loading && !loadedOnce.current) {
    return <LoadingBlock label="Carregando atividades..." />;
  }

  const filtersActive =
    !!debouncedSearch || statusFilter !== 'all' || phonemeFilter !== 'all';

  return (
    <div className="space-y-4">
      {actionError && (
        <p
          role="alert"
          className="rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2 text-sm text-red-800 dark:text-red-200"
        >
          {actionError}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-sm text-emerald-800 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}
      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            placeholder="Buscar por nome ou fonema..."
            aria-label="Buscar atividades"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 pl-9 sm:h-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger
              className="h-11 w-full sm:h-9 sm:w-40"
              aria-label="Filtrar por status"
            >
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              {Object.entries(STATUS).map(([value, s]) => (
                <SelectItem key={value} value={value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={phonemeFilter} onValueChange={setPhonemeFilter}>
            <SelectTrigger
              className="h-11 w-full sm:h-9 sm:w-36"
              aria-label="Filtrar por fonema"
            >
              <SelectValue placeholder="Fonema" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os fonemas</SelectItem>
              {PHONEMES.map((p) => (
                <SelectItem key={p} value={p}>
                  {phonemeLabel(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {pagination.total} {pagination.total === 1 ? 'atividade' : 'atividades'}
        {filtersActive && ' com estes filtros'}
      </p>

      {/* Table. Phones: scrolls sideways; row actions sit in one menu. */}
      <div
        className={cn(
          'overflow-x-auto rounded-2xl border border-neutral-200 bg-white transition-opacity dark:border-neutral-800 dark:bg-neutral-900',
          loading && 'opacity-60'
        )}
        aria-busy={loading}
      >
        <table className="w-full min-w-[600px] text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-600 dark:border-neutral-800 dark:bg-neutral-800/50 dark:text-neutral-400">
            <tr>
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                Atividade
              </th>
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                Status
              </th>
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                Criada em
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {activities.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-12 text-center text-sm text-muted-foreground"
                >
                  {filtersActive
                    ? 'Nenhuma atividade com estes filtros.'
                    : 'Nenhuma atividade ainda.'}
                </td>
              </tr>
            )}
            {activities.map((activity) => {
              const status = STATUS[activity.status] ?? STATUS.DRAFT;
              const busy = toggling === activity.id;
              return (
                <tr
                  key={activity.id}
                  className="transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
                >
                  <td className="max-w-[320px] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setPreviewActivity(activity)}
                      className="block max-w-full truncate text-left font-medium text-neutral-900 hover:underline dark:text-neutral-100"
                    >
                      {activity.name}
                    </button>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {subjectLabel(activity.phoneme, activity.type)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant="outline"
                      className={cn(
                        'whitespace-nowrap text-xs',
                        status.className
                      )}
                    >
                      {status.label}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                    {dateFmt(activity.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {activity.status === 'PENDING_REVIEW' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 border-emerald-200 px-3 text-xs text-emerald-800 hover:bg-emerald-50 hover:text-emerald-900 dark:border-emerald-900 dark:text-emerald-200 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-100 sm:h-8"
                          onClick={() => approve(activity.id)}
                          disabled={busy}
                        >
                          <Check className="mr-1 h-4 w-4" aria-hidden />
                          Aprovar
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-9 px-3 text-xs sm:h-8"
                          onClick={() => setEditing(activity)}
                          disabled={busy}
                        >
                          <Pencil className="mr-1 h-4 w-4" aria-hidden />
                          Editar
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-9 w-9 p-0 sm:h-8 sm:w-8"
                            aria-label={`Mais ações para ${activity.name}`}
                            disabled={busy}
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem
                            onSelect={() => setPreviewActivity(activity)}
                          >
                            <Eye className="mr-2 h-4 w-4" aria-hidden />
                            Visualizar
                          </DropdownMenuItem>
                          {activity.status === 'PENDING_REVIEW' && (
                            <DropdownMenuItem
                              onSelect={() => setEditing(activity)}
                            >
                              <Pencil className="mr-2 h-4 w-4" aria-hidden />
                              Editar
                            </DropdownMenuItem>
                          )}
                          {(activity.status === 'PUBLISHED' ||
                            activity.status === 'DRAFT') && (
                            <DropdownMenuItem
                              onSelect={() =>
                                setVisibility(activity.id, !activity.isPublic)
                              }
                            >
                              {activity.isPublic ? (
                                <EyeOff className="mr-2 h-4 w-4" aria-hidden />
                              ) : (
                                <Eye className="mr-2 h-4 w-4" aria-hidden />
                              )}
                              {activity.isPublic
                                ? 'Ocultar da biblioteca'
                                : 'Publicar na biblioteca'}
                            </DropdownMenuItem>
                          )}
                          {activity.status === 'PUBLISHED' && (
                            <DropdownMenuItem
                              disabled={!csrfToken}
                              onSelect={() =>
                                setConfirm({ kind: 'archive', activity })
                              }
                            >
                              <Archive className="mr-2 h-4 w-4" aria-hidden />
                              Arquivar
                            </DropdownMenuItem>
                          )}
                          {activity.status === 'ARCHIVED' && (
                            <DropdownMenuItem
                              disabled={!csrfToken}
                              onSelect={() =>
                                changeActivity(activity, 'restore')
                              }
                            >
                              <ArchiveRestore
                                className="mr-2 h-4 w-4"
                                aria-hidden
                              />
                              Restaurar
                            </DropdownMenuItem>
                          )}
                          {activity.canDelete && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={!csrfToken}
                                className="text-red-700 focus:bg-red-50 focus:text-red-800 dark:text-red-300 dark:focus:bg-red-950/40"
                                onSelect={() =>
                                  setConfirm({ kind: 'delete', activity })
                                }
                              >
                                <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                                Excluir
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            Página {page} de {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-10 sm:h-8"
              disabled={page <= 1 || loading}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="mr-1 h-4 w-4" aria-hidden />
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-10 sm:h-8"
              disabled={page >= pagination.totalPages || loading}
              onClick={() => setPage(page + 1)}
            >
              Próxima
              <ChevronRight className="ml-1 h-4 w-4" aria-hidden />
            </Button>
          </div>
        </div>
      )}

      <ActivityEditDialog
        activity={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setNotice('Atividade atualizada.');
          setActionError(null);
          loadActivities();
        }}
      />

      <Dialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open && !toggling) setConfirm(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirm?.kind === 'delete'
                ? 'Excluir atividade?'
                : 'Arquivar atividade?'}
            </DialogTitle>
            <DialogDescription>
              {confirm?.kind === 'delete'
                ? `“${confirm.activity.name}” e o arquivo dela serão excluídos de vez. Não dá para desfazer.`
                : confirm
                  ? `“${confirm.activity.name}”: some da biblioteca e os arquivos vão para o arquivo; o histórico é mantido.`
                  : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setConfirm(null)}
              disabled={!!toggling}
            >
              Cancelar
            </Button>
            <Button
              variant={confirm?.kind === 'delete' ? 'destructive' : 'default'}
              disabled={!!toggling}
              onClick={() =>
                confirm && changeActivity(confirm.activity, confirm.kind)
              }
            >
              {toggling
                ? 'Aguarde…'
                : confirm?.kind === 'delete'
                  ? 'Excluir'
                  : 'Arquivar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog
        open={!!previewActivity}
        onOpenChange={() => setPreviewActivity(null)}
      >
        <DialogContent
          className={cn(
            'max-h-[85vh] max-w-2xl overflow-y-auto',
            dialogFullScreenOnMobile
          )}
        >
          <DialogHeader>
            <DialogTitle>{previewActivity?.name}</DialogTitle>
          </DialogHeader>
          {previewActivity && <ActivityPreview activity={previewActivity} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Structured description some activities carry (JSON). */
interface ExerciseJson {
  objetivo?: string;
  instrucoes?: string[];
  materiais?: string[];
}

function ActivityPreview({ activity }: { activity: Activity }) {
  let parsed: ExerciseJson | null = null;
  try {
    const value: unknown = JSON.parse(activity.description);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      parsed = value as ExerciseJson;
    }
  } catch {
    /* non-JSON description */
  }

  return (
    <div className="space-y-4">
      {/* Metadata */}
      <div className="flex gap-2 flex-wrap">
        <Badge variant="outline">
          {subjectLabel(activity.phoneme, activity.type)}
        </Badge>
      </div>

      {/* Every page, not only the first */}
      <ActivityPagesViewer
        activityId={activity.id}
        activityName={activity.name}
      />

      {/* Exercise content */}
      {parsed && (
        <div className="space-y-3 text-sm">
          {parsed.objetivo && (
            <div>
              <span className="font-medium text-neutral-700 dark:text-neutral-300">
                Objetivo:
              </span>
              <p className="text-muted-foreground">{parsed.objetivo}</p>
            </div>
          )}
          {parsed.instrucoes && (
            <div>
              <span className="font-medium text-neutral-700 dark:text-neutral-300">
                Instruções:
              </span>
              <ol className="list-decimal list-inside mt-1 text-muted-foreground">
                {parsed.instrucoes.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
          )}
          {parsed.materiais && (
            <div>
              <span className="font-medium text-neutral-700 dark:text-neutral-300">
                Materiais:
              </span>
              <p className="text-muted-foreground">
                {parsed.materiais.join(', ')}
              </p>
            </div>
          )}
        </div>
      )}

      {!parsed && (
        <p className="text-sm text-muted-foreground">{activity.description}</p>
      )}
    </div>
  );
}
