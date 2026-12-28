'use client';

import { Row, RowGroup } from '@/components/panel/Rows';
import {
  type Device,
  DeviceToggle,
  PreviewDialog,
  PreviewFrame,
} from '@/components/public-profile/PreviewFrame';
import { BusyLabel } from '@/components/ui/busy-label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useConfirm } from '@/components/ui/use-confirm';
import { useCSRF } from '@/hooks/useCSRF';
import { KIT_LIMITS } from '@/lib/kits/limits';
import type { KitActivityRef } from '@/lib/kits/service';
import { notify } from '@/lib/ui/notify';
import { ChevronLeft, Plus } from 'lucide-react';
import { useState } from 'react';
import { ActivityPicker } from './ActivityPicker';
import { SortableActivities } from './SortableActivities';

export interface EditableKit {
  id: string | null;
  title: string;
  tip: string;
  ageRange: string | null;
  published: boolean;
  activities: KitActivityRef[];
}

export const NEW_KIT: EditableKit = {
  id: null,
  title: '',
  tip: '',
  ageRange: null,
  published: false,
  activities: [],
};

const FIELDS = {
  title: { label: 'Título', hint: 'Ex.: Primeiras sessões de /s/' },
  tip: {
    label: 'Como eu uso',
    hint: 'Objetivo, para quem serve e como conduzir na sessão.',
  },
  ageRange: { label: 'Idade', hint: 'Ex.: 4 a 6 anos (opcional)' },
} as const;

type Field = keyof typeof FIELDS;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const PRIMARY = `inline-flex h-10 items-center justify-center rounded-md bg-coral-700 px-4 text-sm font-semibold text-white hover:bg-coral-800 disabled:opacity-60 ${focusRing}`;
const SECONDARY = `inline-flex h-10 items-center justify-center rounded-md border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 ${focusRing}`;

const snapshot = (kit: EditableKit) =>
  JSON.stringify([
    kit.title,
    kit.tip,
    kit.ageRange ?? '',
    kit.activities.map((a) => a.id),
  ]);

