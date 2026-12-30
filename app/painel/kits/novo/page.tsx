import { KitPageLoader } from '@/components/kits/KitPageLoader';
import { isKitsEnabled } from '@/lib/features';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Novo kit' };

export default function NewKitPage() {
  if (!isKitsEnabled()) notFound();
  return <KitPageLoader id={null} />;
}
