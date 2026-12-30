import { KitsPage } from '@/components/kits/KitsPage';
import { isKitsEnabled } from '@/lib/features';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Kits' };

export default function Page() {
  if (!isKitsEnabled()) notFound();
  return <KitsPage />;
}
