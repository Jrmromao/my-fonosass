import {
  ageGroupLabel,
  modalityLabel,
  specialtyLabel,
} from '@/lib/public-profile/options';

const tag =
  'inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold';
const TONE = {
  specialty:
    'bg-coral-50 dark:bg-coral-900/30 text-coral-800 dark:text-coral-300',
  age: 'bg-violet-50 dark:bg-violet-900/50 text-violet-950 dark:text-violet-100',
  modality:
    'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100',
} as const;

function Tags({
  values,
  label,
  tone,
}: {
  values: string[];
  label: (v: string) => string;
  tone: string;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {values.map((v) => (
        <li key={v} className={`${tag} ${tone}`}>
          {label(v)}
        </li>
      ))}
    </ul>
  );
}

/**
 * Specialties, age groups and modalities. `grouped` shows each list under
 * its own label (profile page); otherwise a compact single row (city cards).
 */
export function ProfileChips({
  specialties,
  ageGroups = [],
  modalities,
  grouped = false,
}: {
  specialties: string[];
  ageGroups?: string[];
  modalities: string[];
  grouped?: boolean;
}) {
  if (!grouped) {
    return (
      <ul
        className="flex flex-wrap gap-2"
        aria-label="Áreas e formas de atendimento"
      >
        {specialties.map((s) => (
          <li key={s} className={`${tag} text-xs ${TONE.specialty}`}>
            {specialtyLabel(s)}
          </li>
        ))}
        {modalities.map((m) => (
          <li key={m} className={`${tag} text-xs ${TONE.modality}`}>
            {modalityLabel(m)}
          </li>
        ))}
      </ul>
    );
  }

  const groups = [
    {
      title: 'Áreas',
      values: specialties,
      label: specialtyLabel,
      tone: TONE.specialty,
    },
    {
      title: 'Idades',
      values: ageGroups,
      label: ageGroupLabel,
      tone: TONE.age,
    },
    {
      title: 'Como atende',
      values: modalities,
      label: modalityLabel,
      tone: TONE.modality,
    },
  ].filter((g) => g.values.length > 0);

  return (
    <dl className="space-y-5">
      {groups.map((g) => (
        <div key={g.title}>
          <dt className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-300">
            {g.title}
          </dt>
          <dd>
            <Tags values={g.values} label={g.label} tone={g.tone} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
