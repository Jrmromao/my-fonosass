'use client';

import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';

/**
 * Call to action on the public topic pages. Signed-in users go straight to
 * the topic in the library; visitors sign up and land there afterwards.
 * Server-rendered HTML uses the visitor link.
 */
export default function LibraryCtaLink({
  libraryPath,
  className,
  signedInLabel,
  visitorLabel,
}: {
  libraryPath: string;
  className?: string;
  signedInLabel: string;
  visitorLabel: string;
}) {
  const { isSignedIn } = useAuth();
  return (
    <Link
      href={
        isSignedIn
          ? libraryPath
          : `/cadastro?redirect_url=${encodeURIComponent(libraryPath)}`
      }
      className={className}
    >
      {isSignedIn ? signedInLabel : visitorLabel}
    </Link>
  );
}
