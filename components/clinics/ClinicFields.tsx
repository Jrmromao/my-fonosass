'use client';

import { CLINIC_AMENITIES, STORY_MAX } from '@/lib/clinics/amenities';
import { CLINIC_LIMITS } from '@/lib/clinics/options';
import { CLINIC_AGE_GROUPS, CLINIC_SERVICES } from '@/lib/clinics/services';
import { CLINIC_THEMES, THEMES } from '@/lib/clinics/themes';
import { UFS } from '@/lib/geo/ufs';
import { FieldError, inputClass, LABEL } from './clientApi';
import { fieldId, type FormState, type Section } from './clinicForm';

/** Fields of each clinic editor (docs/specs/perfil-clinica-ux). */

export interface ClinicFieldsProps {
  form: FormState;
  set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  fields: Record<string, string[] | undefined>;
  cities: { code: number; name: string }[];
  handleStatus: { tone: 'ok' | 'error'; text: string } | null;
  /** Warning when the published @ is being changed. */
  handleWarning?: string;
}

const HINT = 'mt-1 text-xs text-neutral-500 dark:text-neutral-400';
const CHECK_LABEL =
  'flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-200';

type TextKey = {
  [K in keyof FormState]: FormState[K] extends string ? K : never;
}[keyof FormState];

function TextField({
  name,
  label,
  form,
  set,
  fields,
  placeholder,
  hint,
  max,
  type = 'text',
}: ClinicFieldsProps & {
  name: TextKey;
  label: string;
  placeholder?: string;
  hint?: string;
  max?: number;
  type?: string;
}) {
  const id = fieldId(name);
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        className={`${inputClass} mt-1`}
        placeholder={placeholder}
        maxLength={max}
        value={form[name]}
        onChange={(e) => set(name, e.target.value as never)}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint && (
        <p id={`${id}-hint`} className={HINT}>
          {hint}
        </p>
      )}
      <FieldError messages={fields[name]} />
    </div>
  );
}

