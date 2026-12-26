import { ClinicPanel } from '@/components/clinics/ClinicPanel';
import { PageHeader } from '@/components/layout/PageHeader';
import { TONES } from '@/components/library/tones';
import { isClinicsEnabled } from '@/lib/features';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Minha clínica' };

/** Owner panel of the clinic (docs/specs/clinicas, R1–R4c). */
export default function ClinicPage() {
  if (!isClinicsEnabled()) notFound();
  return (
    <>
      <PageHeader
        band={TONES.sun.band}
        title="Minha clínica"
        description="Uma página da clínica com a equipe, e acesso ao Almanaque para as profissionais."
      />
      <ClinicPanel />
    </>
  );
}
