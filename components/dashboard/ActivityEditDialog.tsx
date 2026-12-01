'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  dialogFullScreenOnMobile,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useCSRF } from '@/hooks/useCSRF';
import {
  ACCEPTED_PAGE_EXTENSIONS,
  MAX_ACTIVITY_PAGES,
  MAX_PAGE_LABEL,
  formatPageSize,
  findIdenticalPages,
  newPagesError,
  sortPagesByName,
} from '@/lib/activities/uploadLimits';
import { cn } from '@/lib/utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// Same limits as PATCH /api/admin/activities/[id].
const NAME_MIN = 3;
const NAME_MAX = 100;
const DESCRIPTION_MIN = 10;
const DESCRIPTION_MAX = 2000;

export interface EditableActivity {
  id: string;
  name: string;
  description: string;
  status: string;
}

interface Page {
  id: string;
  name: string;
  fileType: string;
  thumbnailUrl: string | null;
}

interface Props {
  activity: EditableActivity | null;
  onClose: () => void;
  /** Called after the server saved, so the list can refresh. */
  onSaved: () => void;
}

type AfterEdit = 'publish' | 'review';

async function readJson<T>(res: Response): Promise<{
  success?: boolean;
  data?: T;
  error?: string;
}> {
  return res.json().catch(() => ({}));
}

