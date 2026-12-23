'use client';

import { LIBRARY_PATH } from '@/lib/libraryUrl';
import { publicPathForLibrarySlug } from '@/lib/publicTopics';
import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';

/**
 * Landing-page library tile link. Signed-in users go straight to the topic
 * page in the dashboard. Visitors (and crawlers, since the server renders the
 * signed-out state) go to the public topic page (/atividades/...), which
 * shows the activities and links to sign-up. Topics without a public page
 * (e.g. legacy codes) still go to sign-up.
 */
export default function LibraryTileLink({
  slug,
  className,
  children,
}: {
  slug: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { isSignedIn } = useAuth();
  const topicPath = `${LIBRARY_PATH}/${slug}`;
  const href = isSignedIn
    ? topicPath
    : (publicPathForLibrarySlug(slug) ??
      `/cadastro?redirect_url=${encodeURIComponent(topicPath)}`);
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