function Pills({
  name,
  legend,
  options,
  form,
  set,
  fields,
}: ClinicFieldsProps & {
  name: 'services' | 'ageGroups' | 'amenities';
  legend: string;
  options: readonly { id: string; label: string }[];
}) {
  const selected = form[name];
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = selected.includes(option.id);
          return (
            <label
              key={option.id}
              className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                checked
                  ? 'border-coral-700 bg-coral-50 text-coral-900 dark:bg-coral-900/30 dark:text-coral-100'
                  : 'border-neutral-200 text-neutral-700 dark:border-neutral-700 dark:text-neutral-200'
              }`}
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-coral-700"
                checked={checked}
                onChange={(e) =>
                  set(
                    name,
                    e.target.checked
                      ? [...selected, option.id]
                      : selected.filter((x) => x !== option.id)
                  )
                }
              />
              {option.label}
            </label>
          );
        })}
      </div>
      <FieldError messages={fields[name]} />
    </fieldset>
  );
}

function LongText({
  name,
  label,
  rows,
  max,
  placeholder,
  hint,
  form,
  set,
  fields,
}: ClinicFieldsProps & {
  name: 'bio' | 'story';
  label: string;
  rows: number;
  max: number;
  placeholder: string;
  hint: string;
}) {
  const id = fieldId(name);
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        maxLength={max}
        className={`${inputClass} h-auto py-2`}
        placeholder={placeholder}
        value={form[name]}
        onChange={(e) => set(name, e.target.value)}
        aria-describedby={`${id}-hint`}
      />
      <p id={`${id}-hint`} className={HINT}>
        {form[name].length} de {max} caracteres. {hint}
      </p>
      <FieldError messages={fields[name]} />
    </div>
  );
}

function Identity(props: ClinicFieldsProps) {
  const { form, set, fields, handleStatus, handleWarning } = props;
  return (
    <div className="space-y-4">
      <TextField
        {...props}
        name="name"
        label="Nome da clínica"
        max={CLINIC_LIMITS.name}
      />
      <div>
        <TextField
          {...props}
          name="handle"
          label="Nome de usuário"
          placeholder="clinica.fala"
          hint="A página fica em /@nome. Mesmas regras do perfil."
        />
        {handleStatus && !fields.handle && (
          <p
            role="status"
            className={`mt-1 text-sm ${handleStatus.tone === 'ok' ? 'text-neutral-700 dark:text-neutral-200' : 'text-coral-800 dark:text-coral-300'}`}
          >
            {handleStatus.text}
          </p>
        )}
        {handleWarning && (
          <p className="mt-1 text-sm text-coral-800 dark:text-coral-300">
            {handleWarning}
          </p>
        )}
      </div>
      <TextField
        {...props}
        name="cnpj"
        label="CNPJ"
        placeholder="12.345.678/0001-95"
        hint="Usado para conferir a clínica. Aceita o CNPJ com letras."
      />
      <label className={CHECK_LABEL}>
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-coral-700"
          checked={form.showCnpj}
          onChange={(e) => set('showCnpj', e.target.checked)}
        />
        Mostrar o CNPJ na página da clínica
      </label>
    </div>
  );
}

function Address(props: ClinicFieldsProps) {
  const { form, set, fields, cities } = props;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField {...props} name="cep" label="CEP" placeholder="89700-000" />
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
      <TextField
        {...props}
        name="neighborhood"
        label="Bairro"
        max={CLINIC_LIMITS.neighborhood}
      />
      <div className="sm:col-span-2">
        <TextField
          {...props}
          name="street"
          label="Rua"
          max={CLINIC_LIMITS.street}
        />
      </div>
      <TextField
        {...props}
        name="number"
        label="Número"
        placeholder="120 ou s/n"
        max={CLINIC_LIMITS.number}
      />
      <TextField
        {...props}
        name="complement"
        label="Complemento"
        max={CLINIC_LIMITS.complement}
      />
    </div>
  );
}

function Theme({ form, set, fields }: ClinicFieldsProps) {
  return (
    <fieldset>
      <legend className="sr-only">Tema da página</legend>
      <div className="grid grid-cols-2 gap-2">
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
                <span className="h-full w-1/2" style={{ background: t.soft }} />
              </span>
              {t.label}
            </label>
          );
        })}
      </div>
      <FieldError messages={fields.theme} />
    </fieldset>
  );
}

function TechLead(props: ClinicFieldsProps) {
  const { form, set, fields } = props;
  return (
    <div className="space-y-4">
      <TextField
        {...props}
        name="techLeadName"
        label="Nome da responsável técnica"
        hint="Nome e CRFa aparecem juntos na página."
      />
      <TextField
        {...props}
        name="techLeadCrfa"
        label="CRFa da responsável"
        placeholder="3-11387"
      />
      {(form.techLeadName.trim() || form.techLeadCrfa.trim()) && (
        <div>
          <label className={CHECK_LABEL}>
            <input
              id="clinic-techLeadAuthorized"
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-coral-700"
              checked={form.techLeadAuthorized}
              onChange={(e) => set('techLeadAuthorized', e.target.checked)}
            />
            Declaro que a responsável técnica autorizou a publicação do nome e
            do CRFa dela na página da clínica.
          </label>
          <FieldError messages={fields.techLeadAuthorized} />
        </div>
      )}
    </div>
  );
}

export function ClinicSectionFields({
  section,
  ...props
}: ClinicFieldsProps & { section: Section }) {
  switch (section) {
    case 'identidade':
      return <Identity {...props} />;
    case 'endereco':
      return <Address {...props} />;
    case 'contato':
      return (
        <div className="space-y-4">
          <TextField
            {...props}
            name="whatsapp"
            label="WhatsApp"
            placeholder="(49) 99999-9999"
            type="tel"
          />
          <TextField
            {...props}
            name="phone"
            label="Telefone fixo (opcional)"
            placeholder="(49) 3442-0000"
            type="tel"
          />
        </div>
      );
    case 'horario':
      return (
        <TextField
          {...props}
          name="hours"
          label="Horário de atendimento"
          placeholder="Seg. a sex., 8h às 18h"
          max={CLINIC_LIMITS.hours}
        />
      );
    case 'redes':
      return (
        <div className="space-y-4">
          <TextField
            {...props}
            name="instagram"
            label="Instagram (opcional)"
            placeholder="@sua.clinica"
          />
          <TextField
            {...props}
            name="website"
            label="Site (opcional)"
            placeholder="https://"
            type="url"
          />
        </div>
      );
    case 'tema':
      return <Theme {...props} />;
    case 'apresentacao':
      return (
        <LongText
          {...props}
          name="bio"
          label="Apresentação curta"
          rows={4}
          max={CLINIC_LIMITS.bio}
          placeholder="Em uma ou duas frases: o que a clínica atende e para quem."
          hint="Aparece logo abaixo da capa."
        />
      );
    case 'historia':
      return (
        <div className="space-y-4">
          <LongText
            {...props}
            name="story"
            label="Nossa história"
            rows={7}
            max={STORY_MAX}
            placeholder="Como a clínica começou, como vocês trabalham e o que é importante para a equipe."
            hint="Siga o Código de Ética: sem promessas de resultado, depoimentos ou preços."
          />
          <TextField
            {...props}
            name="foundedYear"
            label="Atendendo desde (ano)"
            placeholder="2015"
            max={4}
          />
        </div>
      );
    case 'atendimentos':
      return (
        <Pills
          {...props}
          name="services"
          legend="Atendimentos"
          options={CLINIC_SERVICES}
        />
      );
    case 'publico':
      return (
        <Pills
          {...props}
          name="ageGroups"
          legend="Quem a clínica atende"
          options={CLINIC_AGE_GROUPS}
        />
      );
    case 'estrutura':
      return (
        <Pills
          {...props}
          name="amenities"
          legend="Estrutura"
          options={CLINIC_AMENITIES}
        />
      );
    case 'tecnica':
      return <TechLead {...props} />;
  }
}