export function ActivityEditDialog({ activity, onClose, onSaved }: Props) {
  const queryClient = useQueryClient();
  const { csrfToken } = useCSRF();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  // Page edits are staged here and applied on Salvar.
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<File[]>([]);
  // addedCopies[i] = index (in added) of an identical earlier file, or null.
  const [addedCopies, setAddedCopies] = useState<(number | null)[]>([]);
  useEffect(() => {
    let current = true;
    setAddedCopies(added.map(() => null));
    findIdenticalPages(added)
      .then((found) => {
        if (current) setAddedCopies(found);
      })
      .catch(() => {
        // Unreadable file: the upload reports it.
      });
    return () => {
      current = false;
    };
  }, [added]);
  const [afterEdit, setAfterEdit] = useState<AfterEdit>('publish');
  const [progress, setProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(activity?.name ?? '');
    setDescription(activity?.description ?? '');
    setRemovedIds(new Set());
    setAdded([]);
    setAfterEdit('publish');
    setProgress(null);
  }, [activity]);

  const pagesQuery = useQuery({
    queryKey: ['activity-pages', activity?.id],
    enabled: !!activity,
    // Thumbnail URLs expire after 5 minutes.
    staleTime: 60_000,
    queryFn: async () => {
      const res = await fetch(`/api/admin/activities/${activity!.id}/pages`);
      const json = await readJson<{ status: string; pages: Page[] }>(res);
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Não foi possível carregar as páginas.');
      }
      return json.data;
    },
  });
  const pages = pagesQuery.data?.pages ?? [];
  const isArchived = activity?.status === 'ARCHIVED';
  const isPublished = activity?.status === 'PUBLISHED';

  const keptCount = pages.filter((p) => !removedIds.has(p.id)).length;
  const finalCount = keptCount + added.length;
  const pagesChanged = removedIds.size > 0 || added.length > 0;
  const pagesProblem =
    newPagesError(added, keptCount) ??
    (addedCopies.some((c) => c !== null)
      ? 'Há páginas novas repetidas, marcadas como cópia. Remova-as.'
      : null);
  const publishedWithoutPages =
    isPublished && afterEdit === 'publish' && finalCount === 0;

  const toggleRemoved = (id: string) =>
    setRemovedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = ''; // picking the same file again still fires change
    // New pages go after the existing ones, in file name order.
    setAdded((current) => sortPagesByName([...current, ...picked]));
  };

  const post = (url: string, body: BodyInit, json = false) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'X-CSRF-Token': csrfToken ?? '',
        ...(json ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
    });

  const save = useMutation({
    mutationFn: async (input: {
      id: string;
      name: string;
      description: string;
      metadataChanged: boolean;
    }) => {
      if (input.metadataChanged) {
        setProgress('Salvando dados...');
        const res = await fetch(`/api/admin/activities/${input.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken ?? '',
          },
          body: JSON.stringify({
            name: input.name,
            description: input.description,
          }),
        });
        const json = await readJson(res);
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Não foi possível salvar.');
        }
      }

      if (!pagesChanged) return;

      // 1. New pages, one request each, in order. Pages being removed don't
      //    count against the limit (they are removed in step 2).
      const uploadedIds: string[] = [];
      for (const [index, file] of added.entries()) {
        setProgress(`Enviando página ${index + 1} de ${added.length}...`);
        const form = new FormData();
        form.set('file', file);
        removedIds.forEach((id) => form.append('removing', id));
        const res = await post(`/api/admin/activities/${input.id}/pages`, form);
        const json = await readJson<{ fileId: string }>(res);
        if (!res.ok || !json.success || !json.data) {
          // Undo this edit's uploads so the pages are as before.
          if (uploadedIds.length > 0) {
            await post(
              `/api/admin/activities/${input.id}/pages/apply`,
              JSON.stringify({ removeFileIds: uploadedIds }),
              true
            ).catch(() => undefined);
          }
          throw new Error(
            `"${file.name}": ${json.error || 'não foi enviada.'} As páginas não foram alteradas.`
          );
        }
        uploadedIds.push(json.data.fileId);
      }

      // 2. Removals + what happens to a published activity.
      setProgress('Finalizando...');
      const res = await post(
        `/api/admin/activities/${input.id}/pages/apply`,
        JSON.stringify({
          removeFileIds: Array.from(removedIds),
          addedCount: uploadedIds.length,
          ...(isPublished ? { sendToReview: afterEdit === 'review' } : {}),
        }),
        true
      );
      const json = await readJson(res);
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Não foi possível salvar as páginas.');
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['activities'] });
      await queryClient.invalidateQueries({ queryKey: ['activity-pages'] });
      onSaved();
      onClose();
    },
    onError: () => {
      // Server state may have changed (e.g. the name was saved).
      queryClient.invalidateQueries({ queryKey: ['activity-pages'] });
    },
    onSettled: () => setProgress(null),
  });

  const nameOk = name.trim().length >= NAME_MIN && name.length <= NAME_MAX;
  const descriptionOk =
    description.trim().length >= DESCRIPTION_MIN &&
    description.length <= DESCRIPTION_MAX;
  const metadataChanged =
    !!activity &&
    (name.trim() !== activity.name ||
      description.trim() !== activity.description);
  const dirty = metadataChanged || pagesChanged;

  let pageNumber = 0;

  return (
    <Dialog
      open={!!activity}
      onOpenChange={(open) => {
        if (!open && !save.isPending) {
          save.reset();
          onClose();
        }
      }}
    >
      <DialogContent
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] max-w-xl flex-col gap-0 p-0',
          dialogFullScreenOnMobile
        )}
      >
        <DialogHeader className="px-4 pb-2 pr-12 pt-5 text-left sm:px-6 sm:pt-6">
          <DialogTitle>Editar atividade</DialogTitle>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          <div>
            <Label htmlFor="activity-edit-name">Título</Label>
            <Input
              id="activity-edit-name"
              value={name}
              maxLength={NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 h-11 sm:h-9"
            />
            <p className="mt-1 text-right text-xs text-muted-foreground">
              {name.length}/{NAME_MAX}
            </p>
          </div>
          <div>
            <Label htmlFor="activity-edit-description">Descrição</Label>
            <Textarea
              id="activity-edit-description"
              value={description}
              maxLength={DESCRIPTION_MAX}
              rows={6}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 text-base md:text-sm"
            />
            <p className="mt-1 text-right text-xs text-muted-foreground">
              {description.length}/{DESCRIPTION_MAX}
            </p>
          </div>

          <section aria-labelledby="activity-edit-pages">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="activity-edit-pages"
                className="text-sm font-medium text-neutral-900 dark:text-neutral-100"
              >
                Páginas{' '}
                <span className="font-normal text-muted-foreground">
                  ({finalCount} de {MAX_ACTIVITY_PAGES})
                </span>
              </h3>
              {!isArchived && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      save.isPending ||
                      pagesQuery.isLoading ||
                      finalCount >= MAX_ACTIVITY_PAGES
                    }
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus className="mr-1 h-4 w-4" aria-hidden />
                    Adicionar páginas
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={ACCEPTED_PAGE_EXTENSIONS}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden
                    onChange={handleAddFiles}
                  />
                </>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isArchived
                ? 'Restaure a atividade para editar as páginas.'
                : `PDF, PNG ou JPG, até ${MAX_PAGE_LABEL} cada. Novas páginas entram no fim.`}
            </p>

            {pagesQuery.isLoading ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Carregando páginas...
              </p>
            ) : pagesQuery.isError ? (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {pagesQuery.error instanceof Error
                  ? pagesQuery.error.message
                  : 'Não foi possível carregar as páginas.'}
              </p>
            ) : (
              <ol className="mt-3 space-y-1.5">
                {pages.map((page) => {
                  const removed = removedIds.has(page.id);
                  if (!removed) pageNumber += 1;
                  return (
                    <li
                      key={page.id}
                      className={cn(
                        'flex items-center gap-3 rounded-lg border p-2',
                        removed
                          ? 'border-dashed border-neutral-300 opacity-60 dark:border-neutral-700'
                          : 'border-neutral-200 dark:border-neutral-800'
                      )}
                    >
                      <PageThumb page={page} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                          {removed ? 'Será removida' : `Página ${pageNumber}`}
                        </p>
                        <p
                          className={cn(
                            'truncate text-xs text-muted-foreground',
                            removed && 'line-through'
                          )}
                        >
                          {page.name}
                        </p>
                      </div>
                      {!isArchived && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-10 w-10 shrink-0 p-0"
                          disabled={save.isPending}
                          onClick={() => toggleRemoved(page.id)}
                          aria-label={
                            removed
                              ? `Manter ${page.name}`
                              : `Remover ${page.name}`
                          }
                          title={removed ? 'Manter' : 'Remover'}
                        >
                          {removed ? (
                            <Undo2 className="h-4 w-4" aria-hidden />
                          ) : (
                            <Trash2 className="h-4 w-4" aria-hidden />
                          )}
                        </Button>
                      )}
                    </li>
                  );
                })}
                {added.map((file, i) => {
                  pageNumber += 1;
                  const copyOf = addedCopies[i] ?? null;
                  return (
                    <li
                      key={`${file.name}-${i}`}
                      className="flex items-center gap-3 rounded-lg border border-coral-200 bg-coral-50/50 p-2 dark:border-coral-900 dark:bg-coral-900/20"
                    >
                      <span className="flex h-12 w-9 shrink-0 items-center justify-center rounded bg-white text-muted-foreground dark:bg-neutral-800">
                        <FileText className="h-4 w-4" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                          Página {pageNumber}{' '}
                          <span className="ml-1 rounded-full bg-coral-100 px-1.5 py-0.5 text-[11px] font-semibold text-coral-900 dark:bg-coral-900/40 dark:text-coral-300">
                            Nova
                          </span>
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {file.name} · {formatPageSize(file.size)}
                        </p>
                        {copyOf !== null && (
                          <p className="text-xs font-semibold text-destructive">
                            Cópia de {added[copyOf]?.name}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-10 w-10 shrink-0 p-0"
                        disabled={save.isPending}
                        onClick={() =>
                          setAdded((current) =>
                            current.filter((_, j) => j !== i)
                          )
                        }
                        aria-label={`Não adicionar ${file.name}`}
                        title="Não adicionar"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </li>
                  );
                })}
                {pages.length === 0 && added.length === 0 && (
                  <li className="rounded-lg border border-dashed border-neutral-300 p-4 text-center text-sm text-muted-foreground dark:border-neutral-700">
                    Nenhuma página.
                  </li>
                )}
              </ol>
            )}

            {pagesProblem && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {pagesProblem}
              </p>
            )}
          </section>

          {isPublished && pagesChanged && (
            <fieldset className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
              <legend className="px-1 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                Esta atividade está publicada
              </legend>
              <RadioGroup
                value={afterEdit}
                onValueChange={(v) => setAfterEdit(v as AfterEdit)}
                className="mt-1"
              >
                <label className="flex cursor-pointer items-start gap-2.5">
                  <RadioGroupItem value="publish" className="mt-0.5" />
                  <span>
                    <span className="block text-sm text-neutral-900 dark:text-neutral-100">
                      Publicar agora
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      As novas páginas aparecem na biblioteca ao salvar.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5">
                  <RadioGroupItem value="review" className="mt-0.5" />
                  <span>
                    <span className="block text-sm text-neutral-900 dark:text-neutral-100">
                      Enviar para revisão
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Sai da biblioteca até ser aprovada de novo.
                    </span>
                  </span>
                </label>
              </RadioGroup>
              {publishedWithoutPages && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  Uma atividade publicada precisa de pelo menos uma página.
                </p>
              )}
            </fieldset>
          )}

          {save.isError && (
            <p role="alert" className="text-sm text-destructive">
              {save.error instanceof Error
                ? save.error.message
                : 'Não foi possível salvar.'}
            </p>
          )}
        </div>

        <DialogFooter className="gap-2 border-t border-border px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:gap-0 sm:px-6 sm:pb-4 sm:pt-4">
          <Button
            type="button"
            variant="ghost"
            className="h-11 w-full sm:h-9 sm:w-auto"
            onClick={onClose}
            disabled={save.isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            className="h-11 w-full sm:h-9 sm:w-auto"
            disabled={
              !activity ||
              !csrfToken ||
              !dirty ||
              !nameOk ||
              !descriptionOk ||
              !!pagesProblem ||
              publishedWithoutPages
            }
            loading={save.isPending}
            onClick={() =>
              activity &&
              save.mutate({
                id: activity.id,
                name: name.trim(),
                description: description.trim(),
                metadataChanged,
              })
            }
          >
            {save.isPending ? progress || 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PageThumb({ page }: { page: Page }) {
  if (page.thumbnailUrl) {
    // Plain <img>: a short-lived signed S3 URL, not an optimizable asset.
    return (
      <img
        src={page.thumbnailUrl}
        alt=""
        className="h-12 w-9 shrink-0 rounded bg-white object-cover ring-1 ring-neutral-200 dark:ring-neutral-700"
      />
    );
  }
  return (
    <span className="flex h-12 w-9 shrink-0 items-center justify-center rounded bg-neutral-100 text-[10px] font-semibold text-muted-foreground dark:bg-neutral-800">
      PDF
    </span>
  );
}
