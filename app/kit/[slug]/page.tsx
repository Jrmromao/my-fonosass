import { prisma } from '@/app/db';
import { hasActiveSubscription } from '@/lib/access';
import { KitPublicView } from '@/components/kits/KitPublicView';
import { isKitsEnabled } from '@/lib/features';
import { kitSlugSchema } from '@/lib/kits/schema';
import { countKit, getPublicKit } from '@/lib/kits/service';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { isLikelyBot } from '@/lib/public-profile/shortLink';
import { rateLimiters } from '@/lib/security/rateLimiter';
import { auth } from '@clerk/nextjs/server';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { after, NextRequest } from 'next/server';
import { cache } from 'react';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
}

const load = cache(async (raw: string) => {
  const slug = kitSlugSchema.safeParse(raw);
  if (!isKitsEnabled() || !slug.success) return null;
  return getPublicKit(slug.data);
});

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const kit = await load((await params).slug);
  if (!kit) return { title: 'Kit não encontrado' };
  const description = `${kit.activities.length} atividades montadas por ${kit.author.name}.`;
  return {
    title: kit.title,
    description,
    alternates: { canonical: `/kit/${kit.slug}` },
    openGraph: {
      title: kit.title,
      description,
      url: `${SITE_URL}/kit/${kit.slug}`,
      type: 'website',
    },
  };
}

/** Activities this person may download, when she has full access. */
async function fullAccess(clerkUserId: string | null) {
  if (!clerkUserId) return { full: false, admin: false };
  const user = await prisma.user.findUnique({
    where: { clerkUserId },
    select: { id: true, role: true },
  });
  if (!user) return { full: false, admin: false };
  const admin = user.role === 'ADMIN';
  return { full: admin || (await hasActiveSubscription(user.id)), admin };
}

/** One visit, unless it is a preview robot or our own team. */
async function countVisit(slug: string, admin: boolean) {
  const incoming = await headers();
  if (admin || isLikelyBot(incoming.get('user-agent'))) return;
  const request = new NextRequest(`${SITE_URL}/kit/${slug}`, {
    headers: new Headers(incoming),
  });
  after(async () => {
    const limit = await rateLimiters.shortLinkClick.checkAsync(request);
    if (limit.success) await countKit(slug, 'views');
  });
}

export default async function KitPage({
  params,
  searchParams,
}: PageProps & { searchParams?: Promise<{ origem?: string }> }) {
  const kit = await load((await params).slug);
  if (!kit) notFound();
  const { userId } = await auth();
  const { full, admin } = await fullAccess(userId);
  // Opening it from the library is not a visit through the shared link.
  if ((await searchParams)?.origem !== 'biblioteca') {
    await countVisit(kit.slug, admin);
  }

  return <KitPublicView kit={kit} full={full} />;
}
