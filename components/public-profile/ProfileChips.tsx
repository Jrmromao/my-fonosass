import {
  ageGroupLabel,
  modalityLabel,
  specialtyLabel,
} from '@/lib/public-profile/options';

/** Specialties, age groups and modalities as small tags (public pages). */
export function ProfileChips({
  specialties,
  ageGroups,
  modalities,
}: {
  specialties: string[];
  ageGroups?: string[];
  modalities: string[];
}) {
  const tag =
    'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold';
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Áreas de atendimento">
      {specialties.map((s) => (
        <li key={s} className={`${tag} bg-coral-50 text-coral-800`}>
          {specialtyLabel(s)}
        </li>
      ))}
      {ageGroups?.map((a) => (
        <li key={a} className={`${tag} bg-violet-50 text-violet-950`}>
          {ageGroupLabel(a)}
        </li>
      ))}
      {modalities.map((m) => (
        <li key={m} className={`${tag} bg-neutral-100 text-neutral-800`}>
          {modalityLabel(m)}
        </li>
      ))}
    </ul>
  );
}
