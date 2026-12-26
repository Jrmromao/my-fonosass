/**
 * Social links of the public profile. Safe for client code.
 *
 * Instagram: only the username is stored and the URL is built here, so a
 * profile can never link to an arbitrary page under the Instagram label.
 * Website: https only, no IPs, no credentials, no link shorteners.
 *
 * SEO: every outbound link uses OUTBOUND_REL (nofollow + ugc), so the site
 * passes no ranking to them; they are also left out of the JSON-LD.
 */
export const OUTBOUND_REL = 'nofollow ugc noopener noreferrer';

const INSTAGRAM_RESERVED = new Set([
  'p',
  'reel',
  'reels',
  'explore',
  'stories',
  'accounts',
  'tv',
]);

/**
 * "@ana.fono", "ana.fono", "instagram.com/ana.fono" or the full URL
 * (with query or trailing slash) -> "ana.fono". Null when invalid.
 */
export function normalizeInstagram(input: string): string | null {
  let value = input.trim();
  const url = /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^/?#]+)/i.exec(
    value
  );
  if (url) value = url[1];
  value = value.replace(/^@+/, '').toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(value)) return null;
  if (value.startsWith('.') || value.endsWith('.') || value.includes('..'))
    return null;
  if (INSTAGRAM_RESERVED.has(value)) return null;
  return value;
}

export function instagramUrl(handle: string): string {
  return `https://www.instagram.com/${handle}/`;
}

const SHORTENERS = new Set([
  'bit.ly',
  'tinyurl.com',
  'goo.gl',
  'ow.ly',
  't.co',
  'is.gd',
  'buff.ly',
  'rebrand.ly',
  'cutt.ly',
  'shorturl.at',
  'encurtador.com.br',
  'tiny.cc',
]);

/** Pasted website -> normalized https URL, or null with a pt-BR reason. */
export function normalizeWebsite(
  input: string
): { url: string } | { error: string } {
  let value = input.trim();
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1]?.toLowerCase();
  if (
    scheme &&
    scheme !== 'http' &&
    scheme !== 'https' &&
    value.includes('://')
  ) {
    return { error: 'Use um endereço que comece com https://.' };
  }
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return {
      error: 'Informe um endereço válido, por exemplo www.seusite.com.br.',
    };
  }
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:')
    return { error: 'Use um endereço que comece com https://.' };
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (url.username || url.password)
    return { error: 'Informe um endereço válido.' };
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':')) {
    return {
      error: 'Informe um endereço válido, por exemplo www.seusite.com.br.',
    };
  }
  if (SHORTENERS.has(host))
    return { error: 'Use o endereço completo do site, não um link encurtado.' };
  if (host === 'instagram.com')
    return { error: 'Coloque o Instagram no campo de Instagram.' };
  if (host === 'wa.me' || host.endsWith('whatsapp.com')) {
    return { error: 'O WhatsApp já tem um campo próprio.' };
  }
  url.hash = '';
  const out = url.toString().replace(/\/$/, '');
  if (out.length > 200)
    return { error: 'O endereço pode ter até 200 caracteres.' };
  return { url: out };
}

/** "https://www.fonoana.com.br/inicio" -> "fonoana.com.br" (for display). */
export function websiteLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
