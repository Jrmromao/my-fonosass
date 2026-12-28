'use client';

import { AccountHistory } from '@/components/account/AccountHistory';
import { EditorSkeleton } from '@/components/panel/EditorSkeleton';
import { EmptyState } from '@/components/panel/EmptyState';
import { Row, RowGroup } from '@/components/panel/Rows';
import { SectionPanel, SectionTabList } from '@/components/panel/SectionTabs';
import { ClickStats } from '@/components/public-profile/ClickStats';
import {
  type Device,
  DeviceToggle,
  PreviewDialog,
  PreviewFrame,
} from '@/components/public-profile/PreviewFrame';
import { ShortLinkCard } from '@/components/public-profile/ShortLinkCard';
import { BusyLabel } from '@/components/ui/busy-label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  dialogFullScreenOnMobile,
} from '@/components/ui/dialog';
import { Tabs } from '@/components/ui/tabs';
import { useConfirm } from '@/components/ui/use-confirm';
import { CLINIC_AMENITIES, MAX_CLINIC_PHOTOS } from '@/lib/clinics/amenities';
import type { ClinicOwnerView } from '@/lib/clinics/ownerView';
import { CLINIC_AGE_GROUPS, CLINIC_SERVICES } from '@/lib/clinics/services';
import type { TeamView } from '@/lib/clinics/team';
import { THEMES } from '@/lib/clinics/themes';
import {
  isAccountHistoryEnabled,
  isClinicRegistrationOpen,
} from '@/lib/features';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import { formatWhatsapp } from '@/lib/public-profile/whatsapp';
import { notify } from '@/lib/ui/notify';
import { Building2, Users } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CARD, getJson, H2, PRIMARY, SECONDARY, useSend } from './clientApi';
import { ClinicSectionFields } from './ClinicFields';
import {
  EMPTY,
  fieldId,
  type FormState,
  type Section,
  sectionOf,
  SECTIONS,
  toForm,
  toPayload,
} from './clinicForm';
import { ClinicHeader } from './ClinicHeader';
import {
  CoverEditor,
  LogoEditor,
  type PhotoAction,
  PhotosEditor,
} from './ClinicMedia';
import { ClinicSetup } from './ClinicSetup';
import { ClinicTeam } from './ClinicTeam';

interface PanelData {
  clinic: ClinicOwnerView;
  team: TeamView;
  role: 'responsible' | 'admin';
}

type Editing = Section | 'logo' | 'capa' | 'fotos';

const MEDIA_TITLES = {
  logo: 'Logo',
  capa: 'Imagem de capa',
  fotos: 'Fotos do espaço',
} as const;

const TABS = [
  { value: 'pagina', label: 'Página' },
  { value: 'equipe', label: 'Equipe' },
] as const;

const labelsOf = (
  ids: readonly string[],
  options: readonly { id: string; label: string }[]
) => options.filter((o) => ids.includes(o.id)).map((o) => o.label);

/**
 * Clinic editor of the responsible and administrators (docs/specs/clinicas,
 * R1-R4c; layout in docs/specs/perfil-clinica-ux).
 */
