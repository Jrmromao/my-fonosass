'use client';

import { useCSRF } from '@/hooks/useCSRF';
import { UFS } from '@/lib/geo/ufs';
import {
  HANDLE_LIMITS,
  handleProblem,
  normalizeHandle,
  suggestHandle,
} from '@/lib/public-profile/handle';
import {
  AGE_GROUPS,
  MODALITIES,
  PROFILE_LIMITS,
  SPECIALTIES,
} from '@/lib/public-profile/options';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ProfileAvatar } from './ProfileAvatar';
import { ShareProfileButton } from './ShareProfileButton';
import { ClickStats } from './ClickStats';
import { BusyLabel } from '@/components/ui/busy-label';
import { PanelSkeleton } from '@/components/ui/panel-skeleton';
import { useConfirm } from '@/components/ui/use-confirm';
import { notify } from '@/lib/ui/notify';
import { ShortLinkCard } from './ShortLinkCard';

/**
 * Subscriber form of the public profile (docs/specs/perfil-publico, R1, R2,
 * R10). Talks only to /api/painel/perfil-publico/*.
 */

interface OwnerView {
  username: string;
  displayName: string;
  crfa: string;
  uf: string;
  cityIbgeCode: number;
  neighborhood: string;
  specialties: string[];
  ageGroups: string[];
  modalities: string[];
  bio: string;
  whatsapp: string;
  instagram: string;
  website: string;
  includeFamilyPage: boolean;
  slug: string | null;
  published: boolean;
  moderationBlocked: boolean;
  visible: boolean;
  profileUrl: string | null;
  shortUrl: string | null;
  photoUrl: string | null;
}

type ApiBody<T> =
  | { success: true; data?: T }
  | {
      success: false;
      error: string;
      fields?: Record<string, string[] | undefined>;
    };

interface FormState {
  username: string;
  displayName: string;
  crfa: string;
  uf: string;
  cityIbgeCode: string;
  neighborhood: string;
  specialties: string[];
  ageGroups: string[];
  modalities: string[];
  bio: string;
  whatsapp: string;
  instagram: string;
  website: string;
  includeFamilyPage: boolean;
}

const EMPTY: FormState = {
  username: '',
  displayName: '',
  crfa: '',
  uf: '',
  cityIbgeCode: '',
  neighborhood: '',
  specialties: [],
  ageGroups: [],
  modalities: [],
  bio: '',
  whatsapp: '',
  instagram: '',
  website: '',
  includeFamilyPage: true,
};

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const inputClass =
  'h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 focus:border-coral-500 focus:outline-none focus:ring-2 focus:ring-coral-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100';
const PRIMARY = `inline-flex h-11 items-center justify-center rounded-md bg-coral-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-coral-800 disabled:opacity-60 ${focusRing}`;
const SECONDARY = `inline-flex h-11 items-center justify-center rounded-md border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 ${focusRing}`;

function toForm(view: OwnerView): FormState {
  return {
    username: view.username,
    displayName: view.displayName,
    crfa: view.crfa,
    uf: view.uf,
    cityIbgeCode: String(view.cityIbgeCode),
    neighborhood: view.neighborhood,
    specialties: view.specialties,
    ageGroups: view.ageGroups,
    modalities: view.modalities,
    bio: view.bio,
    whatsapp: view.whatsapp,
    instagram: view.instagram ? `@${view.instagram}` : '',
    website: view.website,
    includeFamilyPage: view.includeFamilyPage,
  };
}

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p className="mt-1 text-sm text-coral-800 dark:text-coral-300">
      {messages[0]}
    </p>
  );
}

