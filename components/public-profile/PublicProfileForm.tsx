'use client';

import { BusyLabel } from '@/components/ui/busy-label';
import { EditorSkeleton } from '@/components/panel/EditorSkeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  dialogFullScreenOnMobile,
} from '@/components/ui/dialog';
import { useConfirm } from '@/components/ui/use-confirm';
import { useCSRF } from '@/hooks/useCSRF';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import {
  AGE_GROUPS,
  MODALITIES,
  SPECIALTIES,
} from '@/lib/public-profile/options';
import { formatWhatsapp } from '@/lib/public-profile/whatsapp';
import { notify } from '@/lib/ui/notify';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ClickStats } from './ClickStats';
import {
  type Device,
  DeviceToggle,
  PreviewDialog,
  PreviewFrame,
} from './PreviewFrame';
import { ProfileAvatar } from './ProfileAvatar';
import { NextStep, ProfileHeader } from './ProfileHeader';
import { Row, RowGroup } from '@/components/panel/Rows';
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
import { ShortLinkCard } from './ShortLinkCard';

/**
 * Subscriber editor of the public profile (docs/specs/perfil-publico, R1, R2,
 * R10; layout in docs/specs/perfil-clinica-ux). Talks only to
 * /api/painel/perfil-publico/*.
 */

const SECTIONS = {
  foto: 'Sua foto',
  identidade: 'Identidade',
  local: 'Onde você atende',
  formas: 'Formas de atendimento',
  especialidades: 'Especialidades',
  idades: 'Quem você atende',
  sobre: 'Sobre você',
  whatsapp: 'WhatsApp',
  redes: 'Instagram e site',
  folha: 'Folha para a família',
} as const;

type Section = keyof typeof SECTIONS;

