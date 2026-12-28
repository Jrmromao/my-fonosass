import { MyClinics } from '@/components/clinics/MyClinics';
import { PublicProfileForm } from '@/components/public-profile/PublicProfileForm';
import { isClinicsEnabled, isPublicProfileEnabled } from '@/lib/features';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Perfil público' };

export default function PublicProfilePage() {
  if (!isPublicProfileEnabled()) notFound();
  return (
    // Invitations and clinics (docs/specs/clinicas); also for non-subscribers.
    <PublicProfileForm>{isClinicsEnabled() && <MyClinics />}</PublicProfileForm>
  );
}