/** Build a kit beside the page colleagues will see. */
export function KitEditor({
  initial,
  onClose,
}: {
  initial: EditableKit;
  onClose: () => void;
}) {
  const { csrfToken } = useCSRF();
  const [kit, setKit] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<'save' | 'publish' | 'take-down' | null>(
    null
  );
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>(
    {}
  );
  const [editing, setEditing] = useState<Field | null>(null);
  const [draft, setDraft] = useState('');
  const [picking, setPicking] = useState(false);
  const [device, setDevice] = useState<Device>('mobile');
  const [preview, setPreview] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<Device>('mobile');
  const [confirm, confirmDialog] = useConfirm();
  const dirty = snapshot(kit) !== snapshot(saved);

  const save = async (published: boolean, action: typeof busy) => {
    setBusy(action);
    setErrors({});
    const res = await fetch(
      kit.id ? `/api/admin/kits/${kit.id}` : '/api/admin/kits',
      {
        method: kit.id ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken ?? '',
        },
        body: JSON.stringify({
          title: kit.title,
          tip: kit.tip,
          ageRange: kit.ageRange ?? '',
          activityIds: kit.activities.map((a) => a.id),
          published,
        }),
      }
    ).catch(() => null);
    const json = await res?.json().catch(() => null);
    setBusy(null);
    if (!json?.success) {
      setErrors(json?.fields ?? {});
      notify.error(json?.error ?? 'Não foi possível salvar o kit.', undefined, {
        report: !json?.fields,
      });
      return;
    }
    const next = { ...kit, id: json.data.id as string, published };
    setKit(next);
    setSaved(next);
    setVersion((v) => v + 1);
    notify.success(
      action === 'publish'
        ? 'Kit publicado.'
        : action === 'take-down'
          ? 'Kit fora do ar.'
          : 'Kit salvo.'
    );
  };

  const takeDown = async () => {
    const ok = await confirm({
      title: 'Tirar o kit do ar?',
      description:
        'O link compartilhado deixa de funcionar até publicar de novo.',
      confirmText: 'Tirar do ar',
      destructive: true,
    });
    if (ok) await save(false, 'take-down');
  };

  const close = async () => {
    if (
      dirty &&
      !(await confirm({
        title: 'Sair sem salvar?',
        description: 'O que você mudou neste kit será perdido.',
        confirmText: 'Sair sem salvar',
        destructive: true,
      }))
    ) {
      return;
    }
    onClose();
  };

  const edit = (field: Field) => {
    setDraft(kit[field] ?? '');
    setEditing(field);
  };
  const applyEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setKit({ ...kit, [editing]: draft });
    setEditing(null);
  };

  const hasFree = kit.activities.some((a) => a.free);
  const src = saved.id ? `/previa/kit/${saved.id}` : null;
  const error = (key: string) =>
    errors[key]?.[0] && (
      <p
        role="alert"
        className="mt-2 px-1 text-sm text-coral-800 dark:text-coral-300"
      >
        {errors[key]![0]}
      </p>
    );

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={close}
          aria-label="Voltar para a lista de kits"
          className={`rounded-md p-2 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 ${focusRing}`}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100">
          {kit.title || 'Novo kit'}
        </h2>
        <span
          className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${saved.published ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200'}`}
        >
          {saved.published ? 'No ar' : 'Rascunho'}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          {src && (
            <button
              type="button"
              onClick={() => {
                setPreviewDevice('mobile');
                setPreview(true);
              }}
              className={`${SECONDARY} xl:hidden`}
            >
              Ver como fica
            </button>
          )}
          {saved.published && (
            <button
              type="button"
              className={SECONDARY}
              disabled={busy !== null}
              onClick={takeDown}
            >
              Tirar do ar
            </button>
          )}
          <button
            type="button"
            className={saved.published ? PRIMARY : SECONDARY}
            disabled={busy !== null || !dirty}
            onClick={() => save(saved.published, 'save')}
          >
            <BusyLabel busy={busy === 'save'} busyText="Salvando…">
              Salvar
            </BusyLabel>
          </button>
          {!saved.published && (
            <button
              type="button"
              className={PRIMARY}
              disabled={busy !== null}
              onClick={() => save(true, 'publish')}
            >
              <BusyLabel busy={busy === 'publish'} busyText="Publicando…">
                Publicar
              </BusyLabel>
            </button>
          )}
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <div>
            <RowGroup
              title={`Atividades · ${kit.activities.length} de ${KIT_LIMITS.items.max}`}
            >
              <SortableActivities
                items={kit.activities}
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
            {error('activityIds')}
            {kit.activities.length > 0 && !hasFree && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                Nenhuma destas é grátis este mês. O botão do kit dirá só
                &ldquo;Criar conta grátis&rdquo;.
              </p>
            )}
          </div>

          <div>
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
            {error('title')}
            {error('tip')}
            {error('ageRange')}
          </div>
        </div>

        <aside className="hidden xl:block">
          <div className="sticky top-4 space-y-3">
            {src ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <DeviceToggle device={device} onChange={setDevice} />
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewDevice(device);
                      setPreview(true);
                    }}
                    className={`rounded-sm text-sm font-semibold text-neutral-900 underline-offset-4 hover:underline dark:text-neutral-100 ${focusRing}`}
                  >
                    Ampliar
                  </button>
                </div>
                {dirty && (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Salve para atualizar
                  </p>
                )}
                <PreviewFrame
                  src={src}
                  name="do kit"
                  device={device}
                  version={String(version)}
                />
              </>
            ) : (
              <p className="rounded-2xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">
                Salve o kit para ver como ele fica.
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
          <form onSubmit={applyEdit} className="space-y-4">
            {editing === 'tip' ? (
              <textarea
                aria-label={FIELDS.tip.label}
                rows={6}
                maxLength={KIT_LIMITS.tip.max}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            ) : (
              <input
                aria-label={editing ? FIELDS[editing].label : ''}
                maxLength={
                  editing === 'title'
                    ? KIT_LIMITS.title.max
                    : KIT_LIMITS.ageRange
                }
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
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
                Concluir
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
