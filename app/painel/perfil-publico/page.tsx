import { MyClinics } from '@/components/clinics/MyClinics';
import { PageHeader } from '@/components/layout/PageHeader';
import { TONES } from '@/components/library/tones';
import { PublicProfileForm } from '@/components/public-profile/PublicProfileForm';
import { isClinicsEnabled, isPublicProfileEnabled } from '@/lib/features';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Perfil público' };

export default function PublicProfilePage() {
  if (!isPublicProfileEnabled()) notFound();
  return (
    <>
      <PageHeader
        band={TONES.sun.band}
        title="Perfil público"
        description="Uma página para pais e responsáveis encontrarem você e falarem pelo WhatsApp."
      />
      {/* Invitations and clinics (docs/specs/clinicas); also for non-subscribers. */}
      {isClinicsEnabled() && <MyClinics />}
      <PublicProfileForm />
    </>
  );
}
