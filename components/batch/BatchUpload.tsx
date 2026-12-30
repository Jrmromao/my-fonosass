'use client';

import { useCSRF } from '@/hooks/useCSRF';
import {
  addActivityPage,
  createBatchActivity,
  submitActivityForReview,
} from '@/lib/actions/activity.action';
import { ACTIVITY_CATEGORIES } from '@/lib/activityCategories';
import { fileBaseName, MAX_BATCH_FILES } from '@/lib/activities/batch';
import {
  ACCEPTED_PAGE_EXTENSIONS,
  findIdenticalPages,
  formatPageSize,
  MAX_ACTIVITY_PAGES,
  MAX_PAGE_LABEL,
  pageFileError,
} from '@/lib/activities/uploadLimits';
import { sanitizeFilename } from '@/lib/security/fileValidation';
import { ChevronLeft, FileText } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

/** One future activity: its pages, in order. */
interface Group {
  key: string;
  files: File[];
  status: 'ready' | 'sending' | 'sent' | 'failed' | 'before';
  error?: string;
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const SECONDARY = `inline-flex h-10 items-center rounded-lg border border-neutral-200 bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 ${focusRing}`;
const MUTED = 'text-neutral-500 dark:text-neutral-400';
const QUIET = `rounded-sm text-sm font-medium hover:underline ${MUTED} ${focusRing}`;

const groupError = (group: Group) =>
  group.files.map(pageFileError).find(Boolean) ?? null;

export const moveItem = <T,>(list: T[], from: number, to: number) => {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

function Thumb({ file, className }: { file: File; className: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith('image/') || !URL.createObjectURL) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-md bg-neutral-100 ring-1 ring-black/5 dark:bg-neutral-800 ${className}`}
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <FileText className={`h-5 w-5 ${MUTED}`} aria-hidden />
      )}
    </span>
  );
}

/** Many files at once, each an activity to be completed in Revisão. */
export function BatchUpload() {
  const { csrfToken, fetchCSRFToken } = useCSRF();
  /** A quick click can come before the token has arrived. */
  const token = async () => csrfToken ?? (await fetchCSRFToken()) ?? '';
  const [groups, setGroups] = useState<Group[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [category, setCategory] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [over, setOver] = useState(false);
  /** Names already uploaded by a batch, so a second try skips them. */
  const [done, setDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch('/api/admin/activities/batch-files')
      .then((res) => res.json())
      .then((json) => setDone(new Set(json.data ?? [])))
      .catch(() => null);
  }, []);
  const dragged = useRef<{ key: string; index: number } | null>(null);
  const nextKey = useRef(0);

  useEffect(() => {
    if (!sending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [sending]);

  const add = async (picked: File[]) => {
    if (sending || picked.length === 0) return;
    const before = groups.flatMap((g) => g.files);
    const all = [...before, ...picked];
    const copies = await findIdenticalPages(all);
    let files = picked.filter((_, i) => copies[before.length + i] === null);
    const repeated = picked.length - files.length;
    const room = Math.max(0, MAX_BATCH_FILES - before.length);
    const left = files.length - room;
    files = files.slice(0, room);
    setNotice(
      [
        repeated > 0 && `Arquivos repetidos ignorados: ${repeated}.`,
        left > 0 &&
          `Só ${MAX_BATCH_FILES} arquivos por vez; ficaram de fora: ${left}.`,
      ]
        .filter(Boolean)
        .join(' ') || null
    );
    setGroups((list) => [
      ...list,
      ...files.map((file) => ({
        key: String(nextKey.current++),
        files: [file],
        status: done.has(sanitizeFilename(file.name))
          ? ('before' as const)
          : ('ready' as const),
      })),
    ]);
  };

  const update = (key: string, patch: Partial<Group>) =>
    setGroups((list) =>
      list.map((g) => (g.key === key ? { ...g, ...patch } : g))
    );

  const merge = () => {
    const chosen = selected.map((key) => groups.find((g) => g.key === key)!);
    const files = chosen.flatMap((g) => g.files);
    if (files.length > MAX_ACTIVITY_PAGES) {
      return setNotice(
        `Cada atividade pode ter até ${MAX_ACTIVITY_PAGES} páginas (ficariam ${files.length}).`
      );
    }
    const first = groups.find((g) => selected.includes(g.key))!.key;
    setGroups((list) =>
      list.flatMap((g) => {
        if (g.key === first) return [{ ...g, files, status: 'ready' as const }];
        return selected.includes(g.key) ? [] : [g];
      })
    );
    setSelected([]);
    setNotice(null);
  };

  const split = (key: string) =>
    setGroups((list) =>
      list.flatMap((g) =>
        g.key === key
          ? g.files.map((file) => ({
              key: String(nextKey.current++),
              files: [file],
              status: 'ready' as const,
            }))
          : [g]
      )
    );

  const reorder = (key: string, from: number, to: number) =>
    setGroups((list) =>
      list.map((g) =>
        g.key === key ? { ...g, files: moveItem(g.files, from, to) } : g
      )
    );

  /** Nothing is left half done: a failed activity is removed again. */
  const discard = async (id: string) =>
    fetch(`/api/admin/activities/${id}`, {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': await token() },
    }).catch(() => null);

  const sendOne = async (group: Group) => {
    let id: string | undefined;
    try {
      const form = new FormData();
      form.set('fileName', group.files[0].name);
      form.set('category', category);
      const created = await createBatchActivity(form);
      id = created.activity?.id;
      if (!created.success || !id) throw new Error(created.error);
      for (const file of group.files) {
        const page = new FormData();
        page.set('activityId', id);
        page.set('file', file);
        const sent = await addActivityPage(page);
        if (!sent.success) throw new Error(sent.error);
      }
      const submitted = await submitActivityForReview(id);
      if (!submitted.success) throw new Error(submitted.error);
      return null;
    } catch (error) {
      if (id) await discard(id);
      return (error as Error).message || 'Não foi possível enviar.';
    }
  };

  const skipped = groups.filter((g) => g.status === 'before').length;
  const pending = groups.filter(
    (g) => g.status !== 'sent' && g.status !== 'before' && !groupError(g)
  );
  const send = async () => {
    setSending(true);
    setSelected([]);
    // One at a time: each page is its own request.
    for (const group of pending) {
      update(group.key, { status: 'sending', error: undefined });
      const error = await sendOne(group);
      update(group.key, {
        status: error ? 'failed' : 'sent',
        error: error ?? undefined,
      });
    }
    setSending(false);
  };

  const sent = groups.filter((g) => g.status === 'sent').length;
  const blocked = groups.filter((g) => groupError(g)).length;
  const fileCount = groups.reduce((n, g) => n + g.files.length, 0);
  const activities = (n: number) =>
    n === 1 ? '1 atividade' : `${n} atividades`;

  return (
    <div className="min-h-screen bg-neutral-50 px-4 py-8 dark:bg-background sm:px-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/painel/administracao"
          className={`mb-6 inline-flex items-center gap-1 ${QUIET}`}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Administração
        </Link>
        <h1 className="font-display text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          Enviar em lote
        </h1>
        <p className={`mt-2 text-sm ${MUTED}`}>
          Cada arquivo vira uma atividade, que segue para a Revisão.
        </p>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void add(Array.from(e.dataTransfer.files));
          }}
          className={`mt-8 block cursor-pointer rounded-2xl border border-dashed bg-white p-10 text-center focus-within:ring-2 focus-within:ring-coral-700 dark:bg-neutral-900 ${over ? 'border-neutral-900 dark:border-neutral-100' : 'border-neutral-300 dark:border-neutral-700'}`}
        >
          <span className="block font-semibold text-neutral-900 dark:text-neutral-100">
            Arraste os arquivos ou clique para escolher
          </span>
          <span className={`mt-1 block text-sm ${MUTED}`}>
            PDF, PNG ou JPG · até {MAX_PAGE_LABEL} cada · até {MAX_BATCH_FILES}{' '}
            por vez
          </span>
          <input
            type="file"
            multiple
            accept={ACCEPTED_PAGE_EXTENSIONS}
            disabled={sending}
            className="sr-only"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              void add(files);
            }}
          />
        </label>
        {notice && (
          <p
            role="alert"
            className="mt-4 text-sm text-amber-800 dark:text-amber-200"
          >
            {notice}
          </p>
        )}

        {groups.length > 0 && (
          <>
            <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-h-10 items-center gap-4">
                {selected.length > 0 && (
                  <>
                    <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {selected.length}{' '}
                      {selected.length === 1 ? 'selecionado' : 'selecionados'}
                    </span>
                    <button
                      type="button"
                      className={SECONDARY}
                      disabled={selected.length < 2}
                      onClick={merge}
                    >
                      Juntar em uma atividade
                    </button>
                    <button
                      type="button"
                      className={QUIET}
                      onClick={() => setSelected([])}
                    >
                      Limpar
                    </button>
                  </>
                )}
              </div>
              <select
                aria-label="Categoria do lote"
                value={category}
                disabled={sending}
                onChange={(e) => setCategory(e.target.value)}
                className={`${SECONDARY} pr-8 font-medium`}
              >
                <option value="">Categoria: definir na revisão</option>
                {ACTIVITY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    Categoria: {c.label}
                  </option>
                ))}
              </select>
            </div>

            <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
              {groups.map((group) => {
                const many = group.files.length > 1;
                const name = many
                  ? fileBaseName(group.files[0].name)
                  : group.files[0].name;
                const invalid = groupError(group);
                const locked = sending || group.status === 'sent';
                const checked = selected.includes(group.key);
                return (
                  <li
                    key={group.key}
                    className={`group flex items-start gap-4 px-6 ${many ? 'py-6' : 'py-4'} ${checked ? 'bg-neutral-50 dark:bg-neutral-800/50' : ''}`}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Selecionar ${name}`}
                      checked={checked}
                      disabled={locked || !!invalid}
                      onChange={() =>
                        setSelected((list) =>
                          checked
                            ? list.filter((k) => k !== group.key)
                            : [...list, group.key]
                        )
                      }
                      className={`mt-1 h-4 w-4 shrink-0 accent-neutral-900 transition-opacity disabled:invisible dark:accent-neutral-100 ${selected.length ? '' : 'sm:opacity-0 sm:focus:opacity-100 sm:group-hover:opacity-100'}`}
                    />
                    {!many && (
                      <Thumb file={group.files[0]} className="h-[52px] w-10" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        {name}
                      </p>
                      <p className={`text-xs ${MUTED}`}>
                        {many
                          ? `1 atividade, ${group.files.length} páginas. Arraste para ordenar.`
                          : formatPageSize(group.files[0].size)}
                      </p>
                      {many && (
                        <ol className="mt-4 flex flex-wrap gap-4">
                          {group.files.map((file, index) => (
                            <li
                              key={`${file.name}-${index}`}
                              draggable={!locked}
                              tabIndex={locked ? -1 : 0}
                              aria-label={`Página ${index + 1}: ${file.name}. Use as setas para mover.`}
                              onDragStart={() => {
                                dragged.current = { key: group.key, index };
                              }}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                const from = dragged.current;
                                if (from?.key === group.key) {
                                  reorder(group.key, from.index, index);
                                }
                              }}
                              onKeyDown={(e) => {
                                const step =
                                  e.key === 'ArrowLeft'
                                    ? -1
                                    : e.key === 'ArrowRight'
                                      ? 1
                                      : 0;
                                if (step) {
                                  reorder(group.key, index, index + step);
                                }
                              }}
                              className={`w-20 cursor-grab rounded-md text-center ${focusRing}`}
                            >
                              <Thumb file={file} className="h-[104px] w-20" />
                              <span
                                className={`mt-2 block truncate text-xs ${MUTED}`}
                              >
                                {index + 1}. {file.name}
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                    <div className="shrink-0 text-right text-sm">
                      {invalid ? (
                        <p className="max-w-[14rem] text-coral-800 dark:text-coral-300">
                          {invalid}
                        </p>
                      ) : group.status === 'before' ? (
                        <p className={MUTED}>
                          Já enviada antes.{' '}
                          <button
                            type="button"
                            className="font-semibold underline underline-offset-2"
                            onClick={() =>
                              update(group.key, { status: 'ready' })
                            }
                          >
                            Enviar de novo
                          </button>
                        </p>
                      ) : group.status === 'sent' ? (
                        <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                          Enviada
                        </p>
                      ) : group.status === 'sending' ? (
                        <p className={MUTED}>Enviando…</p>
                      ) : group.status === 'failed' ? (
                        <p className="max-w-[14rem] text-coral-800 dark:text-coral-300">
                          {group.error}
                        </p>
                      ) : null}
                      {!locked && (
                        <div className="flex justify-end gap-3">
                          {many && (
                            <button
                              type="button"
                              className={QUIET}
                              onClick={() => split(group.key)}
                            >
                              Separar
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Remover ${name}`}
                            className={QUIET}
                            onClick={() => {
                              setGroups((l) =>
                                l.filter((g) => g.key !== group.key)
                              );
                              setSelected((l) =>
                                l.filter((k) => k !== group.key)
                              );
                            }}
                          >
                            Remover
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
              <p role="status" className={`text-sm ${MUTED}`}>
                {sending
                  ? `Enviadas: ${sent} de ${groups.length - blocked - skipped}. Mantenha esta aba aberta.`
                  : sent > 0 && pending.length === 0
                    ? `Pronto: ${activities(sent)} na Revisão.`
                    : `${fileCount === 1 ? '1 arquivo' : `${fileCount} arquivos`} em ${activities(groups.length)}.${blocked ? ` Com problema: ${blocked}.` : ''}${skipped ? ` Já enviadas antes: ${skipped}.` : ''}`}
              </p>
              {!sending && sent > 0 && pending.length === 0 ? (
                <Link
                  href="/painel/administracao?tab=revisao"
                  className={`inline-flex h-11 items-center rounded-lg bg-coral-700 px-6 text-sm font-semibold text-white hover:bg-coral-800 ${focusRing}`}
                >
                  Ir para a Revisão
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={send}
                  disabled={sending || pending.length === 0}
                  className={`h-11 rounded-lg bg-coral-700 px-6 text-sm font-semibold text-white hover:bg-coral-800 disabled:bg-neutral-200 disabled:text-neutral-500 dark:disabled:bg-neutral-800 ${focusRing}`}
                >
                  {sending
                    ? 'Enviando…'
                    : `Enviar ${activities(pending.length)}`}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
