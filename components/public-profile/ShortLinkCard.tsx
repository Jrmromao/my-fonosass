'use client';

import { displayLink } from '@/lib/public-profile/shortLink';
import { Check, Copy, Download } from 'lucide-react';
import { useEffect, useState } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const BUTTON = `inline-flex h-11 items-center justify-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 ${focusRing}`;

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

  return (
    <div className={className}>
      <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-neutral-100">
        Seu link
      </h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
        Curto, para a bio do Instagram, o WhatsApp e materiais impressos.
      </p>
      <p className="mt-3 break-all rounded-xl bg-neutral-50 px-3 py-2 font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100">
        {shown}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={copy} className={BUTTON}>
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
      <p aria-live="polite" className="mt-2 min-h-5 text-sm text-neutral-700">
        {copied ? 'Link copiado!' : ''}
      </p>
      {qr && (
        <img
          src={qr}
          alt={`QR code do link ${shown}`}
          width={128}
          height={128}
          className="mt-1 h-32 w-32 rounded-lg border border-neutral-200"
        />
      )}
    </div>
  );
}