function CheckboxGroup({
  legend,
  name,
  options,
  selected,
  onChange,
  error,
}: {
  legend: string;
  name: string;
  options: readonly { value: string; label: string }[];
  selected: string[];
  onChange: (next: string[]) => void;
  error?: string[];
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
        {legend}
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = selected.includes(option.value);
          return (
            <label
              key={option.value}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                checked
                  ? 'border-coral-500 bg-coral-50 dark:bg-coral-900/30 text-coral-800 dark:text-coral-300'
                  : 'border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'
              }`}
            >
              <input
                type="checkbox"
                name={name}
                className="h-4 w-4 accent-coral-700"
                checked={checked}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? [...selected, option.value]
                      : selected.filter((v) => v !== option.value)
                  )
                }
              />
              {option.label}
            </label>
          );
        })}
      </div>
      <FieldError messages={error} />
    </fieldset>
  );
}

export function PublicProfileForm() {
  const { csrfToken } = useCSRF();
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [view, setView] = useState<OwnerView | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [cities, setCities] = useState<{ code: number; name: string }[]>([]);
  const [fields, setFields] = useState<Record<string, string[] | undefined>>(
    {}
  );
  const [confirm, confirmDialog] = useConfirm();
  const [busy, setBusy] = useState<
    'save' | 'publish' | 'unpublish' | 'photo' | null
  >(null);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [consent, setConsent] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch('/api/painel/perfil-publico', {
        cache: 'no-store',
      });
      if (cancelled) return;
      if (res.status === 403) {
        setForbidden(true);
      } else {
        const body = (await res
          .json()
          .catch(() => null)) as ApiBody<OwnerView | null> | null;
        if (body?.success && body.data) {
          setView(body.data);
          setForm(toForm(body.data));
        }
      }
      setLoading(false);
    })().catch(() => {
      if (!cancelled) {
        notify.error('Não foi possível carregar o perfil.');
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!form.uf) {
      setCities([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/geo/municipios?uf=${form.uf}`)
      .then((res) => res.json())
      .then((body: ApiBody<{ code: number; name: string }[]>) => {
        if (!cancelled && body.success) setCities(body.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setCities([]);
      });
    return () => {
      cancelled = true;
    };
  }, [form.uf]);

  // Live username check while typing (like Instagram), debounced.
  useEffect(() => {
    const handle = normalizeHandle(form.username);
    if (!handle || (view && handle === view.username)) {
      setUsernameStatus(null);
      return;
    }
    const problem = handleProblem(handle);
    if (problem) {
      setUsernameStatus({ tone: 'error', text: problem });
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await fetch(
        `/api/painel/perfil-publico/usuario?nome=${encodeURIComponent(handle)}`,
        { cache: 'no-store' }
      ).catch(() => null);
      const body = (await res?.json().catch(() => null)) as ApiBody<{
        available: boolean;
        message?: string;
      }> | null;
      if (cancelled || !body?.success || !body.data) return;
      setUsernameStatus(
        body.data.available
          ? { tone: 'ok', text: 'Disponível.' }
          : { tone: 'error', text: body.data.message ?? 'Indisponível.' }
      );
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.username, view]);

  const send = useCallback(
    async (url: string, method: 'PUT' | 'POST', body?: unknown) => {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken ?? '',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return (await res.json().catch(() => ({
        success: false,
        error: 'Não foi possível concluir. Tente novamente.',
      }))) as ApiBody<OwnerView>;
    },
    [csrfToken]
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    setFields({});
    const body = await send('/api/painel/perfil-publico', 'PUT', {
      ...form,
      cityIbgeCode: Number(form.cityIbgeCode) || 0,
    });
    setBusy(null);
    if (body.success && body.data) {
      setView(body.data);
      setForm(toForm(body.data));
      notify.success('Perfil salvo.');
    } else if (!body.success) {
      setFields(body.fields ?? {});
      notify.error(body.error, undefined, { report: !body.fields });
      // Focus the first field with an error (ids match the field names;
      // cityIbgeCode is #city).
      const first = Object.keys(body.fields ?? {}).find(
        (k) => body.fields?.[k]?.length
      );
      if (first) {
        requestAnimationFrame(() => {
          const el = document.getElementById(
            first === 'cityIbgeCode' ? 'city' : first
          );
          el?.focus();
          el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
      }
    }
  };

  const publish = async () => {
    setBusy('publish');
    const body = await send('/api/painel/perfil-publico/publicar', 'POST', {
      consent: true,
    });
    setBusy(null);
    if (body.success && body.data) {
      setView(body.data);
      setConsent(false);
      notify.success('Perfil publicado.', 'Ele já aparece no site.');
    } else if (!body.success) {
      notify.error(body.error);
    }
  };

  const unpublish = async () => {
    const ok = await confirm({
      title: 'Despublicar o perfil?',
      description:
        'Ele sai do ar na hora, inclusive da busca por cidade. Você pode publicar de novo quando quiser.',
      confirmText: 'Despublicar',
      destructive: true,
    });
    if (!ok) return;
    setBusy('unpublish');
    const body = await send('/api/painel/perfil-publico/despublicar', 'POST');
    setBusy(null);
    if (body.success && body.data) {
      setView(body.data);
      notify.success('Perfil despublicado.', 'Ele saiu do ar.');
    } else if (!body.success) {
      notify.error(body.error);
    }
  };

  const uploadPhoto = async (file: File) => {
    setBusy('photo');
    setPhotoMessage(null);
    const body = new FormData();
    body.append('foto', file);
    const res = await fetch('/api/painel/perfil-publico/foto', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken ?? '' },
      body,
    }).catch(() => null);
    const json = (await res
      ?.json()
      .catch(() => null)) as ApiBody<OwnerView> | null;
    setBusy(null);
    if (fileInput.current) fileInput.current.value = '';
    if (json?.success && json.data) {
      setView(json.data);
      notify.success('Foto salva.');
    } else
      setPhotoMessage(
        json && !json.success ? json.error : 'Não foi possível enviar a foto.'
      );
  };

  const deletePhoto = async () => {
    const ok = await confirm({
      title: 'Remover a foto?',
      description: 'O perfil volta a mostrar a inicial do seu nome.',
      confirmText: 'Remover foto',
      destructive: true,
    });
    if (!ok) return;
    setBusy('photo');
    setPhotoMessage(null);
    const res = await fetch('/api/painel/perfil-publico/foto', {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrfToken ?? '' },
    }).catch(() => null);
    const json = (await res
      ?.json()
      .catch(() => null)) as ApiBody<OwnerView> | null;
    setBusy(null);
    if (json?.success && json.data) {
      setView(json.data);
      notify.success('Foto removida.');
    } else setPhotoMessage('Não foi possível remover a foto.');
  };

  const status = useMemo(() => {
    if (!view) return 'Ainda não criado';
    if (view.moderationBlocked) return 'Suspenso pela equipe';
    if (view.visible) return 'Publicado';
    if (view.published) return 'Publicado, mas fora do ar (assinatura inativa)';
    return 'Não publicado';
  }, [view]);

  if (loading) {
    return <PanelSkeleton label="Carregando o perfil…" />;
  }

  if (forbidden) {
    return (
      <div className="mx-4 my-6 rounded-3xl bg-white p-6 dark:bg-neutral-900">
        <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100">
          Exclusivo para assinantes
        </h2>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          Assine o Almanaque da Fala para criar seu perfil público e baixar a
          folha para a família.
        </p>
        <Link href="/painel/assinar" className={`${PRIMARY} mt-4`}>
          Ver assinatura
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form
        onSubmit={save}
        noValidate
        className="space-y-6 rounded-3xl bg-white p-6 dark:bg-neutral-900"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="displayName"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              Nome de exibição
            </label>
            <input
              id="displayName"
              className={`${inputClass} mt-1`}
              value={form.displayName}
              maxLength={PROFILE_LIMITS.displayName.max}
              onChange={(e) => set('displayName', e.target.value)}
              onBlur={() => {
                if (!form.username && form.displayName.trim()) {
                  set('username', suggestHandle(form.displayName));
                }
              }}
            />
            <FieldError messages={fields.displayName} />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="username"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              Nome de usuário
            </label>
            <div className="mt-1 flex items-center rounded-md border border-neutral-200 bg-white focus-within:border-coral-500 focus-within:ring-2 focus-within:ring-coral-500/20 dark:border-neutral-700 dark:bg-neutral-900">
              <span
                className="pl-3 text-sm text-neutral-500 dark:text-neutral-400"
                aria-hidden
              >
                @
              </span>
              <input
                id="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={HANDLE_LIMITS.max + 1}
                className="h-10 w-full rounded-md bg-transparent px-1 text-sm text-neutral-900 focus:outline-none dark:text-neutral-100"
                placeholder="ana.souza"
                value={form.username}
                onChange={(e) =>
                  set('username', normalizeHandle(e.target.value))
                }
                aria-describedby="username-hint"
              />
            </div>
            <p
              id="username-hint"
              className="mt-1 text-xs text-neutral-500 dark:text-neutral-400"
            >
              Seu link: almanaquedafala.com.br/@
              {normalizeHandle(form.username) || 'usuario'}
              {view?.published &&
              view.username &&
              normalizeHandle(form.username) !== view.username
                ? view.shortUrl
                  ? '. Ao trocar, o link antigo (inclusive o link curto) deixa de funcionar e a contagem de cliques recomeça.'
                  : '. Ao trocar, o link antigo deixa de funcionar.'
                : ''}
            </p>
            {usernameStatus && !fields.username && (
              <p
                className={`mt-1 text-sm ${usernameStatus.tone === 'ok' ? 'text-neutral-700 dark:text-neutral-200' : 'text-coral-800 dark:text-coral-300'}`}
              >
                {usernameStatus.text}
              </p>
            )}
            <FieldError messages={fields.username} />
          </div>
          <div>
            <label
              htmlFor="crfa"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              CRFa
            </label>
            <input
              id="crfa"
              className={`${inputClass} mt-1`}
              placeholder="3-11387"
              value={form.crfa}
              onChange={(e) => set('crfa', e.target.value)}
            />
            <FieldError messages={fields.crfa} />
          </div>
          <div>
            <label
              htmlFor="whatsapp"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              WhatsApp para contato
            </label>
            <input
              id="whatsapp"
              inputMode="tel"
              className={`${inputClass} mt-1`}
              placeholder="(48) 99999-9999"
              value={form.whatsapp}
              onChange={(e) => set('whatsapp', e.target.value)}
            />
            <FieldError messages={fields.whatsapp} />
          </div>
          <div>
            <label
              htmlFor="instagram"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              Instagram (opcional)
            </label>
            <input
              id="instagram"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className={`${inputClass} mt-1`}
              placeholder="@seu.perfil"
              value={form.instagram}
              onChange={(e) => set('instagram', e.target.value)}
            />
            <FieldError messages={fields.instagram} />
          </div>
          <div>
            <label
              htmlFor="website"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              Site (opcional)
            </label>
            <input
              id="website"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              className={`${inputClass} mt-1`}
              placeholder="www.seusite.com.br"
              value={form.website}
              onChange={(e) => set('website', e.target.value)}
            />
            <FieldError messages={fields.website} />
          </div>
          <div>
            <label
              htmlFor="uf"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              Estado
            </label>
            <select
              id="uf"
              className={`${inputClass} mt-1`}
              value={form.uf}
              onChange={(e) =>
                setForm((f) => ({ ...f, uf: e.target.value, cityIbgeCode: '' }))
              }
            >
              <option value="">Escolha</option>
              {UFS.map((uf) => (
                <option key={uf.code} value={uf.code}>
                  {uf.name}
                </option>
              ))}
            </select>
            <FieldError messages={fields.uf} />
          </div>
          <div>
            <label
              htmlFor="city"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              Cidade
            </label>
            <select
              id="city"
              className={`${inputClass} mt-1`}
              value={form.cityIbgeCode}
              disabled={!form.uf}
              onChange={(e) => set('cityIbgeCode', e.target.value)}
            >
              <option value="">
                {form.uf ? 'Escolha' : 'Escolha o estado primeiro'}
              </option>
              {cities.map((city) => (
                <option key={city.code} value={city.code}>
                  {city.name}
                </option>
              ))}
            </select>
            <FieldError messages={fields.cityIbgeCode} />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="neighborhood"
              className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
            >
              Bairro (opcional)
            </label>
            <input
              id="neighborhood"
              className={`${inputClass} mt-1`}
              maxLength={PROFILE_LIMITS.neighborhood}
              value={form.neighborhood}
              onChange={(e) => set('neighborhood', e.target.value)}
            />
            <FieldError messages={fields.neighborhood} />
          </div>
        </div>

        <CheckboxGroup
          legend="Especialidades"
          name="specialties"
          options={SPECIALTIES}
          selected={form.specialties}
          onChange={(v) => set('specialties', v)}
          error={fields.specialties}
        />
        <CheckboxGroup
          legend="Faixas etárias atendidas"
          name="ageGroups"
          options={AGE_GROUPS}
          selected={form.ageGroups}
          onChange={(v) => set('ageGroups', v)}
          error={fields.ageGroups}
        />
        <CheckboxGroup
          legend="Formas de atendimento"
          name="modalities"
          options={MODALITIES}
          selected={form.modalities}
          onChange={(v) => set('modalities', v)}
          error={fields.modalities}
        />

        <div>
          <label
            htmlFor="bio"
            className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
          >
            Apresentação (opcional)
          </label>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            Conte como você trabalha. Siga o Código de Ética da Fonoaudiologia:
            sem promessas de resultado, sem depoimentos de pacientes e sem
            preços.
          </p>
          <textarea
            id="bio"
            rows={5}
            maxLength={PROFILE_LIMITS.bio}
            className={`${inputClass} mt-2 h-auto py-2`}
            value={form.bio}
            onChange={(e) => set('bio', e.target.value)}
          />
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {form.bio.length}/{PROFILE_LIMITS.bio}
          </p>
          <FieldError messages={fields.bio} />
        </div>

        <label className="flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-200">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-coral-700"
            checked={form.includeFamilyPage}
            onChange={(e) => set('includeFamilyPage', e.target.checked)}
          />
          Oferecer a folha &ldquo;Para a família&rdquo;, com meus dados e um QR
          code para o perfil, para entregar junto com as atividades.
        </label>

        <button
          type="submit"
          className={PRIMARY}
          disabled={busy !== null}
          aria-busy={busy === 'save'}
        >
          <BusyLabel busy={busy === 'save'} busyText="Salvando…">
            Salvar perfil
          </BusyLabel>
        </button>
      </form>

      <aside className="space-y-4">
        <div className="rounded-3xl bg-white p-6 dark:bg-neutral-900">
          <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-neutral-100">
            Foto
          </h2>
          {view ? (
            <div className="mt-4 flex items-center gap-4">
              <ProfileAvatar
                name={view.displayName}
                photoUrl={view.photoUrl}
                size="md"
              />
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  id="photo-input"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadPhoto(file);
                  }}
                />
                <label
                  htmlFor="photo-input"
                  className={`${SECONDARY} h-9 cursor-pointer px-4 ${busy === 'photo' ? 'pointer-events-none opacity-60' : ''}`}
                >
                  <BusyLabel busy={busy === 'photo'} busyText="Enviando…">
                    {view.photoUrl ? 'Trocar foto' : 'Enviar foto'}
                  </BusyLabel>
                </label>
                {view.photoUrl && (
                  <button
                    type="button"
                    className={`text-left text-sm text-neutral-600 dark:text-neutral-300 underline ${focusRing}`}
                    disabled={busy !== null}
                    onClick={deletePhoto}
                  >
                    Remover foto
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
              Salve o perfil para enviar uma foto.
            </p>
          )}
          <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
            Uma foto de rosto, de frente, passa mais confiança. JPG, PNG ou
            WebP, até 5 MB.
          </p>
          {photoMessage && (
            <p className="mt-2 text-sm text-coral-800 dark:text-coral-300">
              {photoMessage}
            </p>
          )}
        </div>

        <div className="rounded-3xl bg-white p-6 dark:bg-neutral-900">
          <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-neutral-100">
            Publicação
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            Situação:{' '}
            <span className="font-semibold text-neutral-900 dark:text-neutral-100">
              {status}
            </span>
          </p>

          {view?.visible && view.profileUrl && (
            <p className="mt-3 break-all text-sm">
              <a
                href={view.profileUrl}
                target="_blank"
                rel="noreferrer"
                className={`text-coral-800 dark:text-coral-300 underline ${focusRing}`}
              >
                {view.profileUrl.replace(/^https:\/\/www\./, '')}
              </a>
            </p>
          )}

          {view && !view.published && !view.moderationBlocked && (
            <div className="mt-4 space-y-3">
              <label className="flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-200">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-coral-700"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                Concordo que nome, CRFa, cidade, especialidades, apresentação e
                WhatsApp fiquem públicos no Almanaque da Fala. Posso despublicar
                quando quiser.
              </label>
              <button
                type="button"
                className={`${SECONDARY} w-full`}
                disabled={!consent || busy !== null}
                onClick={publish}
              >
                <BusyLabel busy={busy === 'publish'} busyText="Publicando…">
                  Publicar perfil
                </BusyLabel>
              </button>
            </div>
          )}

          {view?.published && (
            <button
              type="button"
              className={`${SECONDARY} mt-4 w-full`}
              disabled={busy !== null}
              onClick={unpublish}
            >
              <BusyLabel busy={busy === 'unpublish'} busyText="Despublicando…">
                Despublicar
              </BusyLabel>
            </button>
          )}

          {!view && (
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">
              Salve o perfil para poder publicar.
            </p>
          )}
        </div>

        {view?.visible && view.shortUrl && view.slug && (
          <>
            <ShortLinkCard
              url={view.shortUrl}
              handle={view.slug}
              className="rounded-3xl bg-white p-6 dark:bg-neutral-900"
            />
            <ClickStats
              endpoint="/api/painel/perfil-publico/cliques"
              className="rounded-3xl bg-white p-6 dark:bg-neutral-900"
            />
          </>
        )}

        {view && (
          <div className="rounded-3xl bg-white p-6 dark:bg-neutral-900">
            <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-neutral-100">
              Cartão de visita
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              Uma folha A4 com 10 cartões de 9 x 5 cm, com marcas de corte. Na
              frente vão seus dados; no verso, um QR code para o seu perfil.
              Imprima frente e verso (virar pela borda longa).
            </p>
            {view.visible ? (
              <a
                href="/api/painel/perfil-publico/cartao"
                className={`${SECONDARY} mt-4 w-full`}
              >
                Baixar cartões (PDF)
              </a>
            ) : (
              <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">
                Publique o perfil para gerar o cartão.
              </p>
            )}
          </div>
        )}

        {view?.includeFamilyPage && (
          <div className="rounded-3xl bg-white p-6 dark:bg-neutral-900">
            <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-neutral-100">
              Para a família
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              Uma folha com seus dados para entregar aos pais junto com as
              atividades. O QR code aparece quando o perfil está publicado.
            </p>
            <a
              href="/api/painel/perfil-publico/folha-familia"
              className={`${SECONDARY} mt-4 w-full`}
            >
              Baixar folha (PDF)
            </a>
          </div>
        )}
      </aside>
      {confirmDialog}
    </div>
  );
}