/** Where each field is edited. */
const SECTION_OF: Record<string, Section> = {
  displayName: 'identidade',
  username: 'identidade',
  crfa: 'identidade',
  uf: 'local',
  cityIbgeCode: 'local',
  neighborhood: 'local',
  modalities: 'formas',
  specialties: 'especialidades',
  ageGroups: 'idades',
  bio: 'sobre',
  whatsapp: 'whatsapp',
  instagram: 'redes',
  website: 'redes',
  includeFamilyPage: 'folha',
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

export function PublicProfileForm({
  children,
}: {
  /** Shown under the header (clinic invitations). */
  children?: React.ReactNode;
}) {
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
  const [section, setSection] = useState<Section | null>(null);
  const [device, setDevice] = useState<Device>('mobile');
  const [preview, setPreview] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<Device>('mobile');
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

  /** Saves the form. undefined: saved; null or field errors: refused. */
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
      return body.fields ?? null;
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const refused = await persist();
    if (refused === null) return; // failed without field errors
    if (!refused) return setSection(null);
    // Show the section of the first refused field and focus it (ids match the
    // field names; cityIbgeCode is #city).
    const first = Object.keys(refused).find((k) => refused[k]?.length);
    if (!first) return;
    setSection((current) => SECTION_OF[first] ?? current);
    requestAnimationFrame(() => {
      const el = document.getElementById(
        first === 'cityIbgeCode' ? 'city' : first
      );
      el?.focus();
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

  const plainTitle = (
    <h1 className="px-4 pt-6 font-display text-2xl font-bold text-neutral-900 dark:text-neutral-100 sm:px-8">
      Perfil público
    </h1>
  );

  if (loading) return <EditorSkeleton label="Carregando o perfil…" />;

  if (forbidden) {
    return (
      <>
        {plainTitle}
        {children}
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
      </>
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
      <>
        {plainTitle}
        {children}
        <ProfileSetup {...shared} busy={busy === 'save'} onCreate={persist} />
      </>
    );
  }

  const version = JSON.stringify(view);
  const place = cities.find((c) => String(c.code) === form.cityIbgeCode);
  const where = [
    view.neighborhood,
    place ? `${place.name}/${view.uf}` : view.uf,
  ]
    .filter(Boolean)
    .join(', ');
  const labels = (
    values: string[],
    options: readonly { value: string; label: string }[]
  ) => options.filter((o) => values.includes(o.value)).map((o) => o.label);
  const edit = (next: Section) => {
    setForm(toForm(view));
    setFields({});
    setSection(next);
  };
  const showPreview = (device: Device) => {
    setPreviewDevice(device);
    setPreview(true);
  };

  return (
    <div className="min-h-screen bg-neutral-50 pb-10 dark:bg-background">
      <ProfileHeader
        view={view}
        busy={busy}
        onPublish={publish}
        onUnpublish={unpublish}
        onPreview={() => showPreview('mobile')}
      />
      {children}

      <div className="mx-auto grid max-w-2xl gap-10 px-4 py-6 sm:px-8 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <NextStep
            view={view}
            onPhoto={() => edit('foto')}
            onBio={() => edit('sobre')}
          />

          <RowGroup title="Identidade">
            <Row
              label="Foto"
              empty="Adicionar foto"
              value={
                view.photoUrl && (
                  <ProfileAvatar
                    name={view.displayName}
                    photoUrl={view.photoUrl}
                    size="md"
                  />
                )
              }
              onClick={() => edit('foto')}
            />
            <Row
              label="Nome"
              value={view.displayName}
              onClick={() => edit('identidade')}
            />
            <Row
              label="Usuário"
              value={view.username && `@${view.username}`}
              onClick={() => edit('identidade')}
            />
            <Row
              label="CRFa"
              value={view.crfa}
              onClick={() => edit('identidade')}
            />
          </RowGroup>

          <RowGroup title="Atendimento">
            <Row label="Onde" value={where} onClick={() => edit('local')} />
            <Row
              label="Formas"
              tags={labels(view.modalities, MODALITIES)}
              onClick={() => edit('formas')}
            />
            <Row
              label="Especialidades"
              tags={labels(view.specialties, SPECIALTIES)}
              onClick={() => edit('especialidades')}
            />
            <Row
              label="Atende"
              tags={labels(view.ageGroups, AGE_GROUPS)}
              onClick={() => edit('idades')}
            />
          </RowGroup>

          <RowGroup title="Apresentação e contato">
            <Row
              label="Sobre você"
              value={
                view.bio && <span className="line-clamp-3">{view.bio}</span>
              }
              onClick={() => edit('sobre')}
            />
            <Row
              label="WhatsApp"
              value={view.whatsapp && formatWhatsapp(view.whatsapp)}
              onClick={() => edit('whatsapp')}
            />
            <Row
              label="Instagram e site"
              value={[view.instagram && `@${view.instagram}`, view.website]
                .filter(Boolean)
                .join(' · ')}
              onClick={() => edit('redes')}
            />
          </RowGroup>

          <RowGroup title="Divulgar">
            <Row
              label="Folha para a família"
              value={view.includeFamilyPage ? 'Ativada' : 'Desativada'}
              onClick={() => edit('folha')}
            />
          </RowGroup>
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
        </div>

        <aside className="hidden xl:block">
          <div className="sticky top-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <DeviceToggle device={device} onChange={setDevice} />
              <button
                type="button"
                onClick={() => showPreview(device)}
                className={`rounded-sm text-sm font-semibold text-neutral-900 underline-offset-4 hover:underline dark:text-neutral-100 ${focusRing}`}
              >
                Ampliar
              </button>
            </div>
            <PreviewFrame
              src="/previa/perfil?moldura=1"
              name="do perfil"
              device={device}
              version={version}
            />
          </div>
        </aside>
      </div>

      <PreviewDialog
        src="/previa/perfil?moldura=1"
        name="do perfil"
        open={preview}
        onOpenChange={setPreview}
        initial={previewDevice}
        version={version}
      />

      <Dialog
        open={section !== null}
        onOpenChange={(open) => {
          if (!open) setSection(null);
        }}
      >
        <DialogContent
          className={`flex max-h-[90vh] max-w-lg flex-col gap-5 overflow-y-auto bg-white dark:bg-neutral-900 ${dialogFullScreenOnMobile}`}
          // A stray tap outside must not throw away what was typed.
          onInteractOutside={(e) => {
            if (dirty) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>{section && SECTIONS[section]}</DialogTitle>
            <DialogDescription className="sr-only">
              Edite e salve esta parte do perfil.
            </DialogDescription>
          </DialogHeader>
          {section === 'foto' ? (
            <div>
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
          ) : (
            // The dialog title already names a checkbox group.
            <form
              onSubmit={save}
              noValidate
              className="space-y-5 [&_legend]:sr-only"
            >
              {section === 'identidade' && <IdentityFields {...shared} />}
              {section === 'local' && <LocationFields {...shared} />}
              {section === 'formas' && <ModalitiesField {...shared} />}
              {section === 'especialidades' && <SpecialtiesField {...shared} />}
              {section === 'idades' && <AgeGroupsField {...shared} />}
              {section === 'sobre' && <BioField {...shared} />}
              {section === 'whatsapp' && <WhatsAppField {...shared} />}
              {section === 'redes' && <SocialFields {...shared} />}
              {section === 'folha' && <FamilyPageField {...shared} />}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className={SECONDARY}
                  onClick={() => setSection(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={PRIMARY}
                  disabled={!dirty || busy !== null}
                  aria-busy={busy === 'save'}
                >
                  <BusyLabel busy={busy === 'save'} busyText="Salvando…">
                    Salvar
                  </BusyLabel>
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
