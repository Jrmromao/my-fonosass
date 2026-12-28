'use client';

import { UFS } from '@/lib/geo/ufs';
import {
  HANDLE_LIMITS,
  normalizeHandle,
  suggestHandle,
} from '@/lib/public-profile/handle';
import {
  AGE_GROUPS,
  MODALITIES,
  PROFILE_LIMITS,
  SPECIALTIES,
} from '@/lib/public-profile/options';
import type { Dispatch, SetStateAction } from 'react';

/** Field blocks of the public profile (docs/specs/perfil-clinica-ux). */

export interface OwnerView {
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

export type ApiBody<T> =
  | { success: true; data?: T }
  | {
      success: false;
      error: string;
      fields?: Record<string, string[] | undefined>;
    };

export interface FormState {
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

export interface FieldsProps {
  form: FormState;
  set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  setForm: Dispatch<SetStateAction<FormState>>;
  fields: Record<string, string[] | undefined>;
  view: OwnerView | null;
  cities: { code: number; name: string }[];
  usernameStatus: { tone: 'ok' | 'error'; text: string } | null;
}

export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
export const inputClass =
  'h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 focus:border-coral-500 focus:outline-none focus:ring-2 focus:ring-coral-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100';
export const PRIMARY = `inline-flex h-11 items-center justify-center rounded-md bg-coral-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-coral-800 disabled:opacity-60 ${focusRing}`;
export const SECONDARY = `inline-flex h-11 items-center justify-center rounded-md border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 ${focusRing}`;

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

/** Name, @username and CRFa. */
export function IdentityFields({
  form,
  set,
  fields,
  view,
  usernameStatus,
}: FieldsProps) {
  return (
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
            onChange={(e) => set('username', normalizeHandle(e.target.value))}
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
    </div>
  );
}

/** State, city and neighbourhood. */
export function LocationFields({
  form,
  set,
  setForm,
  fields,
  cities,
}: FieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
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
  );
}

/** The contact button of the page. */
export function WhatsAppField({ form, set, fields }: FieldsProps) {
  return (
    <div className="grid gap-4">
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
    </div>
  );
}

/** Optional links. */
export function SocialFields({ form, set, fields }: FieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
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
    </div>
  );
}

/** Areas of work. */
export function SpecialtiesField({ form, set, fields }: FieldsProps) {
  return (
    <CheckboxGroup
      legend="Especialidades"
      name="specialties"
      options={SPECIALTIES}
      selected={form.specialties}
      onChange={(v) => set('specialties', v)}
      error={fields.specialties}
    />
  );
}

/** Who is attended. */
export function AgeGroupsField({ form, set, fields }: FieldsProps) {
  return (
    <CheckboxGroup
      legend="Faixas etárias atendidas"
      name="ageGroups"
      options={AGE_GROUPS}
      selected={form.ageGroups}
      onChange={(v) => set('ageGroups', v)}
      error={fields.ageGroups}
    />
  );
}

/** In person, online or at home. */
export function ModalitiesField({ form, set, fields }: FieldsProps) {
  return (
    <CheckboxGroup
      legend="Formas de atendimento"
      name="modalities"
      options={MODALITIES}
      selected={form.modalities}
      onChange={(v) => set('modalities', v)}
      error={fields.modalities}
    />
  );
}

/** Free presentation text. */
export function BioField({ form, set, fields }: FieldsProps) {
  return (
    <div>
      <label
        htmlFor="bio"
        className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
      >
        Apresentação (opcional)
      </label>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
        Conte como você trabalha. Siga o Código de Ética da Fonoaudiologia: sem
        promessas de resultado, sem depoimentos de pacientes e sem preços.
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
  );
}

/** "Para a família" sheet opt-in. */
export function FamilyPageField({ form, set }: FieldsProps) {
  return (
    <label className="flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-200">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-coral-700"
        checked={form.includeFamilyPage}
        onChange={(e) => set('includeFamilyPage', e.target.checked)}
      />
      Oferecer a folha &ldquo;Para a família&rdquo;, com meus dados e um QR code
      para o perfil, para entregar junto com as atividades.
    </label>
  );
}
