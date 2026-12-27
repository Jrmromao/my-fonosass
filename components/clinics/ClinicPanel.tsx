'use client';

import { ShareProfileButton } from '@/components/public-profile/ShareProfileButton';
import { ClickStats } from '@/components/public-profile/ClickStats';
import { SaveBar } from '@/components/panel/SaveBar';
import { SectionPanel, SectionTabList } from '@/components/panel/SectionTabs';
import { Tabs } from '@/components/ui/tabs';
import { BusyLabel } from '@/components/ui/busy-label';
import { PanelSkeleton } from '@/components/ui/panel-skeleton';
import { useConfirm } from '@/components/ui/use-confirm';
import { notify } from '@/lib/ui/notify';
import { ShortLinkCard } from '@/components/public-profile/ShortLinkCard';
import { useCSRF } from '@/hooks/useCSRF';
import type { ClinicOwnerView } from '@/lib/clinics/ownerView';
import { CLINIC_LIMITS } from '@/lib/clinics/options';
import {
  CLINIC_AMENITIES,
  MAX_CLINIC_PHOTOS,
  STORY_MAX,
} from '@/lib/clinics/amenities';
import { CLINIC_AGE_GROUPS, CLINIC_SERVICES } from '@/lib/clinics/services';
import {
  CLINIC_THEMES,
  THEMES,
  type ClinicThemeId,
} from '@/lib/clinics/themes';
import type { TeamView } from '@/lib/clinics/team';
import { UFS } from '@/lib/geo/ufs';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ChevronLeft, ChevronRight, ImagePlus, Trash2 } from 'lucide-react';
import { AccountHistory } from '@/components/account/AccountHistory';
import {
  isAccountHistoryEnabled,
  isClinicRegistrationOpen,
} from '@/lib/features';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  CARD,
  FieldError,
  getJson,
  H2,
  inputClass,
  LABEL,
  PRIMARY,
  SECONDARY,
  useSend,
} from './clientApi';
import { ClinicTeam } from './ClinicTeam';

interface PanelData {
  clinic: ClinicOwnerView;
  team: TeamView;
  role: 'responsible' | 'admin';
}

interface FormState {
  name: string;
  handle: string;
  cnpj: string;
  showCnpj: boolean;
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  uf: string;
  cityIbgeCode: string;
  whatsapp: string;
  phone: string;
  hours: string;
  instagram: string;
  website: string;
  bio: string;
  theme: ClinicThemeId;
  services: string[];
  story: string;
  foundedYear: string;
  techLeadName: string;
  techLeadCrfa: string;
  techLeadAuthorized: boolean;
  amenities: string[];
  ageGroups: string[];
}

const EMPTY: FormState = {
  name: '',
  handle: '',
  cnpj: '',
  showCnpj: false,
  cep: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  uf: '',
  cityIbgeCode: '',
  whatsapp: '',
  phone: '',
  hours: '',
  instagram: '',
  website: '',
  bio: '',
  theme: 'PADRAO',
  services: [],
  story: '',
  foundedYear: '',
  techLeadName: '',
  techLeadCrfa: '',
  techLeadAuthorized: false,
  amenities: [],
  ageGroups: [],
};

function toForm(c: ClinicOwnerView): FormState {
  return {
    name: c.name,
    handle: c.handle,
    cnpj: c.cnpj,
    showCnpj: c.showCnpj,
    cep: c.cep,
    street: c.street,
    number: c.number,
    complement: c.complement,
    neighborhood: c.neighborhood,
    uf: c.uf,
    cityIbgeCode: String(c.cityIbgeCode),
    whatsapp: c.whatsapp,
    phone: c.phone,
    hours: c.hours,
    instagram: c.instagram,
    website: c.website,
    bio: c.bio,
    theme: c.theme,
    services: c.services,
    story: c.story,
    foundedYear: c.foundedYear,
    techLeadName: c.techLeadName,
    techLeadCrfa: c.techLeadCrfa,
    techLeadAuthorized: c.techLeadAuthorized,
    amenities: c.amenities,
    ageGroups: c.ageGroups,
  };
}

const TABS = [
  { value: 'dados', label: 'Dados' },
  { value: 'pagina', label: 'Página' },
  { value: 'equipe', label: 'Equipe' },
  { value: 'publicacao', label: 'Publicação' },
] as const;

