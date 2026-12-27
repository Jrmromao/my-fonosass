'use client';

import { displayLink } from '@/lib/public-profile/shortLink';
import { Check, Copy, Download } from 'lucide-react';
import { useEffect, useState } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const BUTTON = `inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 ${focusRing}`;
const PRIMARY_BUTTON = `inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-coral-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-coral-800 ${focusRing}`;

/**
 * "Seu link" (docs/specs/encurtador-perfil, R4, R7): the short link with
 * copy and a QR code to download, for the profile and the clinic panels.
 */
export function ShortLinkCard({
  url,
  handle,
  className = '',
}: {
  /** https://almq.link/@handle */
  url: string;
  handle: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const shown = displayLink(url);

  useEffect(() => {
    let cancelled = false;
    // Loaded on demand: the QR library stays out of the panel bundle.
    void import('qrcode')
      .then((QRCode) =>
        QRCode.toDataURL(url, {
          errorCorrectionLevel: 'M',
          margin: 2,
          width: 1024,
        })
      )
      .then((data) => {
        if (!cancelled) setQr(data);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copie o seu link:', url);
    }
  };

  // "uat.almq.link/" and "@handle" on their own lines: a long handle never
  // breaks mid-word in the narrow sidebar.
  const at = shown.indexOf('/@');
  const domainPart = at >= 0 ? shown.slice(0, at + 1) : '';
  const handlePart = at >= 0 ? shown.slice(at + 1) : shown;

  return (
    <div className={className}>
      <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-neutral-100">
        Seu link
      </h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
        Para a bio do Instagram, o WhatsApp e materiais impressos.
      </p>

      <div className="mt-4 flex flex-col items-center rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-center dark:border-neutral-700 dark:bg-neutral-800">
        <div className="flex h-40 w-40 items-center justify-center rounded-xl bg-white p-2 shadow-sm">
          {qr ? (
            <img
              src={qr}
              alt={`QR code do link ${shown}`}
              width={144}
              height={144}
              className="h-36 w-36"
            />
          ) : (
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              Gerando QR code…
            </span>
          )}
        </div>
        <p className="mt-3 max-w-full text-sm leading-snug">
          {domainPart && (
            <span className="block text-neutral-500 dark:text-neutral-400">
              {domainPart}
            </span>
          )}
          <span className="block font-semibold text-neutral-900 [overflow-wrap:anywhere] dark:text-neutral-100">
            {handlePart}
          </span>
        </p>
      </div>

      <div className="mt-3 grid gap-2">
        <button type="button" onClick={copy} className={PRIMARY_BUTTON}>
          {copied ? (
            <Check className="h-4 w-4" aria-hidden />
          ) : (
            <Copy className="h-4 w-4" aria-hidden />
          )}
          Copiar link
        </button>
        {qr ? (
          <a href={qr} download={`qr-code-${handle}.png`} className={BUTTON}>
            <Download className="h-4 w-4" aria-hidden />
            Baixar QR code
          </a>
        ) : (
          <button type="button" disabled className={BUTTON}>
            <Download className="h-4 w-4" aria-hidden />
            Baixar QR code
          </button>
        )}
      </div>
      <p
        aria-live="polite"
        className="mt-2 min-h-5 text-center text-sm text-neutral-700 dark:text-neutral-200"
      >
        {copied ? 'Link copiado!' : ''}
      </p>
    </div>
  );
}
