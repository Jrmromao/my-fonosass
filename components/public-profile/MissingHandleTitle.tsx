'use client';

import { useEffect, useState } from 'react';

/** Only echo what looks like a handle: the URL is visitor-controlled text. */
const HANDLE_PATH = /^\/(?:@|fono\/)([a-z0-9._-]{1,40})\/?$/i;

/**
 * Title of the profile 404. The handle is read in the browser because
 * not-found pages receive no params.
 */
export function MissingHandleTitle() {
  const [handle, setHandle] = useState<string | null>(null);

  useEffect(() => {
    setHandle(HANDLE_PATH.exec(window.location.pathname)?.[1] ?? null);
  }, []);

  return (
    <h1 className="break-words font-display text-3xl font-bold text-violet-950 md:text-4xl">
      Não encontramos {handle ? `@${handle}` : 'este perfil'}
    </h1>
  );
}
