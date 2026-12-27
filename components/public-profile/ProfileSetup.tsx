'use client';

import { SetupShell } from '@/components/panel/SetupShell';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import { useState } from 'react';
import {
  AgeGroupsField,
  type FieldsProps,
  type FormState,
  IdentityFields,
  LocationFields,
  ModalitiesField,
  SpecialtiesField,
  WhatsAppField,
} from './profileFields';

/**
 * First-time creation in four steps, asking only what publishing needs
 * (docs/specs/perfil-clinica-ux, R1). Saved once, at the end.
 */

type Errors = Record<string, string[] | undefined>;

const STEPS: {
  title: string;
  hint: string;
  keys: (keyof FormState)[];
}[] = [
  {
    title: 'Quem é você',
    hint: 'É assim que os pais vão reconhecer você.',
    keys: ['displayName', 'username', 'crfa'],
  },
  {
    title: 'Onde você atende',
    hint: 'Os pais procuram por estado e cidade.',
    keys: ['uf', 'cityIbgeCode', 'neighborhood', 'modalities'],
  },
  {
    title: 'O que você atende',
    hint: 'Marque pelo menos uma opção em cada grupo.',
    keys: ['specialties', 'ageGroups'],
  },
  {
    title: 'Como falar com você',
    hint: 'O botão da sua página abre uma conversa neste número.',
    keys: ['whatsapp'],
  },
];

/** What is still missing in a step. Formats are checked by the server. */
export function stepErrors(step: number, form: FormState): Errors {
  const errors: Errors = {};
  const need = (key: keyof FormState, ok: boolean, message: string) => {
    if (!ok && STEPS[step].keys.includes(key)) errors[key] = [message];
  };
  const problem = handleProblem(normalizeHandle(form.username));
  need(
    'displayName',
    form.displayName.trim().length >= 2,
    'Informe o nome de exibição.'
  );
  need('username', !problem, problem ?? '');
  need('crfa', !!form.crfa.trim(), 'Informe o CRFa.');
  need('uf', !!form.uf, 'Escolha o estado.');
  need('cityIbgeCode', !!form.cityIbgeCode, 'Escolha a cidade.');
  need('modalities', form.modalities.length > 0, 'Escolha pelo menos uma.');
  need('specialties', form.specialties.length > 0, 'Escolha pelo menos uma.');
  need('specialties', form.specialties.length <= 6, 'Escolha no máximo 6.');
  need('ageGroups', form.ageGroups.length > 0, 'Escolha pelo menos uma.');
  need('whatsapp', !!form.whatsapp.trim(), 'Informe o WhatsApp com DDD.');
  return errors;
}

export function ProfileSetup({
  busy,
  onCreate,
  ...props
}: FieldsProps & {
  busy: boolean;
  /** Saves; returns the server's field errors, if any. */
  onCreate: () => Promise<Errors | null | undefined>;
}) {
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const { title, hint } = STEPS[step];
  const last = step === STEPS.length - 1;
  const fields = { ...props.fields, ...errors };
  const shared = { ...props, fields };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = stepErrors(step, props.form);
    if (props.usernameStatus?.tone === 'error' && step === 0) {
      missing.username = [props.usernameStatus.text];
    }
    setErrors(missing);
    if (Object.keys(missing).length) return;
    if (!last) return setStep(step + 1);
    const refused = await onCreate();
    const bad = STEPS.findIndex((s) => s.keys.some((k) => refused?.[k]));
    if (bad >= 0) setStep(bad);
  };

  return (
    <SetupShell
      label="Criação do perfil"
      step={step}
      total={STEPS.length}
      title={title}
      hint={hint}
      busy={busy}
      submitText={last ? 'Criar perfil' : 'Continuar'}
      onSubmit={submit}
      onBack={() => setStep(step - 1)}
    >
      {step === 0 && <IdentityFields {...shared} />}
      {step === 1 && (
        <>
          <LocationFields {...shared} />
          <ModalitiesField {...shared} />
        </>
      )}
      {step === 2 && (
        <>
          <SpecialtiesField {...shared} />
          <AgeGroupsField {...shared} />
        </>
      )}
      {last && (
        <>
          <WhatsAppField {...shared} />
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Foto, apresentação e redes sociais você completa depois. Nada fica
            público antes de você publicar.
          </p>
        </>
      )}
    </SetupShell>
  );
}
