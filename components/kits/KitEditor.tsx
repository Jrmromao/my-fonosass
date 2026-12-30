'use client';

import { Row, RowGroup } from '@/components/panel/Rows';
import {
  type Device,
  DeviceToggle,
  PreviewDialog,
  PreviewFrame,
} from '@/components/public-profile/PreviewFrame';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useConfirm } from '@/components/ui/use-confirm';
import { useCSRF } from '@/hooks/useCSRF';
import { KIT_LIMITS } from '@/lib/kits/limits';
import { notify } from '@/lib/ui/notify';
import { ChevronLeft, MoreHorizontal, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityPicker } from './ActivityPicker';
import {
  type EditableKit,
  type Field,
  fieldProblem,
  FIELDS,
  focusRing,
  INPUT,
  KIT_LIST_PATH,
  KITS_PATH,
  lengthNote,
  PRIMARY,
  SECONDARY,
  toBody,
} from './kitShared';
import { SortableActivities } from './SortableActivities';

const SAVE_DELAY_MS = 600;

const snapshot = (kit: EditableKit) => JSON.stringify(toBody(kit, false));

/**
 * One kit, beside the page colleagues will see. Every change is saved on its
 * own (docs/specs/kits-compartilhaveis).
 */
export function KitEditor({ initial }: { initial: EditableKit }) {
  const router = useRouter();
  const { csrfToken } = useCSRF();
  const [kit, setKit] = useState(initial);
  const [saved, setSaved] = useState(() => snapshot(initial));
  const [published, setPublished] = useState(initial.published);
  // null until the first change of a new kit is saved.
  const [id, setId] = useState(initial.id);
  const idRef = useRef(initial.id);
  const [slug, setSlug] = useState(initial.slug);
  const [version, setVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  /** The content the server refused: not retried until it changes. */
  const [failed, setFailed] = useState<string | null>(null);
  const [editing, setEditing] = useState<Field | null>(null);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [device, setDevice] = useState<Device>('mobile');
  const [preview, setPreview] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<Device>('mobile');
  const [confirm, confirmDialog] = useConfirm();
  const current = snapshot(kit);
  const dirty = current !== saved;

  const request = useCallback(
    async (method: 'POST' | 'PUT' | 'DELETE', body?: unknown) => {
      const path = idRef.current ? `/${idRef.current}` : '';
      const res = await fetch(`/api/admin/kits${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken ?? '',
        },
        body: body ? JSON.stringify(body) : undefined,
      }).catch(() => null);
      const json = await res?.json().catch(() => null);
      if (!json?.success) {
        notify.error(
          json?.fields
            ? Object.values<string[]>(json.fields)[0][0]
            : (json?.error ?? 'Não foi possível salvar o kit.'),
          undefined,
          { report: !json?.fields }
        );
        return null;
      }
      return (json.data ?? {}) as { id?: string; slug?: string };
    },
    [csrfToken]
  );

  const write = useCallback(
    async (next: EditableKit, live: boolean) => {
      setSaving(true);
      const content = snapshot(next);
      const method = idRef.current ? 'PUT' : 'POST';
      const result = await request(method, toBody(next, live));
      setSaving(false);
      if (!result) {
        setFailed(content);
        return false;
      }
      if (!idRef.current && result.id) {
        idRef.current = result.id;
        setId(result.id);
        // Same screen, now with an address of its own: no remount.
        window.history.replaceState(null, '', `${KITS_PATH}/${result.id}`);
      }
      setSlug(result.slug);
      setFailed(null);
      setSaved(content);
      setPublished(live);
      setVersion((v) => v + 1);
      return true;
    },
    [request]
  );

  // One save at a time, so a new kit is only created once. Each sends the whole
  // kit, so the latest wins.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = useCallback(
    (next: EditableKit, live: boolean) => {
      const run = queue.current.then(() => write(next, live));
      queue.current = run;
      return run;
    },
    [write]
  );

  useEffect(() => {
    if (!dirty || saving || current === failed) return;
    const timer = setTimeout(() => void save(kit, published), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [current, dirty, failed, kit, published, save, saving]);

  // Closing the tab in the middle of a save would lose it.
  useEffect(() => {
    if (!dirty && !saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving]);

  const back = async () => {
    // Leaving inside the delay: save what is pending first.
    if (dirty && current !== failed && !(await save(kit, published))) return;
    router.push(KIT_LIST_PATH);
  };

  const publish = async () => {
    if (await save(kit, true)) notify.success('Kit publicado.');
  };

  const takeDown = async () => {
    const ok = await confirm({
      title: 'Tirar o kit do ar?',
      description:
        'O link compartilhado deixa de funcionar até publicar de novo.',
      confirmText: 'Tirar do ar',
      destructive: true,
    });
    if (ok && (await save(kit, false))) notify.success('Kit fora do ar.');
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Excluir este kit?',
      description:
        'O link deixa de funcionar e as contagens são apagadas. Não dá para desfazer.',
      confirmText: 'Excluir',
      destructive: true,
    });
    if (ok && (await request('DELETE'))) {
      notify.success('Kit excluído.');
      router.push(KIT_LIST_PATH);
    }
  };

  const copy = async () => {
    const url = `${window.location.origin}/kit/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      notify.success('Link copiado.', url);
    } catch {
      window.prompt('Copie o link do kit:', url);
    }
  };

  const edit = (field: Field) => {
    setDraft(kit[field] ?? '');
    setProblem(null);
    setEditing(field);
  };
  const applyEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    // A draft may stay unfinished; a live kit must keep the minimums.
    const wrong = published ? fieldProblem(editing, draft) : null;
    if (wrong) return setProblem(wrong);
    setKit({ ...kit, [editing]: draft });
    setEditing(null);
  };

  const enlarge = (size: Device) => {
    setPreviewDevice(size);
    setPreview(true);
  };
  const hasFree = kit.activities.some((a) => a.free);
  const src = id ? `/previa/kit/${id}` : null;
  const missing = [
    fieldProblem('title', kit.title) && 'o título',
    fieldProblem('tip', kit.tip) && '"Como eu uso"',
    kit.activities.length < KIT_LIMITS.items.min && '2 atividades',
  ].filter(Boolean);
  const status = saving
    ? 'Salvando…'
    : failed === current
      ? 'Não salvo'
      : dirty
        ? 'Salvando…'
        : id
          ? 'Salvo'
          : '';

  return (
    <div className="min-h-screen bg-neutral-50 pb-10 dark:bg-background">
      <header className="flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900 sm:px-8">
        <button
          type="button"
          onClick={back}
          aria-label="Voltar para a lista de kits"
          className={`rounded-md p-2 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 ${focusRing}`}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <h1 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100">
          {kit.title || (id ? 'Kit sem título' : 'Novo kit')}
        </h1>
        <span
          className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${published ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200'}`}
        >
          {published ? 'No ar' : 'Rascunho'}
        </span>
        <span
          role="status"
          aria-label="Situação do salvamento"
          className="text-xs text-neutral-500 dark:text-neutral-400"
        >
          {status}
        </span>
        <div className="ml-auto flex gap-2">
          {src && (
            <button
              type="button"
              onClick={() => enlarge('mobile')}
              className={`${SECONDARY} xl:hidden`}
            >
              Ver como fica
            </button>
          )}
          {published ? (
            <button type="button" className={PRIMARY} onClick={copy}>
              Copiar link
            </button>
          ) : (
            <button
              type="button"
              className={PRIMARY}
              disabled={saving || missing.length > 0}
              aria-describedby={missing.length ? 'kit-missing' : undefined}
              onClick={publish}
            >
              Publicar
            </button>
          )}
          {id && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Mais opções do kit"
                className={`${SECONDARY} w-10 !px-0`}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {published && (
                  <DropdownMenuItem onSelect={() => void takeDown()}>
                    Tirar do ar
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className="text-red-700 dark:text-red-300"
                  onSelect={() => void remove()}
                >
                  Excluir kit
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <div className="mx-auto grid max-w-2xl gap-10 px-4 py-6 sm:px-8 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {!published && missing.length > 0 && (
            <p
              id="kit-missing"
              className="rounded-2xl border border-neutral-200 bg-white px-5 py-3 text-sm text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            >
              Para publicar falta: {missing.join(', ')}.
            </p>
          )}
          <div>
            <RowGroup
              title={`Atividades · ${kit.activities.length} de ${KIT_LIMITS.items.max}`}
            >
              <SortableActivities
                items={kit.activities}
                min={published ? KIT_LIMITS.items.min : 0}
                onChange={(activities) => setKit((k) => ({ ...k, activities }))}
              />
              {kit.activities.length < KIT_LIMITS.items.max && (
                <button
                  type="button"
                  onClick={() => setPicking(true)}
                  className={`flex w-full items-center gap-2 px-4 py-3 text-sm font-semibold text-coral-800 hover:bg-neutral-50 dark:text-coral-300 dark:hover:bg-neutral-800 ${focusRing}`}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  Adicionar atividade
                </button>
              )}
            </RowGroup>
            {!hasFree && kit.activities.length > 0 && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                Nenhuma destas é grátis este mês. O botão do kit dirá só
                &ldquo;Criar conta grátis&rdquo;.
              </p>
            )}
          </div>

          <RowGroup title="Sobre o kit">
            {(Object.keys(FIELDS) as Field[]).map((field) => (
              <Row
                key={field}
                label={FIELDS[field].label}
                value={
                  kit[field] && (
                    <span className="line-clamp-3">{kit[field]}</span>
                  )
                }
                onClick={() => edit(field)}
              />
            ))}
          </RowGroup>
        </div>

        <aside className="hidden xl:block">
          <div className="sticky top-4 space-y-3">
            {src ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <DeviceToggle device={device} onChange={setDevice} />
                  <button
                    type="button"
                    onClick={() => enlarge(device)}
                    className={`rounded-sm text-sm font-semibold text-neutral-900 underline-offset-4 hover:underline dark:text-neutral-100 ${focusRing}`}
                  >
                    Ampliar
                  </button>
                </div>
                <PreviewFrame
                  src={src}
                  name="do kit"
                  device={device}
                  version={String(version)}
                />
              </>
            ) : (
              <p className="rounded-[2.5rem] border-2 border-dashed border-neutral-300 px-6 py-40 text-center text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">
                A prévia aparece aqui assim que você escolher uma atividade ou
                escrever o título.
              </p>
            )}
          </div>
        </aside>
      </div>

      {src && (
        <PreviewDialog
          src={src}
          name="do kit"
          title="Como as colegas veem"
          open={preview}
          onOpenChange={setPreview}
          initial={previewDevice}
          version={String(version)}
        />
      )}
      <ActivityPicker
        open={picking}
        onOpenChange={setPicking}
        chosen={kit.activities.map((a) => a.id)}
        onAdd={(added) =>
          setKit((k) => ({ ...k, activities: [...k.activities, ...added] }))
        }
      />
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent className="max-w-lg bg-white dark:bg-neutral-900">
          <DialogHeader>
            <DialogTitle>{editing && FIELDS[editing].label}</DialogTitle>
            <DialogDescription>
              {editing && FIELDS[editing].hint}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={applyEdit} noValidate className="space-y-4">
            {editing === 'tip' ? (
              <textarea
                aria-label={FIELDS.tip.label}
                aria-describedby="kit-field-note"
                rows={6}
                maxLength={KIT_LIMITS.tip.max}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className={`${INPUT} py-2`}
              />
            ) : (
              <input
                aria-label={editing ? FIELDS[editing].label : ''}
                aria-describedby="kit-field-note"
                maxLength={
                  editing === 'title'
                    ? KIT_LIMITS.title.max
                    : KIT_LIMITS.ageRange
                }
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className={`${INPUT} h-10`}
              />
            )}
            {editing && (
              <p
                id="kit-field-note"
                className="!mt-1 text-xs text-neutral-500 dark:text-neutral-400"
              >
                {lengthNote(editing, draft)}
              </p>
            )}
            {problem && (
              <p
                role="alert"
                className="text-sm text-coral-800 dark:text-coral-300"
              >
                {problem}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={SECONDARY}
                onClick={() => setEditing(null)}
              >
                Cancelar
              </button>
              <button type="submit" className={PRIMARY}>
                Salvar
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
