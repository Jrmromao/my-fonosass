'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import {
  clearAnalyticsCookies,
  useAnalyticsConsent,
} from '@/lib/cookieConsent';
import { Suspense, useEffect, type JSX } from 'react';

interface GoogleAnalyticsProps {
  GA_MEASUREMENT_ID: string;
}

// Extend Window interface to include gtag
declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

// gtag('config') must run once per page load, as the old inline script did
// (next/script ran it once per id), even if consent is toggled.
const initializedIds = new Set<string>();

/**
 * The gtag bootstrap, run from the app bundle instead of an inline <script>.
 * Signed-in pages use a nonce CSP with no 'unsafe-inline'; an inline script
 * injected on the client carries no nonce, so the browser blocked it there
 * (security.csp_violation, script-src-elem "inline" on /dashboard).
 */
function initGtag(measurementId: string) {
  if (initializedIds.has(measurementId)) return;
  initializedIds.add(measurementId);

  window.dataLayer = window.dataLayer || [];
  // gtag.js expects the `arguments` object itself, not an array copy.
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', measurementId, {
    cookie_domain: window.location.hostname,
    cookie_flags:
      window.location.protocol === 'https:'
        ? 'SameSite=None;Secure'
        : 'SameSite=Lax',
  });
}

function GoogleAnalyticsInner({
  GA_MEASUREMENT_ID,
}: GoogleAnalyticsProps): JSX.Element {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    initGtag(GA_MEASUREMENT_ID);
  }, [GA_MEASUREMENT_ID]);

  useEffect(() => {
    const url = pathname + searchParams.toString();

    // Push to dataLayer
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: 'pageview',
      page: url,
    });
  }, [pathname, searchParams]);

  return (
    <Script
      src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
      strategy="afterInteractive"
    />
  );
}

/**
 * Loads Google Analytics only after the visitor accepts it. If the choice is
 * withdrawn later, GA is switched off for this page and its cookies removed.
 */
export default function GoogleAnalytics({
  GA_MEASUREMENT_ID,
}: GoogleAnalyticsProps): JSX.Element | null {
  const consent = useAnalyticsConsent();
  const granted = consent === 'granted';

  useEffect(() => {
    if (consent === 'loading') return;
    // Official opt-out switch: stops hits from a gtag that is already loaded.
    (window as unknown as Record<string, boolean>)[
      `ga-disable-${GA_MEASUREMENT_ID}`
    ] = !granted;
    if (!granted) clearAnalyticsCookies();
  }, [consent, granted, GA_MEASUREMENT_ID]);

  if (!granted) return null;

  return (
    <Suspense fallback={null}>
      <GoogleAnalyticsInner GA_MEASUREMENT_ID={GA_MEASUREMENT_ID} />
    </Suspense>
  );
}
