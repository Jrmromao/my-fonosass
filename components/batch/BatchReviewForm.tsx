'use client';

import { useCSRF } from '@/hooks/useCSRF';
import { ACTIVITY_CATEGORIES, findCategory } from '@/lib/activityCategories';
import {
  categoryOfType,
  missingMetadata,
  PLACEHOLDER_DESCRIPTION,
  TITLE_PREFIX,
} from '@/lib/activities/batch';
import { PHONEMES } from '@/lib/phonemes';
import { notify } from '@/lib/ui/notify';
import { useEffect, useRef, useState } from 'react';

export interface BatchMetadata {
  name: string;
  description: string;
  type: string;
  phoneme: string;
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700';
const FIELD = `w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 ${focusRing}`;
const LABEL =
  'mb-1.5 block text-sm font-bold text-neutral-900 dark:text-neutral-100';
const QUIET = `rounded-md py-2 text-sm font-semibold text-neutral-600 hover:underline disabled:opacity-50 dark:text-neutral-400 ${focusRing}`;

const list = (items: string[]) =>
  items.length > 1
    ? `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`
    : items[0];

/**
 * The metadata of one batch activity. What was typed is kept when she moves to
 * another one: the form saves itself as it goes away.
 */
export function BatchReviewForm({
  activity,
  onSaved,
  onPublished,
  onSkip,
  onReject,
}: {
  activity: BatchMetadata & {
    id: string;
    author?: string | null;
    createdAt: string;
  };
  onSaved: (id: string, saved: BatchMetadata) => void;
  onPublished: (id: string, saved: BatchMetadata) => void;
  onSkip: () => void;
  onReject: () => void;
}) {
  const { csrfToken, fetchCSRFToken } = useCSRF();
  /** A quick click can come before the token has arrived. */
  const token = async () => csrfToken ?? (await fetchCSRFToken()) ?? '';
  const [name, setName] = useState(
    activity.name.startsWith(TITLE_PREFIX) ? '' : activity.name
  );
  const [description, setDescription] = useState(
    activity.description === PLACEHOLDER_DESCRIPTION ? '' : activity.description
  );
  const [category, setCategory] = useState(
    categoryOfType(activity.type)?.id ?? ''
  );
  const [phoneme, setPhoneme] = useState(activity.phoneme);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const title = useRef<HTMLInputElement>(null);

  const chosen = findCategory(category);
  const missing = missingMetadata({
    name,
    description,
    type: chosen?.type ?? 'OTHER',
    phoneme,
  });

  // Only what she changed and is long enough to be accepted. Untouched text is
  // never written back.
  const changed = (value: string, stored: string, min: number) =>
    value.trim().length >= min && value.trim() !== stored.trim()
      ? value.trim()
      : undefined;
  const body = {
    name: changed(name, activity.name, 3),
    description: changed(description, activity.description, 10),
    category: chosen && chosen.type !== activity.type ? chosen.id : undefined,
    phoneme:
      chosen?.requiresPhoneme && phoneme !== activity.phoneme
        ? phoneme
        : undefined,
  };
  const content = JSON.stringify(body);
  const saved = useRef(content);

  const patch = async (json: string) => {
    // Nothing to write: what is stored is what she sees.
    if (json === '{}') {
      const { name, description, type, phoneme } = activity;
      return { name, description, type, phoneme };
    }
    const res = await fetch(`/api/admin/activities/${activity.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': await token(),
      },
      body: json,
      keepalive: true,
    }).catch(() => null);
    const answer = await res?.json().catch(() => null);
    if (!answer?.success) {
      setError(answer?.error ?? 'Não foi possível salvar.');
      return null;
    }
    saved.current = json;
    const data: BatchMetadata = {
      name: answer.data.name,
      description: answer.data.description,
      type: answer.data.type,
      phoneme: answer.data.phoneme,
    };
    onSaved(activity.id, data);
    return data;
  };

  // The latest values, for the save on the way out.
  const leave = useRef<() => void>(() => {});
  leave.current = () => {
    if (content === saved.current) return;
    // Shown at once: she may come back before the server answers.
    onSaved(activity.id, {
      name: body.name ?? activity.name,
      description: body.description ?? activity.description,
      type: chosen?.type ?? activity.type,
      phoneme: body.phoneme ?? activity.phoneme,
    });
    void patch(content).then((ok) => {
      if (!ok) notify.error('Não foi possível salvar o que você digitou.');
    });
  };
  useEffect(() => () => leave.current(), []);

  // Ready to type (not on phones: the keyboard would cover the sheet).
  useEffect(() => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      title.current?.focus({ preventScroll: true });
    }
  }, []);

  const publish = async () => {
    setBusy(true);
    setError(undefined);
    const data = await patch(content);
    if (data) {
      const res = await fetch(`/api/admin/activities/${activity.id}/approve`, {
        method: 'POST',
      }).catch(() => null);
      if (res?.ok) return onPublished(activity.id, data);
      const answer = await res?.json().catch(() => null);
      setError(answer?.error ?? 'Não foi possível publicar.');
    }
    setBusy(false);
  };

  return (
    <form
      noValidate
      aria-label="Dados da atividade"
      onSubmit={(e) => {
        // Enter only saves: publishing is always a deliberate click.
        e.preventDefault();
        void patch(content);
      }}
      className="flex min-h-full flex-col gap-4"
    >
      <p className="-mb-1 text-xs text-neutral-500 dark:text-neutral-400">
        {activity.author ? `Enviada por ${activity.author} em ` : 'Enviada em '}
        {new Date(activity.createdAt).toLocaleDateString('pt-BR')}
      </p>
      <div>
        <label htmlFor="batch-name" className={LABEL}>
          Título
        </label>
        <input
          id="batch-name"
          ref={title}
          value={name}
          maxLength={100}
          placeholder="Ex.: Sapo e as moscas"
          onChange={(e) => setName(e.target.value)}
          className={`${FIELD} h-11`}
        />
      </div>
      <div>
        <label htmlFor="batch-description" className={LABEL}>
          O que trabalha
        </label>
        <textarea
          id="batch-description"
          rows={3}
          value={description}
          maxLength={2000}
          placeholder="Uma ou duas frases"
          onChange={(e) => setDescription(e.target.value)}
          className={`${FIELD} py-2.5`}
        />
      </div>
      <fieldset>
        <legend className={LABEL}>Categoria</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {ACTIVITY_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
              className={`min-h-9 rounded-lg border px-1 text-[13px] font-semibold ${focusRing} ${category === c.id ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900' : 'border-neutral-200 text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800'}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>
      {chosen?.requiresPhoneme && (
        <div>
          <label htmlFor="batch-phoneme" className={LABEL}>
            Fonema
          </label>
          <select
            id="batch-phoneme"
            value={phoneme}
            onChange={(e) => setPhoneme(e.target.value)}
            className={`${FIELD} h-11`}
          >
            <option value="">Escolha o fonema</option>
            {PHONEMES.map((p) => (
              <option key={p} value={p}>
                /{p}/
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-auto pt-2">
        {error && (
          <p
            role="alert"
            className="mb-2 text-sm text-coral-800 dark:text-coral-300"
          >
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={busy || missing.length > 0}
          onClick={publish}
          className={`min-h-12 w-full rounded-lg bg-emerald-700 px-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:bg-neutral-200 disabled:text-neutral-600 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-400 ${focusRing}`}
        >
          {missing.length > 0
            ? `Falta: ${list(missing)}`
            : 'Publicar e ir para a próxima'}
        </button>
        <div className="mt-1 flex justify-between">
          <button type="button" onClick={onSkip} className={QUIET}>
            Pular
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onReject}
            className={QUIET}
          >
            Rejeitar
          </button>
        </div>
      </div>
    </form>
  );
}
