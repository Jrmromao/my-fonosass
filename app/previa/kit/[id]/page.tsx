import { KitPublicView } from '@/components/kits/KitPublicView';
import { InertPreview } from '@/components/public-profile/InertPreview';
import { requireAdmin } from '@/lib/activities/approval';
import { isKitsEnabled } from '@/lib/features';
import { getKitPreview } from '@/lib/kits/service';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Prévia do kit',
  robots: { index: false, follow: false },
};

/** How colleagues will see a kit, published or not. Admins only. */
export default async function KitPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = z
    .string()
    .cuid()
    .safeParse((await params).id);
  if (!isKitsEnabled() || !id.success) notFound();
  // Anyone else gets a 404: the page says nothing about which drafts exist.
  const admin = await requireAdmin().catch(() => null);
  if (!admin) notFound();
  const kit = await getKitPreview(id.data);
  if (!kit) notFound();

  return (
    <KitPublicView kit={kit} full={false} preview banner={<InertPreview />} />
  );
}
