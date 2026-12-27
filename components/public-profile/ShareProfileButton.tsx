'use client';

import { Check, Share2 } from 'lucide-react';
import { useState } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/**
 * Share the profile link: the phone's share sheet when available (Instagram,
 * WhatsApp...), otherwise copies the link.
 */
export function ShareProfileButton({
  url,
  title,
  label = 'Compartilhar perfil',
  className = '',
}: {
  url: string;
  title: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copie o link do perfil:', url);
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-5 text-sm font-semibold text-neutral-900 dark:text-neutral-100 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800 ${focusRing} ${className}`}
    >
      {copied ? (
        <Check className="h-4 w-4" aria-hidden />
      ) : (
        <Share2 className="h-4 w-4" aria-hidden />
      )}
      <span aria-live="polite">{copied ? 'Link copiado' : label}</span>
    </button>
  );
}