/** Fields on the "Página" tab; the others are on "Dados". */
const PAGE_FIELDS = new Set([
  'theme',
  'services',
  'ageGroups',
  'bio',
  'story',
  'foundedYear',
  'techLeadName',
  'techLeadCrfa',
  'techLeadAuthorized',
  'amenities',
]);

/** Status line at the top of the panel (R2). */
function StatusBanner({ clinic }: { clinic: ClinicOwnerView }) {
  let tone =
    'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100';
  let text: string;
  if (clinic.suspended) {
    tone =
      'bg-coral-100 dark:bg-coral-900/50 text-coral-900 dark:text-coral-100';
    text =
      'Clínica suspensa pela equipe do Almanaque. Ela está fora do ar. Fale com o suporte.';
  } else if (clinic.status === 'DRAFT') {
    text =
      'Rascunho: a clínica ainda não foi enviada. Para ir ao ar, marque a confirmação em "Publicação" e clique em "Enviar para aprovação".';
  } else if (clinic.status === 'PENDING_REVIEW') {
    text = 'Aguardando aprovação. Avisamos por e-mail quando terminar.';
  } else if (clinic.status === 'REJECTED') {
    tone =
      'bg-coral-100 dark:bg-coral-900/50 text-coral-900 dark:text-coral-100';
    text = `Precisa de ajustes: ${clinic.rejectionReason ?? ''} Corrija e envie de novo.`;
  } else if (!clinic.published) {
    text = 'Aprovada, mas fora do ar. Coloque de volta quando quiser.';
  } else if (clinic.visible) {
    tone =
      'bg-violet-100 dark:bg-violet-900/50 text-violet-950 dark:text-violet-100';
    text = clinic.needsReview
      ? 'No ar. As últimas mudanças de nome, CNPJ ou endereço estão em revisão.'
      : 'No ar.';
  } else {
    tone =
      'bg-coral-100 dark:bg-coral-900/50 text-coral-900 dark:text-coral-100';
    text = 'Aprovada, mas fora do ar porque a sua assinatura não está ativa.';
  }
  return (
    <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${tone}`}>
      {text}
    </p>
  );
}

/** Owner panel: clinic data, logo, approval and team (R1, R2, R3, R4a, R4c). */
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
  const [consent, setConsent] = useState(false);
  const [tab, setTab] = useState('dados');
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

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    setFields({});
    const body = await send<{ clinic: ClinicOwnerView }>(
      '/api/painel/clinica',
      'PUT',
      {
        ...form,
        cityIbgeCode: Number(form.cityIbgeCode),
        foundedYear: form.foundedYear.trim() ? Number(form.foundedYear) : null,
      }
    );
    setBusy(null);
    if (body.success) {
      notify.success(
        'Dados salvos.',
        !data?.clinic ||
          data.clinic.status === 'DRAFT' ||
          data.clinic.status === 'REJECTED'
          ? 'Falta enviar para aprovação, na aba "Publicação".'
          : undefined
      );
      await reload();
    } else {
      setFields(body.fields ?? {});
      notify.error(body.error, undefined, { report: !body.fields });
      const first = Object.keys(body.fields ?? {}).find(
        (k) => body.fields?.[k]?.length
      );
      if (first) setTab(PAGE_FIELDS.has(first) ? 'pagina' : 'dados');
      focusFirstError(body.fields);
    }
  };

  const submit = async () => {
    setBusy('submit');
    const body = await send('/api/painel/clinica/enviar', 'POST', {
      consent: true,
    });
    setBusy(null);
    setConsent(false);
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

  if (loading) return <PanelSkeleton label="Carregando a clínica…" />;
  if (forbidden) {
    return (
      <div className={`mx-4 my-6 ${CARD}`}>
        <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100">
          {isClinicRegistrationOpen()
            ? 'Cadastro de clínica para assinantes'
            : 'Cadastro de clínicas fechado'}
        </h2>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          {isClinicRegistrationOpen()
            ? 'Assine o Almanaque da Fala para cadastrar a sua clínica e dar acesso à equipe.'
            : 'O cadastro de clínicas ainda não está aberto.'}
        </p>
        {isClinicRegistrationOpen() && (
          <Link href="/painel/assinar" className={`${PRIMARY} mt-4`}>
            Assinar
          </Link>
        )}
      </div>
    );
  }

  const clinic = data?.clinic ?? null;
  // An administrator edits and manages the team; identity and publishing stay
  // with the responsible. The server enforces it either way.
  const adminView = data?.role === 'admin';
  const canSubmit =
    !adminView &&
    !!clinic &&
    !clinic.suspended &&
    clinic.status !== 'PENDING_REVIEW' &&
    !(clinic.status === 'APPROVED' && clinic.published);

  const dirty =
    !!data && JSON.stringify(form) !== JSON.stringify(toForm(data.clinic));

  const text = (
    key: keyof FormState,
    label: string,
    opts: {
      placeholder?: string;
      hint?: string;
      max?: number;
      type?: string;
    } = {}
  ) => (
    <div>
      <label htmlFor={`clinic-${key}`} className={LABEL}>
        {label}
      </label>
      <input
        id={`clinic-${key}`}
        type={opts.type ?? 'text'}
        className={`${inputClass} mt-1`}
        placeholder={opts.placeholder}
        maxLength={opts.max}
        value={form[key] as string}
        onChange={(e) => set(key, e.target.value as never)}
        aria-describedby={opts.hint ? `clinic-${key}-hint` : undefined}
      />
      {opts.hint && (
        <p
          id={`clinic-${key}-hint`}
          className="mt-1 text-xs text-neutral-500 dark:text-neutral-400"
        >
          {opts.hint}
        </p>
      )}
      <FieldError messages={fields[key]} />
    </div>
  );

  const tabs = clinic
    ? TABS
    : TABS.filter((t) => t.value === 'dados' || t.value === 'pagina');

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      {clinic && <StatusBanner clinic={clinic} />}

      <Tabs value={tab} onValueChange={setTab}>
        <SectionTabList tabs={tabs} />
        <form onSubmit={save} noValidate className="mt-4 space-y-4">
          <SectionPanel value="dados">
            <div className={`space-y-8 ${CARD}`}>
              {adminView && (
                <p className="rounded-xl bg-sun-100 p-3 text-sm text-neutral-900 dark:bg-sun-500/15 dark:text-neutral-100">
                  Você é administradora. Nome, endereço, CNPJ, @ e responsável
                  técnica só podem ser alterados pela responsável pela clínica.
                </p>
              )}
              <fieldset disabled={adminView} className="space-y-8">
                <section className="space-y-4">
                  <h2 className={H2}>Dados da clínica</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {text('name', 'Nome da clínica', {
                      max: CLINIC_LIMITS.name,
                    })}
                    <div>
                      {text('handle', 'Nome de usuário', {
                        placeholder: 'clinica.fala',
                        hint: 'A página fica em /@nome. Mesmas regras do perfil.',
                      })}
                      {handleStatus && !fields.handle && (
                        <p
                          role="status"
                          className={`mt-1 text-sm ${handleStatus.tone === 'ok' ? 'text-neutral-700 dark:text-neutral-200' : 'text-coral-800 dark:text-coral-300'}`}
                        >
                          {handleStatus.text}
                        </p>
                      )}
                      {data?.clinic.published &&
                        normalizeHandle(form.handle) &&
                        normalizeHandle(form.handle) !== data.clinic.handle && (
                          <p className="mt-1 text-sm text-coral-800 dark:text-coral-300">
                            {data.clinic.shortUrl
                              ? 'Ao trocar, o link antigo (inclusive o link curto) deixa de funcionar e a contagem de cliques recomeça.'
                              : 'Ao trocar, o link antigo deixa de funcionar.'}
                          </p>
                        )}
                    </div>
                    {text('cnpj', 'CNPJ', {
                      placeholder: '12.345.678/0001-95',
                      hint: 'Usado para conferir a clínica. Aceita o CNPJ com letras.',
                    })}
                    <label className="flex items-start gap-3 self-end pb-2 text-sm text-neutral-700 dark:text-neutral-200">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-coral-700"
                        checked={form.showCnpj}
                        onChange={(e) => set('showCnpj', e.target.checked)}
                      />
                      Mostrar o CNPJ na página da clínica
                    </label>
                  </div>
                </section>

                <section className="space-y-4">
                  <h2 className={H2}>Endereço</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {text('cep', 'CEP', { placeholder: '89700-000' })}
                    <div>
                      <label htmlFor="clinic-uf" className={LABEL}>
                        Estado
                      </label>
                      <select
                        id="clinic-uf"
                        className={`${inputClass} mt-1`}
                        value={form.uf}
                        onChange={(e) => {
                          set('uf', e.target.value);
                          set('cityIbgeCode', '');
                        }}
                      >
                        <option value="">Escolha</option>
                        {UFS.map((u) => (
                          <option key={u.code} value={u.code}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                      <FieldError messages={fields.uf} />
                    </div>
                    <div>
                      <label htmlFor="clinic-city" className={LABEL}>
                        Cidade
                      </label>
                      <select
                        id="clinic-city"
                        className={`${inputClass} mt-1`}
                        value={form.cityIbgeCode}
                        disabled={!form.uf}
                        onChange={(e) => set('cityIbgeCode', e.target.value)}
                      >
                        <option value="">Escolha</option>
                        {cities.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <FieldError messages={fields.cityIbgeCode} />
                    </div>
                    {text('neighborhood', 'Bairro', {
                      max: CLINIC_LIMITS.neighborhood,
                    })}
                    {text('street', 'Rua', { max: CLINIC_LIMITS.street })}
                    <div className="grid grid-cols-2 gap-4">
                      {text('number', 'Número', {
                        placeholder: '120 ou s/n',
                        max: CLINIC_LIMITS.number,
                      })}
                      {text('complement', 'Complemento', {
                        max: CLINIC_LIMITS.complement,
                      })}
                    </div>
                  </div>
                </section>
              </fieldset>

              <section className="space-y-4">
                <h2 className={H2}>Contato</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  {text('whatsapp', 'WhatsApp', {
                    placeholder: '(49) 99999-9999',
                    type: 'tel',
                  })}
                  {text('phone', 'Telefone fixo (opcional)', {
                    placeholder: '(49) 3442-0000',
                    type: 'tel',
                  })}
                  {text('hours', 'Horário de atendimento', {
                    placeholder: 'Seg. a sex., 8h às 18h',
                    max: CLINIC_LIMITS.hours,
                  })}
                  {text('instagram', 'Instagram (opcional)', {
                    placeholder: '@sua.clinica',
                  })}
                  {text('website', 'Site (opcional)', {
                    placeholder: 'https://',
                    type: 'url',
                  })}
                </div>
              </section>
            </div>
          </SectionPanel>

          <SectionPanel value="pagina">
            {clinic ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {clinic && (
                  <LogoCard
                    clinic={clinic}
                    busy={busy === 'logo'}
                    onUpload={(file, csrf) => uploadImage('logo', file, csrf)}
                  />
                )}
                {clinic && (
                  <PhotosCard
                    clinic={clinic}
                    busy={busy === 'photo'}
                    onChange={changePhotos}
                  />
                )}
                {clinic && (
                  <CoverCard
                    clinic={clinic}
                    busy={busy === 'cover'}
                    onUpload={(file, csrf) => uploadImage('cover', file, csrf)}
                  />
                )}
              </div>
            ) : (
              <p
                className={`text-sm text-neutral-600 dark:text-neutral-300 ${CARD}`}
              >
                Logo, capa e fotos ficam disponíveis depois de cadastrar a
                clínica.
              </p>
            )}
            <div className={`space-y-8 ${CARD}`}>
              <section className="space-y-5" aria-labelledby="aparencia">
                <h2 id="aparencia" className={H2}>
                  Aparência
                </h2>
                <fieldset>
                  <legend className={LABEL}>Tema da página</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {CLINIC_THEMES.map((id) => {
                      const t = THEMES[id];
                      const checked = form.theme === id;
                      return (
                        <label
                          key={id}
                          className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 ${
                            checked
                              ? 'border-neutral-900 dark:border-white'
                              : 'border-neutral-200 dark:border-neutral-700'
                          }`}
                        >
                          <input
                            type="radio"
                            name="theme"
                            value={id}
                            checked={checked}
                            onChange={() => set('theme', id)}
                            className="h-4 w-4 accent-neutral-900"
                          />
                          <span
                            aria-hidden
                            className="flex h-8 w-8 shrink-0 overflow-hidden rounded-full ring-1 ring-neutral-200"
                          >
                            <span
                              className="h-full w-1/2"
                              style={{ background: t.primary }}
                            />
                            <span
                              className="h-full w-1/2"
                              style={{ background: t.soft }}
                            />
                          </span>
                          {t.label}
                        </label>
                      );
                    })}
                  </div>
                  <FieldError messages={fields.theme} />
                </fieldset>
                <fieldset>
                  <legend className={LABEL}>Atendimentos</legend>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    Aparecem na página da clínica. Sem nenhum marcado, a seção
                    não aparece.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CLINIC_SERVICES.map((svc) => {
                      const checked = form.services.includes(svc.id);
                      return (
                        <label
                          key={svc.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                            checked
                              ? 'border-coral-700 bg-coral-50 dark:bg-coral-900/30 text-coral-900 dark:text-coral-100'
                              : 'border-neutral-200 text-neutral-700 dark:border-neutral-700 dark:text-neutral-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-coral-700"
                            checked={checked}
                            onChange={(e) =>
                              set(
                                'services',
                                e.target.checked
                                  ? [...form.services, svc.id]
                                  : form.services.filter((x) => x !== svc.id)
                              )
                            }
                          />
                          {svc.label}
                        </label>
                      );
                    })}
                  </div>
                  <FieldError messages={fields.services} />
                </fieldset>
                <fieldset>
                  <legend className={LABEL}>Quem a clínica atende</legend>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    Aparece no topo da página, por exemplo &ldquo;Fonoaudiologia
                    para crianças e adolescentes&rdquo;.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CLINIC_AGE_GROUPS.map((group) => {
                      const checked = form.ageGroups.includes(group.id);
                      return (
                        <label
                          key={group.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                            checked
                              ? 'border-coral-700 bg-coral-50 dark:bg-coral-900/30 text-coral-900 dark:text-coral-100'
                              : 'border-neutral-200 text-neutral-700 dark:border-neutral-700 dark:text-neutral-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-coral-700"
                            checked={checked}
                            onChange={(e) =>
                              set(
                                'ageGroups',
                                e.target.checked
                                  ? [...form.ageGroups, group.id]
                                  : form.ageGroups.filter((x) => x !== group.id)
                              )
                            }
                          />
                          {group.label}
                        </label>
                      );
                    })}
                  </div>
                  <FieldError messages={fields.ageGroups} />
                </fieldset>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Tema, atendimentos, faixas etárias, logo e capa não passam por
                  nova aprovação.
                </p>
              </section>

              <section className="space-y-4" aria-labelledby="sobre-clinica">
                <h2 id="sobre-clinica" className={H2}>
                  Textos da página
                </h2>
                <div className="space-y-2">
                  <label
                    htmlFor="clinic-bio"
                    className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100"
                  >
                    Apresentação curta
                  </label>
                  <textarea
                    id="clinic-bio"
                    rows={3}
                    maxLength={CLINIC_LIMITS.bio}
                    aria-describedby="clinic-bio-hint"
                    className={`${inputClass} h-auto py-2`}
                    placeholder="Em uma ou duas frases: o que a clínica atende e para quem."
                    value={form.bio}
                    onChange={(e) => set('bio', e.target.value)}
                  />
                  <p
                    id="clinic-bio-hint"
                    className={`text-xs ${form.bio.length > CLINIC_LIMITS.bio ? 'font-semibold text-coral-800 dark:text-coral-300' : 'text-neutral-500'}`}
                  >
                    {form.bio.length} de {CLINIC_LIMITS.bio} caracteres. Aparece
                    logo abaixo da capa. O texto longo vai em &ldquo;Nossa
                    história&rdquo;, sem repetir esta apresentação.
                  </p>
                  <FieldError messages={fields.bio} />
                </div>

                <div>
                  <label htmlFor="clinic-story" className={LABEL}>
                    Nossa história (opcional)
                  </label>
                  <textarea
                    id="clinic-story"
                    rows={6}
                    maxLength={STORY_MAX}
                    className={`${inputClass} mt-1 h-auto py-2`}
                    placeholder="Como a clínica começou, como vocês trabalham e o que é importante para a equipe."
                    value={form.story}
                    onChange={(e) => set('story', e.target.value)}
                  />
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    {form.story.length} de {STORY_MAX} caracteres. Siga o Código
                    de Ética: sem promessas de resultado, depoimentos ou preços.
                  </p>
                  <FieldError messages={fields.story} />
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {text('foundedYear', 'Atendendo desde (ano)', {
                    placeholder: '2015',
                    max: 4,
                  })}
                  <fieldset disabled={adminView} className="contents">
                    {text('techLeadName', 'Responsável técnica', {
                      hint: 'Nome e CRFa aparecem juntos na página.',
                    })}
                    {text('techLeadCrfa', 'CRFa da responsável', {
                      placeholder: '3-11387',
                    })}
                  </fieldset>
                </div>
                {(form.techLeadName.trim() || form.techLeadCrfa.trim()) && (
                  <div>
                    <label className="flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-200">
                      <input
                        id="clinic-techLeadAuthorized"
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-coral-700"
                        checked={form.techLeadAuthorized}
                        onChange={(e) =>
                          set('techLeadAuthorized', e.target.checked)
                        }
                      />
                      Declaro que a responsável técnica autorizou a publicação
                      do nome e do CRFa dela na página da clínica.
                    </label>
                    <FieldError messages={fields.techLeadAuthorized} />
                  </div>
                )}
                <fieldset>
                  <legend className={LABEL}>Estrutura</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CLINIC_AMENITIES.map((item) => {
                      const checked = form.amenities.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                            checked
                              ? 'border-coral-700 bg-coral-50 dark:bg-coral-900/30 text-coral-900 dark:text-coral-100'
                              : 'border-neutral-200 text-neutral-700 dark:border-neutral-700 dark:text-neutral-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-coral-700"
                            checked={checked}
                            onChange={(e) =>
                              set(
                                'amenities',
                                e.target.checked
                                  ? [...form.amenities, item.id]
                                  : form.amenities.filter((x) => x !== item.id)
                              )
                            }
                          />
                          {item.label}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </section>
            </div>
          </SectionPanel>

          <SaveBar
            visible={!clinic || dirty}
            busy={busy === 'save'}
            saveText={clinic ? 'Salvar alterações' : 'Cadastrar clínica'}
            message={
              clinic ? undefined : 'Preencha Dados e Página para cadastrar.'
            }
            onDiscard={
              data
                ? () => {
                    setForm(toForm(data.clinic));
                    setFields({});
                  }
                : undefined
            }
          />
        </form>

        {clinic && (
          <SectionPanel value="equipe">
            {clinic &&
              clinic.status === 'APPROVED' &&
              !clinic.suspended &&
              data && (
                <ClinicTeam
                  team={data.team}
                  viewer={data.role}
                  onChange={() => reload(true)}
                />
              )}
            {clinic && isAccountHistoryEnabled() && (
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
            {clinic && clinic.status !== 'APPROVED' && (
              <p className="rounded-2xl bg-white px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300 dark:bg-neutral-900">
                Os convites para a equipe ficam disponíveis depois que a clínica
                for aprovada.
              </p>
            )}
          </SectionPanel>
        )}
        {clinic && (
          <SectionPanel value="publicacao">
            {clinic && (
              <div className={CARD}>
                <h2 className={H2}>Publicação</h2>
                <a
                  href={`/previa/clinica/${clinic.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${SECONDARY} mt-3 w-full`}
                >
                  Ver prévia da página
                </a>
                {canSubmit ? (
                  <>
                    <label className="mt-3 flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-200">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-coral-700"
                        checked={consent}
                        onChange={(e) => setConsent(e.target.checked)}
                      />
                      Confirmo que os dados são verdadeiros, que respondo por
                      esta clínica e que eles podem ficar públicos no site.
                    </label>
                    <button
                      type="button"
                      className={`${PRIMARY} mt-4 w-full`}
                      disabled={!consent || dirty || busy !== null}
                      aria-busy={busy === 'submit'}
                      onClick={submit}
                    >
                      <BusyLabel busy={busy === 'submit'} busyText="Enviando…">
                        {clinic.status === 'APPROVED'
                          ? 'Colocar no ar'
                          : 'Enviar para aprovação'}
                      </BusyLabel>
                    </button>
                    {dirty && (
                      <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
                        Salve as alterações antes de enviar.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
                    {clinic.status === 'PENDING_REVIEW'
                      ? 'Em análise.'
                      : clinic.suspended
                        ? 'Suspensa.'
                        : 'Publicada.'}
                  </p>
                )}
                {clinic.published && clinic.status === 'APPROVED' && (
                  <button
                    type="button"
                    className={`${SECONDARY} mt-3 w-full`}
                    disabled={busy !== null}
                    aria-busy={busy === 'unpublish'}
                    onClick={unpublish}
                  >
                    <BusyLabel
                      busy={busy === 'unpublish'}
                      busyText="Tirando do ar…"
                    >
                      Tirar do ar
                    </BusyLabel>
                  </button>
                )}
                {clinic.visible && (
                  <>
                    <a
                      href={clinic.clinicUrl}
                      className={`${SECONDARY} mt-3 w-full`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ver página
                    </a>
                    <ShareProfileButton
                      url={clinic.shortUrl ?? clinic.clinicUrl}
                      title={`${clinic.name} · Fonoaudiologia`}
                      label="Compartilhar página"
                      className="mt-3 w-full"
                    />
                  </>
                )}
              </div>
            )}
            {clinic?.visible && clinic.shortUrl && (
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
          </SectionPanel>
        )}
      </Tabs>
      {confirmDialog}
    </div>
  );
}

function LogoCard({
  clinic,
  busy,
  onUpload,
}: {
  clinic: ClinicOwnerView;
  busy: boolean;
  onUpload: (file: File | null, csrf: string) => Promise<void>;
}) {
  const { csrfToken } = useCSRF();
  const csrf = csrfToken ?? '';
  return (
    <div className={CARD}>
      <h2 className={H2}>Logo</h2>
      {clinic.logoUrl ? (
        <img
          src={clinic.logoUrl}
          alt={`Logo da ${clinic.name}`}
          width={96}
          height={96}
          className="mt-3 h-24 w-24 rounded-full object-cover"
        />
      ) : (
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          Sem logo. A página mostra a inicial do nome.
        </p>
      )}
      <label className={`${SECONDARY} mt-3 w-full cursor-pointer`}>
        <BusyLabel busy={busy} busyText="Enviando…">
          {clinic.logoUrl ? 'Trocar logo' : 'Enviar logo'}
        </BusyLabel>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onUpload(file, csrf);
            e.target.value = '';
          }}
        />
      </label>
      {clinic.logoUrl && (
        <button
          type="button"
          className="mt-2 w-full text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-100"
          disabled={busy}
          onClick={() => void onUpload(null, csrf)}
        >
          Remover logo
        </button>
      )}
      <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
        JPG, PNG ou WebP, até 5 MB.
      </p>
    </div>
  );
}

function CoverCard({
  clinic,
  busy,
  onUpload,
}: {
  clinic: ClinicOwnerView;
  busy: boolean;
  onUpload: (file: File | null, csrf: string) => Promise<void>;
}) {
  const { csrfToken } = useCSRF();
  const csrf = csrfToken ?? '';
  return (
    <div className={CARD}>
      <h2 className={H2}>Imagem de capa</h2>
      {clinic.coverUrl ? (
        <img
          src={clinic.coverUrl}
          alt="Capa atual da página da clínica"
          width={320}
          height={120}
          className="mt-3 aspect-[8/3] w-full rounded-xl object-cover"
        />
      ) : (
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          Sem capa. A página começa direto pelo nome da clínica.
        </p>
      )}
      <label className={`${SECONDARY} mt-3 w-full cursor-pointer`}>
        <BusyLabel busy={busy} busyText="Enviando…">
          {clinic.coverUrl ? 'Trocar capa' : 'Enviar capa'}
        </BusyLabel>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onUpload(file, csrf);
            e.target.value = '';
          }}
        />
      </label>
      {clinic.coverUrl && (
        <button
          type="button"
          className="mt-2 w-full text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-100"
          disabled={busy}
          onClick={() => void onUpload(null, csrf)}
        >
          Remover capa
        </button>
      )}
      <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
        Imagem horizontal, por exemplo 1600 x 600. JPG, PNG ou WebP, até 5 MB.
      </p>
    </div>
  );
}

type PhotoAction = { add: File } | { remove: string } | { order: string[] };

/**
 * After a refused save, move focus to the first field with an error, so
 * keyboard and screen-reader users land on it (the toast only says what
 * happened). Fields are #clinic-<name>; cityIbgeCode is #clinic-city.
 */
function focusFirstError(
  fields: Record<string, string[] | undefined> | undefined
): void {
  const first = Object.keys(fields ?? {}).find((k) => fields?.[k]?.length);
  if (!first || typeof document === 'undefined') return;
  const id = first === 'cityIbgeCode' ? 'clinic-city' : `clinic-${first}`;
  requestAnimationFrame(() => {
    const el = document.getElementById(id);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  });
}

const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';

function PhotosCard({
  clinic,
  busy,
  onChange,
}: {
  clinic: ClinicOwnerView;
  busy: boolean;
  onChange: (action: PhotoAction, csrf: string) => Promise<string | null>;
}) {
  const { csrfToken } = useCSRF();
  const csrf = csrfToken ?? '';
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photos = clinic.photos;
  const full = photos.length >= MAX_CLINIC_PHOTOS;

  const [confirm, confirmDialog] = useConfirm();
  const run = async (action: PhotoAction) => {
    if ('remove' in action) {
      const ok = await confirm({
        title: 'Remover esta foto?',
        description: 'Ela sai da página da clínica e não pode ser recuperada.',
        confirmText: 'Remover foto',
        destructive: true,
      });
      if (!ok) return;
    }
    setError(null);
    setError(await onChange(action, csrf));
  };
  const move = (from: number, to: number) => {
    const order = photos.map((p) => p.id);
    const [id] = order.splice(from, 1);
    order.splice(to, 0, id);
    void run({ order });
  };

  return (
    <div className={CARD}>
      <h2 className={H2}>Fotos do espaço</h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
        {photos.length === 0
          ? 'Nenhuma foto ainda.'
          : `${photos.length} de ${MAX_CLINIC_PHOTOS} fotos.`}{' '}
        Aparecem em um carrossel na aba &ldquo;Sobre&rdquo;.
      </p>
      {photos.length > 0 && (
        <ul className="mt-3 grid grid-cols-4 gap-1.5">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <img
                src={photo.url}
                alt={`Foto ${i + 1} do espaço`}
                width={80}
                height={60}
                className="aspect-[4/3] w-full rounded-md object-cover"
              />
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setError(null);
        }}
      >
        <DialogTrigger asChild>
          <button type="button" className={`${SECONDARY} mt-3 w-full`}>
            {photos.length === 0 ? 'Adicionar fotos' : 'Gerenciar fotos'}
          </button>
        </DialogTrigger>
        <DialogContent className="max-w-2xl bg-white dark:bg-neutral-900">
          <DialogHeader>
            <DialogTitle>Fotos do espaço</DialogTitle>
            <DialogDescription>
              Até {MAX_CLINIC_PHOTOS} fotos. A primeira abre o carrossel na
              página. Sem pacientes nas fotos.
            </DialogDescription>
          </DialogHeader>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((photo, i) => (
              <li
                key={photo.id}
                className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-1.5"
              >
                <div className="relative">
                  <img
                    src={photo.url}
                    alt={`Foto ${i + 1} do espaço`}
                    width={160}
                    height={120}
                    className="aspect-[4/3] w-full rounded-lg object-cover"
                  />
                  <span className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 text-xs font-semibold text-white">
                    {i + 1}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={busy || i === 0}
                    onClick={() => move(i, i - 1)}
                    aria-label={`Mover foto ${i + 1} para antes`}
                    className="rounded-md p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run({ remove: photo.id })}
                    aria-label={`Remover foto ${i + 1}`}
                    className="rounded-md p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-700 dark:hover:text-red-300 disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={busy || i === photos.length - 1}
                    onClick={() => move(i, i + 1)}
                    aria-label={`Mover foto ${i + 1} para depois`}
                    className="rounded-md p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
            {!full && (
              <li>
                <label
                  className={`flex aspect-[4/3] h-full min-h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:border-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 ${busy ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}
                >
                  <ImagePlus className="h-5 w-5" aria-hidden />
                  <BusyLabel busy={busy} busyText="Salvando…">
                    Adicionar foto
                  </BusyLabel>
                  <input
                    type="file"
                    accept={PHOTO_ACCEPT}
                    className="sr-only"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void run({ add: file });
                      e.target.value = '';
                    }}
                  />
                </label>
              </li>
            )}
          </ul>
          {error && (
            <p
              role="alert"
              className="text-sm font-medium text-red-700 dark:text-red-300"
            >
              {error}
            </p>
          )}
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            JPG, PNG ou WebP, até 5 MB cada. As mudanças são salvas na hora.
          </p>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
