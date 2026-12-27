'use client';

import { SetupShell } from '@/components/panel/SetupShell';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import { useState } from 'react';
import { type ClinicFieldsProps, ClinicSectionFields } from './ClinicFields';
import { type FormState, type Section, sectionOf } from './clinicForm';

/**
 * Registering a clinic in three steps, asking only what is required. Saved
 * once, at the end; everything else is completed afterwards.
 */

type Errors = Record<string, string[] | undefined>;

const STEPS: {
  section: Section;
  title: string;
  hint: string;
  required: (keyof FormState)[];
}[] = [
  {
    section: 'identidade',
    title: 'Sobre a clínica',
    hint: 'O nome e o endereço da página na internet.',
    required: ['name', 'handle', 'cnpj'],
  },
  {
    section: 'endereco',
    title: 'Onde fica',
    hint: 'Os pais encontram a clínica pela cidade.',
    required: ['cep', 'uf', 'cityIbgeCode', 'neighborhood', 'street', 'number'],
  },
  {
    section: 'contato',
    title: 'Como falar com vocês',
    hint: 'O botão da página abre uma conversa neste número.',
    required: ['whatsapp'],
  },
];

export function ClinicSetup({
  busy,
  onCreate,
  ...props
}: ClinicFieldsProps & {
  busy: boolean;
  /** Saves; returns the server's field errors, if any. */
  onCreate: () => Promise<Errors | null | undefined>;
}) {
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const { section, title, hint, required } = STEPS[step];
  const last = step === STEPS.length - 1;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing: Errors = {};
    for (const key of required) {
      if (!String(props.form[key]).trim()) missing[key] = ['Preencha.'];
    }
    const problem = handleProblem(normalizeHandle(props.form.handle));
    if (section === 'identidade' && problem) missing.handle = [problem];
    setErrors(missing);
    if (Object.keys(missing).length) return;
    if (!last) return setStep(step + 1);
    const refused = await onCreate();
    const bad = STEPS.findIndex((s) =>
      Object.keys(refused ?? {}).some((k) => sectionOf(k) === s.section)
    );
    if (bad >= 0) setStep(bad);
  };

  return (
    <SetupShell
      label="Cadastro da clínica"
      step={step}
      total={STEPS.length}
      title={title}
      hint={hint}
      busy={busy}
      submitText={last ? 'Cadastrar clínica' : 'Continuar'}
      onSubmit={submit}
      onBack={() => setStep(step - 1)}
    >
      <ClinicSectionFields
        {...props}
        fields={{ ...props.fields, ...errors }}
        section={section}
      />
    </SetupShell>
  );
}