export function ClinicPanel() {
  const send = useSend();
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [data, setData] = useState<PanelData | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [cities, setCities] = useState<{ code: number; name: string }[]>([]);
  const [fields, setFields] = useState<Record<string, string[] | undefined>>(
    {}
  );
  const [confirm, confirmDialog] = useConfirm();
  const [busy, setBusy] = useState<
    'save' | 'submit' | 'unpublish' | 'logo' | 'cover' | 'photo' | null
  >(null);
  const [tab, setTab] = useState('pagina');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [device, setDevice] = useState<Device>('mobile');
  const [preview, setPreview] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<Device>('mobile');
  const [handleStatus, setHandleStatus] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({
      ...f,
      [key]: value,
      // Another person or number: the authorisation must be declared again.
      ...(key === 'techLeadName' || key === 'techLeadCrfa'
        ? { techLeadAuthorized: false }
        : {}),
    }));

  const reload = useCallback(async (keepForm = false) => {
    const res = await fetch('/api/painel/clinica', { cache: 'no-store' }).catch(
      () => null
    );
    if (res?.status === 403) {
      setForbidden(true);
      setLoading(false);
      return;
    }
    const body = ((await res?.json().catch(() => null)) ?? {
      success: false,
      error: 'Não foi possível carregar a clínica.',
    }) as { success: boolean; data?: PanelData | null; error?: string };
    if (body.success) {
      setData(body.data ?? null);
      if (body.data && !keepForm) setForm(toForm(body.data.clinic));
    } else {
      notify.error(body.error ?? 'Não foi possível carregar a clínica.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!form.uf) {
      setCities([]);
      return;
    }
    let cancelled = false;
    void getJson<{ code: number; name: string }[]>(
      `/api/geo/municipios?uf=${form.uf}`
    ).then((body) => {
      if (!cancelled) setCities(body.success ? (body.data ?? []) : []);
    });
    return () => {
      cancelled = true;
    };
  }, [form.uf]);

  // Live @ check (same namespace as the profiles).
  useEffect(() => {
    const handle = normalizeHandle(form.handle);
    if (!handle || (data && handle === data.clinic.handle)) {
      setHandleStatus(null);
      return;
    }
    const problem = handleProblem(handle);
    if (problem) {
      setHandleStatus({ tone: 'error', text: problem });
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const body = await getJson<{ available: boolean; message?: string }>(
        `/api/painel/clinica/usuario?nome=${encodeURIComponent(handle)}`
      );
      if (cancelled || !body.success || !body.data) return;
      setHandleStatus(
        body.data.available
          ? { tone: 'ok', text: 'Disponível.' }
          : { tone: 'error', text: body.data.message ?? 'Indisponível.' }
      );
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.handle, data]);

  /** Saves the form. undefined: saved; null or field errors: refused. */
  const persist = async () => {
    setBusy('save');
    setFields({});
    const body = await send<{ clinic: ClinicOwnerView }>(
      '/api/painel/clinica',
      'PUT',
      toPayload(form)
    );
    setBusy(null);
    if (body.success) {
      notify.success(data ? 'Dados salvos.' : 'Clínica cadastrada.');
      await reload();
      return undefined;
    }
    setFields(body.fields ?? {});
    notify.error(body.error, undefined, { report: !body.fields });
    return body.fields ?? null;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const refused = await persist();
    if (refused === undefined) return setEditing(null);
    // Show the editor of the first refused field and focus it.
    const first = Object.keys(refused ?? {}).find((k) => refused?.[k]?.length);
    if (!first) return;
    setEditing((current) => sectionOf(first) ?? current);
    requestAnimationFrame(() =>
      document.getElementById(fieldId(first))?.focus()
    );
  };

  const submit = async () => {
    setBusy('submit');
    const body = await send('/api/painel/clinica/enviar', 'POST', {
      consent: true,
    });
    setBusy(null);
    if (body.success) {
      notify.success(
        data?.clinic.status === 'APPROVED'
          ? 'Clínica de volta no ar.'
          : 'Enviada para aprovação.',
        data?.clinic.status === 'APPROVED'
          ? undefined
          : 'Você recebe um e-mail quando for aprovada.'
      );
      await reload(true);
    } else {
      notify.error(body.error);
    }
  };

  const unpublish = async () => {
    const ok = await confirm({
      title: 'Tirar a clínica do ar?',
      description:
        'A página sai do ar na hora. A equipe mantém o acesso, e você pode colocar no ar de novo depois.',
      confirmText: 'Tirar do ar',
      destructive: true,
    });
    if (!ok) return;
    setBusy('unpublish');
    const body = await send('/api/painel/clinica/despublicar', 'POST');
    setBusy(null);
    if (body.success) {
      notify.success('Clínica fora do ar.', 'A equipe mantém o acesso.');
      await reload(true);
    } else {
      notify.error(body.error);
    }
  };

  const uploadImage = async (
    kind: 'logo' | 'cover',
    file: File | null,
    csrf: string
  ) => {
    if (!file) {
      const ok = await confirm({
        title: kind === 'logo' ? 'Remover a logo?' : 'Remover a capa?',
        description:
          kind === 'logo'
            ? 'A página volta a mostrar a inicial do nome.'
            : 'A página começa direto pelo nome da clínica.',
        confirmText: kind === 'logo' ? 'Remover logo' : 'Remover capa',
        destructive: true,
      });
      if (!ok) return;
    }
    setBusy(kind);
    const formData = new FormData();
    if (file) formData.append(kind, file);
    const res = await fetch(
      `/api/painel/clinica/${kind === 'logo' ? 'logo' : 'capa'}`,
      {
        method: file ? 'POST' : 'DELETE',
        headers: { 'X-CSRF-Token': csrf },
        body: file ? formData : undefined,
      }
    ).catch(() => null);
    const body = (await res?.json().catch(() => null)) as {
      success: boolean;
      error?: string;
    } | null;
    setBusy(null);
    if (body?.success) {
      notify.success(
        kind === 'logo'
          ? file
            ? 'Logo salva.'
            : 'Logo removida.'
          : file
            ? 'Capa salva.'
            : 'Capa removida.'
      );
      await reload(true);
    } else {
      notify.error(
        body?.error ??
          (kind === 'logo'
            ? 'Não foi possível salvar a logo.'
            : 'Não foi possível salvar a capa.')
      );
    }
  };

  /** Add, remove or reorder photos; returns the error to show, or null. */
  const changePhotos = async (
    action: PhotoAction,
    csrf: string
  ): Promise<string | null> => {
    setBusy('photo');
    let res: Response | null;
    if ('add' in action) {
      const formData = new FormData();
      formData.append('foto', action.add);
      res = await fetch('/api/painel/clinica/fotos', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrf },
        body: formData,
      }).catch(() => null);
    } else if ('order' in action) {
      res = await fetch('/api/painel/clinica/fotos', {
        method: 'PUT',
        headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: action.order }),
      }).catch(() => null);
    } else {
      res = await fetch(`/api/painel/clinica/fotos/${action.remove}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': csrf },
      }).catch(() => null);
    }
    const body = (await res?.json().catch(() => null)) as {
      success: boolean;
      data?: { clinic: ClinicOwnerView };
      error?: string;
    } | null;
    // Only the clinic data: reload() would also reset unsaved form edits.
    const clinic = body?.data?.clinic;
    if (body?.success && clinic) setData((d) => (d ? { ...d, clinic } : d));
    if (body?.success) {
      notify.success(
        'add' in action
          ? 'Foto adicionada.'
          : 'order' in action
            ? 'Ordem das fotos salva.'
            : 'Foto removida.'
      );
    }
    setBusy(null);
    return body?.success
      ? null
      : (body?.error ?? 'Não foi possível salvar a foto.');
  };

  if (loading) return <EditorSkeleton label="Carregando a clínica…" />;

  const plainTitle = (
    <h1 className="px-4 pt-6 font-display text-2xl font-bold text-neutral-900 dark:text-neutral-100 sm:px-8">
      Minha clínica
    </h1>
  );

  if (forbidden) {
    const open = isClinicRegistrationOpen();
    return (
      <>
        {plainTitle}
        <div className={`mx-4 my-6 ${CARD}`}>
          <EmptyState
            icon={Building2}
            title={
              open
                ? 'Cadastro de clínica para assinantes'
                : 'Cadastro de clínicas fechado'
            }
            action={
              open && (
                <Link href="/painel/assinar" className={PRIMARY}>
                  Assinar
                </Link>
              )
            }
          >
            {open
              ? 'Assine o Almanaque da Fala para cadastrar a sua clínica e dar acesso à equipe.'
              : 'O cadastro de clínicas ainda não está aberto.'}
          </EmptyState>
        </div>
      </>
    );
  }

  const fieldProps = {
    form,
    set,
    fields,
    cities,
    handleStatus,
    handleWarning:
      data?.clinic.published &&
      normalizeHandle(form.handle) &&
      normalizeHandle(form.handle) !== data.clinic.handle
        ? data.clinic.shortUrl
          ? 'Ao trocar, o link antigo (inclusive o link curto) deixa de funcionar e a contagem de cliques recomeça.'
          : 'Ao trocar, o link antigo deixa de funcionar.'
        : undefined,
  };

  if (!data) {
    return (
      <>
        {plainTitle}
        <ClinicSetup
          {...fieldProps}
          busy={busy === 'save'}
          onCreate={persist}
        />
      </>
    );
  }

  const { clinic } = data;
  // An administrator edits and manages the team; identity and publishing stay
  // with the responsible. The server enforces it either way.
  const adminView = data.role === 'admin';
  const canSubmit =
    !adminView &&
    !clinic.suspended &&
    clinic.status !== 'PENDING_REVIEW' &&
    !(clinic.status === 'APPROVED' && clinic.published);
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(clinic));
  const version = JSON.stringify(clinic);
  const src = `/previa/clinica/${clinic.id}?moldura=1`;
  const city = cities.find((c) => c.code === clinic.cityIbgeCode);
  const address = [
    [clinic.street, clinic.number].filter(Boolean).join(', '),
    clinic.complement,
    clinic.neighborhood,
    city ? `${city.name}/${clinic.uf}` : clinic.uf,
  ]
    .filter(Boolean)
    .join(', ');
  const edit = (next: Editing) => {
    setForm(toForm(clinic));
    setFields({});
    setEditing(next);
  };
  const missing = !clinic.logoUrl
    ? {
        section: 'logo' as const,
        title: 'Envie a logo',
        text: 'Ela identifica a clínica na página e nos links.',
        action: 'Enviar logo',
      }
    : !clinic.bio
      ? {
          section: 'apresentacao' as const,
          title: 'Apresente a clínica',
          text: 'Uma ou duas frases sobre o que vocês atendem.',
          action: 'Escrever',
        }
      : clinic.photos.length === 0
        ? {
            section: 'fotos' as const,
            title: 'Mostre o espaço',
            text: 'Fotos ajudam os pais a conhecer antes de ir.',
            action: 'Adicionar fotos',
          }
        : null;
  const done = [
    true,
    !!clinic.logoUrl,
    !!clinic.bio,
    clinic.photos.length > 0,
    clinic.visible,
  ].filter(Boolean).length;
  const thumb = 'rounded-md object-cover';

  return (
    <div className="min-h-screen bg-neutral-50 pb-10 dark:bg-background">
      <ClinicHeader
        clinic={clinic}
        canSubmit={canSubmit}
        canUnpublish={
          !adminView && clinic.published && clinic.status === 'APPROVED'
        }
        busy={busy}
        onSubmit={submit}
        onUnpublish={unpublish}
        onPreview={() => {
          setPreviewDevice('mobile');
          setPreview(true);
        }}
      />

      <div className="mx-auto grid max-w-2xl gap-10 px-4 py-6 sm:px-8 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_360px]">
        <Tabs value={tab} onValueChange={setTab} className="min-w-0">
          <SectionTabList tabs={TABS} />
          <div className="mt-5">
            <SectionPanel value="pagina">
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-neutral-200 bg-white px-5 py-4 dark:border-neutral-700 dark:bg-neutral-900">
                  <span
                    role="img"
                    aria-label={`${done} de 5 passos concluídos`}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full"
                    style={{
                      background: `conic-gradient(#d23b36 ${done * 20}%, rgba(148,163,184,.25) 0)`,
                    }}
                  >
                    <span className="grid h-[2.1rem] w-[2.1rem] place-items-center rounded-full bg-white text-xs font-semibold text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
                      {done}/5
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {missing?.title ??
                        (clinic.visible
                          ? 'A página está no ar'
                          : 'A página está completa')}
                    </p>
                    <p className="text-sm text-neutral-600 dark:text-neutral-300">
                      {missing?.text ??
                        (clinic.visible
                          ? 'Compartilhe o link no Instagram e no WhatsApp.'
                          : 'Confira a prévia antes de ir ao ar.')}
                    </p>
                  </div>
                  {missing && (
                    <button
                      type="button"
                      onClick={() => edit(missing.section)}
                      className={`${SECONDARY} h-9 px-4`}
                    >
                      {missing.action}
                    </button>
                  )}
                </div>

                {adminView && (
                  <p className="rounded-xl bg-sun-100 p-3 text-sm text-neutral-900 dark:bg-sun-500/15 dark:text-neutral-100">
                    Você é administradora. Nome, endereço, CNPJ, @ e responsável
                    técnica só podem ser alterados pela responsável pela
                    clínica.
                  </p>
                )}

                <RowGroup title="Identidade">
                  <Row
                    label="Nome"
                    value={clinic.name}
                    locked={adminView}
                    onClick={() => edit('identidade')}
                  />
                  <Row
                    label="Usuário"
                    value={`@${clinic.handle}`}
                    locked={adminView}
                    onClick={() => edit('identidade')}
                  />
                  <Row
                    label="CNPJ"
                    value={clinic.cnpj}
                    locked={adminView}
                    onClick={() => edit('identidade')}
                  />
                  <Row
                    label="Endereço"
                    value={address}
                    locked={adminView}
                    onClick={() => edit('endereco')}
                  />
                  <Row
                    label="Resp. técnica"
                    value={[
                      clinic.techLeadName,
                      clinic.techLeadCrfa && `CRFa ${clinic.techLeadCrfa}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    locked={adminView}
                    onClick={() => edit('tecnica')}
                  />
                </RowGroup>

                <RowGroup title="Contato">
                  <Row
                    label="WhatsApp"
                    value={[
                      clinic.whatsapp && formatWhatsapp(clinic.whatsapp),
                      clinic.phone && formatWhatsapp(clinic.phone),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    onClick={() => edit('contato')}
                  />
                  <Row
                    label="Horário"
                    value={clinic.hours}
                    onClick={() => edit('horario')}
                  />
                  <Row
                    label="Instagram e site"
                    value={[
                      clinic.instagram && `@${clinic.instagram}`,
                      clinic.website,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    onClick={() => edit('redes')}
                  />
                </RowGroup>

                <RowGroup title="Aparência">
                  <Row
                    label="Logo"
                    empty="Enviar logo"
                    value={
                      clinic.logoUrl && (
                        <img
                          src={clinic.logoUrl}
                          alt="Logo atual"
                          width={48}
                          height={48}
                          className="h-12 w-12 rounded-full object-cover"
                        />
                      )
                    }
                    onClick={() => edit('logo')}
                  />
                  <Row
                    label="Capa"
                    empty="Enviar capa"
                    value={
                      clinic.coverUrl && (
                        <img
                          src={clinic.coverUrl}
                          alt="Capa atual"
                          width={128}
                          height={48}
                          className={`h-12 w-32 ${thumb}`}
                        />
                      )
                    }
                    onClick={() => edit('capa')}
                  />
                  <Row
                    label="Fotos"
                    empty="Adicionar fotos"
                    value={
                      clinic.photos.length > 0 && (
                        <span className="flex items-center gap-1.5">
                          {clinic.photos.map((p, i) => (
                            <img
                              key={p.id}
                              src={p.url}
                              alt={`Foto ${i + 1}`}
                              width={56}
                              height={42}
                              className={`h-10 w-14 ${thumb}`}
                            />
                          ))}
                          <span className="ml-1 text-xs text-neutral-500 dark:text-neutral-400">
                            {clinic.photos.length} de {MAX_CLINIC_PHOTOS}
                          </span>
                        </span>
                      )
                    }
                    onClick={() => edit('fotos')}
                  />
                  <Row
                    label="Tema"
                    value={THEMES[clinic.theme].label}
                    onClick={() => edit('tema')}
                  />
                </RowGroup>

                <RowGroup title="Sobre a clínica">
                  <Row
                    label="Apresentação"
                    value={
                      clinic.bio && (
                        <span className="line-clamp-3">{clinic.bio}</span>
                      )
                    }
                    onClick={() => edit('apresentacao')}
                  />
                  <Row
                    label="História"
                    value={
                      clinic.story ? (
                        <span className="line-clamp-3">{clinic.story}</span>
                      ) : (
                        clinic.foundedYear && `Desde ${clinic.foundedYear}`
                      )
                    }
                    onClick={() => edit('historia')}
                  />
                  <Row
                    label="Atendimentos"
                    tags={labelsOf(clinic.services, CLINIC_SERVICES)}
                    empty="Adicionar"
                    onClick={() => edit('atendimentos')}
                  />
                  <Row
                    label="Quem atende"
                    tags={labelsOf(clinic.ageGroups, CLINIC_AGE_GROUPS)}
                    onClick={() => edit('publico')}
                  />
                  <Row
                    label="Estrutura"
                    tags={labelsOf(clinic.amenities, CLINIC_AMENITIES)}
                    onClick={() => edit('estrutura')}
                  />
                </RowGroup>

                {clinic.visible && clinic.shortUrl && (
                  <>
                    <ShortLinkCard
                      url={clinic.shortUrl}
                      handle={clinic.handle}
                      className={CARD}
                    />
                    <ClickStats
                      endpoint="/api/painel/clinica/cliques"
                      className={CARD}
                    />
                  </>
                )}
              </div>
            </SectionPanel>

            <SectionPanel value="equipe">
              {clinic.status === 'APPROVED' && !clinic.suspended ? (
                <ClinicTeam
                  team={data.team}
                  viewer={data.role}
                  onChange={() => reload(true)}
                />
              ) : (
                <div className={CARD}>
                  <EmptyState
                    icon={Users}
                    title="A equipe começa depois da aprovação"
                  >
                    Os convites para a equipe ficam disponíveis depois que a
                    clínica for aprovada.
                  </EmptyState>
                </div>
              )}
              {isAccountHistoryEnabled() && (
                <section
                  className={`space-y-3 ${CARD}`}
                  aria-labelledby="historico"
                >
                  <h2 id="historico" className={H2}>
                    Histórico da clínica
                  </h2>
                  <AccountHistory
                    url="/api/painel/clinica/historico"
                    scope="clinic"
                    refreshOn={data}
                  />
                </section>
              )}
            </SectionPanel>
          </div>
        </Tabs>

        <aside className="hidden xl:block">
          <div className="sticky top-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <DeviceToggle device={device} onChange={setDevice} />
              <button
                type="button"
                onClick={() => {
                  setPreviewDevice(device);
                  setPreview(true);
                }}
                className="rounded-sm text-sm font-semibold text-neutral-900 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 dark:text-neutral-100"
              >
                Ampliar
              </button>
            </div>
            <PreviewFrame
              src={src}
              name="da clínica"
              device={device}
              version={version}
            />
          </div>
        </aside>
      </div>

      <PreviewDialog
        src={src}
        name="da clínica"
        open={preview}
        onOpenChange={setPreview}
        initial={previewDevice}
        version={version}
      />

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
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
            <DialogTitle>
              {editing === 'logo' || editing === 'capa' || editing === 'fotos'
                ? MEDIA_TITLES[editing]
                : editing && SECTIONS[editing].title}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Edite esta parte da página da clínica.
            </DialogDescription>
          </DialogHeader>
          {editing === 'logo' && (
            <LogoEditor
              clinic={clinic}
              busy={busy === 'logo'}
              onUpload={(file, csrf) => uploadImage('logo', file, csrf)}
            />
          )}
          {editing === 'capa' && (
            <CoverEditor
              clinic={clinic}
              busy={busy === 'cover'}
              onUpload={(file, csrf) => uploadImage('cover', file, csrf)}
            />
          )}
          {editing === 'fotos' && (
            <PhotosEditor
              clinic={clinic}
              busy={busy === 'photo'}
              onChange={changePhotos}
            />
          )}
          {editing &&
            editing !== 'logo' &&
            editing !== 'capa' &&
            editing !== 'fotos' && (
              <form onSubmit={save} noValidate className="space-y-5">
                <ClinicSectionFields {...fieldProps} section={editing} />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className={SECONDARY}
                    onClick={() => setEditing(null)}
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
