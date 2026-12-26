/**
 * Short link of a profile or clinic (docs/specs/encurtador-perfil, D6):
 * https://<NEXT_PUBLIC_SHORT_DOMAIN>/@<handle>. Client-safe and edge-safe
 * (used by the middleware, the panels and the public pages). With no domain
 * configured every helper turns the feature off (R6).
 */

/** The short domain host (e.g. "almq.link"), or null when not configured. */
export function shortDomain(): string | null {
  // Written out in full so Next.js inlines it in client bundles.
  const raw = process.env.NEXT_PUBLIC_SHORT_DOMAIN ?? '';
  const host = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  return host || null;
}

/** https://<domain>/@<handle>, or null without a short domain. */
export function shortHandleUrl(handle: string): string | null {
  const domain = shortDomain();
  return domain && handle ? `https://${domain}/@${handle}` : null;
}

/** Whether a Host header is the short domain (any case, port ignored). */
export function isShortDomainHost(host: string | null | undefined): boolean {
  const domain = shortDomain();
  if (!domain || !host) return false;
  return host.trim().toLowerCase().replace(/:\d+$/, '') === domain;
}

/** Hosts that are really the same network as another (link wrappers). */
const SOURCE_ALIASES: Record<string, string> = {
  'l.instagram.com': 'instagram.com',
  'lm.instagram.com': 'instagram.com',
  'm.instagram.com': 'instagram.com',
  'l.facebook.com': 'facebook.com',
  'lm.facebook.com': 'facebook.com',
  'm.facebook.com': 'facebook.com',
  'web.whatsapp.com': 'whatsapp.com',
  't.co': 'twitter.com',
};

/** Host of a Referer, lowercase, without "www." and with aliases; "" if none. */
export function normalizeReferrerHost(
  referer: string | null | undefined
): string {
  if (!referer) return '';
  let host: string;
  try {
    const url = new URL(referer);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    host = url.hostname.toLowerCase();
  } catch {
    return '';
  }
  host = host.replace(/^www\./, '');
  host = SOURCE_ALIASES[host] ?? host;
  return host.slice(0, 100);
}

/** utm_source as stored: lowercase, only a-z0-9._-, up to 40 characters. */
export function normalizeUtmSource(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 40);
}

/** Where a click came from (R3): utm_source, then the Referer host, else "". */
export function clickSource(
  utmSource: string | null | undefined,
  referer: string | null | undefined
): string {
  return normalizeUtmSource(utmSource) || normalizeReferrerHost(referer);
}

/**
 * Link-preview robots, by name (R3). They fetch the link to build a card and
 * would inflate the count. The Instagram and Facebook in-app browsers
 * ("Instagram", "FBAN", "FBAV") are people and are NOT in this list.
 */
const PREVIEW_BOTS =
  /facebookexternalhit|facebot|whatsapp|telegrambot|slackbot|discordbot|twitterbot|linkedinbot|googlebot|bingbot|applebot/i;

export function isLikelyBot(userAgent: string | null | undefined): boolean {
  return !!userAgent && PREVIEW_BOTS.test(userAgent);
}

/** Calendar day in America/Sao_Paulo, as YYYY-MM-DD. */
export function saoPauloDay(date: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** "https://almq.link/@ana" -> "almq.link/@ana" (for display and print). */
export function displayLink(url: string): string {
  return url
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}
