import { ClinicPanel } from '@/components/clinics/ClinicPanel';
import { isClinicsEnabled } from '@/lib/features';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Minha clínica' };

/** Owner panel of the clinic (docs/specs/clinicas, R1–R4c). */
export default function ClinicPage() {
  if (!isClinicsEnabled()) notFound();
  return <ClinicPanel />;
}
