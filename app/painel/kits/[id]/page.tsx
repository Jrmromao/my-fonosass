import { KitPageLoader } from '@/components/kits/KitPageLoader';
import { isKitsEnabled } from '@/lib/features';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Kit' };

export default async function KitEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!isKitsEnabled()) notFound();
  return <KitPageLoader id={(await params).id} />;
}
