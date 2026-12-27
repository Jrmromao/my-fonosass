'use client';

import { BusyLabel } from '@/components/ui/busy-label';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import { useEffect, useRef, useState } from 'react';
import {
  AgeGroupsField,
  type FieldsProps,
  type FormState,
  focusRing,
  IdentityFields,
  LocationFields,
  ModalitiesField,
  PRIMARY,
  SECONDARY,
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
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const { title, hint } = STEPS[step];
  const last = step === STEPS.length - 1;
  const fields = { ...props.fields, ...errors };
  const shared = { ...props, fields };

  // Screen readers and keyboard users land on the new step.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const go = (next: number) => {
    moved.current = true;
    setStep(next);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = stepErrors(step, props.form);
    if (props.usernameStatus?.tone === 'error' && step === 0) {
      missing.username = [props.usernameStatus.text];
    }
    setErrors(missing);
    if (Object.keys(missing).length) return;
    if (!last) return go(step + 1);
    const refused = await onCreate();
    const bad = STEPS.findIndex((s) => s.keys.some((k) => refused?.[k]));
    if (bad >= 0) go(bad);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <form
        onSubmit={submit}
        noValidate
        className="space-y-6 rounded-3xl bg-white p-6 dark:bg-neutral-900 sm:p-8"
      >
        <div>
          <p className="text-sm font-semibold text-coral-800 dark:text-coral-300">
            Passo {step + 1} de {STEPS.length}
          </p>
          <div
            role="progressbar"
            aria-label="Criação do perfil"
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-valuenow={step + 1}
            className="mt-2 flex gap-1.5"
          >
            {STEPS.map((s, i) => (
              <span
                key={s.title}
                className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-coral-700' : 'bg-neutral-200 dark:bg-neutral-700'}`}
              />
            ))}
          </div>
          <h2
            ref={heading}
            tabIndex={-1}
            className="mt-4 font-display text-2xl font-bold text-neutral-900 focus:outline-none dark:text-neutral-100"
          >
            {title}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            {hint}
          </p>
        </div>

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

        <div className="flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              className={SECONDARY}
              onClick={() => go(step - 1)}
            >
              Voltar
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className={`${PRIMARY} ${focusRing}`}
            disabled={busy}
            aria-busy={busy}
          >
            <BusyLabel busy={busy} busyText="Criando…">
              {last ? 'Criar perfil' : 'Continuar'}
            </BusyLabel>
          </button>
        </div>
      </form>
    </div>
  );
}
