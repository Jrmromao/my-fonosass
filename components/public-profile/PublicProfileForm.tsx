'use client';

import { SaveBar } from '@/components/panel/SaveBar';
import { SectionPanel, SectionTabList } from '@/components/panel/SectionTabs';
import { BusyLabel } from '@/components/ui/busy-label';
import { PanelSkeleton } from '@/components/ui/panel-skeleton';
import { Tabs } from '@/components/ui/tabs';
import { useConfirm } from '@/components/ui/use-confirm';
import { useCSRF } from '@/hooks/useCSRF';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import { notify } from '@/lib/ui/notify';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ClickStats } from './ClickStats';
import { ProfileAvatar } from './ProfileAvatar';
import {
  AgeGroupsField,
  type ApiBody,
  BioField,
  FamilyPageField,
  focusRing,
  type FormState,
  IdentityFields,
  LocationFields,
  ModalitiesField,
  type OwnerView,
  PRIMARY,
  SECONDARY,
  SocialFields,
  SpecialtiesField,
  WhatsAppField,
} from './profileFields';
import { ProfileSetup } from './ProfileSetup';
import { PublicationCard } from './PublicationCard';
import { ShortLinkCard } from './ShortLinkCard';

/**
 * Subscriber editor of the public profile (docs/specs/perfil-publico, R1, R2,
 * R10; layout in docs/specs/perfil-clinica-ux). Talks only to
 * /api/painel/perfil-publico/*.
 */

const CARD = 'space-y-6 rounded-3xl bg-white p-6 dark:bg-neutral-900';

const TABS = [
  { value: 'perfil', label: 'Perfil' },
  { value: 'atendimento', label: 'Atendimento' },
  { value: 'divulgar', label: 'Divulgar' },
] as const;

/** Tab of each field that is not on the first one. */
const TAB_OF: Record<string, string> = {
  specialties: 'atendimento',
  ageGroups: 'atendimento',
  modalities: 'atendimento',
  bio: 'atendimento',
  includeFamilyPage: 'divulgar',
};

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
  const [tab, setTab] = useState('perfil');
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

  /** Saves the form; returns the field errors when the server refuses it. */
  const persist = async () => {
    setBusy('save');
    setFields({});
    const body = await send('/api/painel/perfil-publico', 'PUT', {
      ...form,
      cityIbgeCode: Number(form.cityIbgeCode) || 0,
    });
    setBusy(null);
    if (body.success && body.data) {
      notify.success(view ? 'Perfil salvo.' : 'Perfil criado.');
      setView(body.data);
      setForm(toForm(body.data));
    } else if (!body.success) {
      setFields(body.fields ?? {});
      notify.error(body.error, undefined, { report: !body.fields });
      return body.fields;
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const refused = await persist();
    // Open the tab of the first field with an error and focus it (ids match
    // the field names; cityIbgeCode is #city).
    const first = Object.keys(refused ?? {}).find((k) => refused?.[k]?.length);
    if (!first) return;
    setTab(TAB_OF[first] ?? 'perfil');
    requestAnimationFrame(() => {
      const el = document.getElementById(
        first === 'cityIbgeCode' ? 'city' : first
      );
      el?.focus();
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  const publish = async () => {
    setBusy('publish');
    const body = await send('/api/painel/perfil-publico/publicar', 'POST', {
      consent: true,
    });
    setBusy(null);
    if (body.success && body.data) {
      setView(body.data);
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

  const dirty = !!view && JSON.stringify(form) !== JSON.stringify(toForm(view));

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

  const shared = {
    form,
    set,
    setForm,
    fields,
    view,
    cities,
    usernameStatus,
  };

  if (!view) {
    return (
      <ProfileSetup {...shared} busy={busy === 'save'} onCreate={persist} />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <PublicationCard
        view={view}
        dirty={dirty}
        busy={busy}
        onPublish={publish}
        onUnpublish={unpublish}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <SectionTabList tabs={TABS} />
        <form onSubmit={save} noValidate className="mt-4 space-y-4">
          <SectionPanel value="perfil">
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
            <div className={CARD}>
              <IdentityFields {...shared} />
              <LocationFields {...shared} />
              <WhatsAppField {...shared} />
              <SocialFields {...shared} />
            </div>
          </SectionPanel>
          <SectionPanel value="atendimento">
            <div className={CARD}>
              <SpecialtiesField {...shared} />
              <AgeGroupsField {...shared} />
              <ModalitiesField {...shared} />
              <BioField {...shared} />
            </div>
          </SectionPanel>
          <SectionPanel value="divulgar">
            <div className={CARD}>
              <FamilyPageField {...shared} />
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
                  Uma folha A4 com 10 cartões de 9 x 5 cm, com marcas de corte.
                  Na frente vão seus dados; no verso, um QR code para o seu
                  perfil. Imprima frente e verso (virar pela borda longa).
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
          </SectionPanel>
          <SaveBar
            visible={dirty}
            busy={busy === 'save'}
            saveText="Salvar perfil"
            onDiscard={() => {
              setForm(toForm(view));
              setFields({});
            }}
          />
        </form>
      </Tabs>
      {confirmDialog}
    </div>
  );
}
