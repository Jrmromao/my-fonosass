'use client';

import { ShareProfileButton } from '@/components/public-profile/ShareProfileButton';
import { fileNameFromDisposition } from '@/lib/files/filename';
import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const PRIMARY = `flex min-h-12 w-full items-center justify-center rounded-lg bg-coral-700 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-coral-800 disabled:opacity-60 ${focusRing}`;

/**
 * The one action of a kit page: create the account, or download what this
 * person has access to. Fixed to the bottom on phones (R5, R6).
 */
export function KitActions({
  slug,
  title,
  url,
  free,
  all,
  preview = false,
}: {
  slug: string;
  title: string;
  url: string;
  free: { id: string; name: string }[];
  /** Set when the signed-in person has full access. */
  all: { id: string; name: string }[] | null;
  /** The admin's preview: show what a visitor sees. */
  preview?: boolean;
}) {
  const auth = useAuth();
  const isSignedIn = preview ? false : auth.isSignedIn;
  const isLoaded = preview || auth.isLoaded;
  const params = useSearchParams();
  const fromSignUp = params.get('conta') === '1';
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSignedIn || !fromSignUp) return;
    void fetch(`/api/kits/${slug}/conta`, { method: 'POST' }).catch(() => null);
  }, [isSignedIn, fromSignUp, slug]);

  const signUp = `/cadastro?redirect_url=${encodeURIComponent(`/kit/${slug}?conta=1`)}`;
  const list = all ?? free;
  const count = list.length === 1 ? '1 atividade' : `${list.length} atividades`;

  /** The whole kit as one zip, counted once. */
  const download = async () => {
    setPreparing(true);
    setError(null);
    try {
      const res = await fetch(`/api/kits/${slug}/download`, { method: 'POST' });
      if (res.status === 403) {
        window.location.href = '/painel/assinar';
        return;
      }
      if (!res.ok) throw new Error();
      const href = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = href;
      link.download =
        fileNameFromDisposition(res.headers.get('content-disposition')) ??
        `${title}.zip`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch {
      setError('Não foi possível baixar. Tente de novo.');
    } finally {
      setPreparing(false);
    }
  };

  return (
    <div
      data-bottom-bar
      data-kit-bar={isSignedIn || undefined}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:static md:border-0 md:bg-transparent md:p-0"
    >
      {!isLoaded ? (
        <div className={`${PRIMARY} opacity-60`} aria-hidden />
      ) : !isSignedIn ? (
        <Link href={signUp} className={PRIMARY}>
          {free.length > 0
            ? `Criar conta grátis e baixar ${free.length === 1 ? '1 atividade' : `${free.length} atividades`}`
            : 'Criar conta grátis'}
        </Link>
      ) : list.length > 0 ? (
        <button
          type="button"
          className={PRIMARY}
          onClick={download}
          disabled={preparing}
        >
          {preparing ? 'Preparando...' : `Baixar ${count}`}
        </button>
      ) : (
        <Link href="/painel/assinar" className={PRIMARY}>
          Assinar para baixar o kit
        </Link>
      )}
      {error && (
        <p role="alert" className="mt-2 text-center text-sm text-coral-800">
          {error}
        </p>
      )}
      {/* A visitor gets one thing to do: create the account. */}
      {isSignedIn && (
        <div className="mt-2 flex justify-center">
          <ShareProfileButton
            url={url}
            title={title}
            label="Enviar para uma colega"
            className="h-10 border-0"
          />
        </div>
      )}
    </div>
  );
}
