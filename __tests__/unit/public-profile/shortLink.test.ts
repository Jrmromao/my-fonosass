/**
 * Short link helpers (docs/specs/encurtador-perfil, R1-R3, R6).
 */
import {
  clickSource,
  displayLink,
  isLikelyBot,
  isShortDomainHost,
  normalizeReferrerHost,
  normalizeUtmSource,
  saoPauloDay,
  shortDomain,
  shortHandleUrl,
} from '@/lib/public-profile/shortLink';

afterEach(() => {
  delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
});

describe('short domain configuration (R6)', () => {
  it('should be off without the variable or with an empty one', () => {
    expect(shortDomain()).toBeNull();
    expect(shortHandleUrl('ana.souza')).toBeNull();
    expect(isShortDomainHost('almq.link')).toBe(false);
    process.env.NEXT_PUBLIC_SHORT_DOMAIN = '  ';
    expect(shortDomain()).toBeNull();
  });

  it('should normalize the configured value (case, protocol, trailing path)', () => {
    process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'https://ALMQ.link/';
    expect(shortDomain()).toBe('almq.link');
    expect(shortHandleUrl('ana.souza')).toBe('https://almq.link/@ana.souza');
    expect(shortHandleUrl('')).toBeNull();
  });

  it('should match the Host header in any case and ignoring the port (R2)', () => {
    process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'almq.link';
    expect(isShortDomainHost('almq.link')).toBe(true);
    expect(isShortDomainHost('ALMQ.LINK:443')).toBe(true);
    expect(isShortDomainHost('www.almanaquedafala.com.br')).toBe(false);
    expect(isShortDomainHost('evil-almq.link')).toBe(false);
    expect(isShortDomainHost('almq.link.evil.com')).toBe(false);
    expect(isShortDomainHost(null)).toBe(false);
  });
});

describe('click source (R3)', () => {
  it('should prefer utm_source, sanitized and capped at 40 characters', () => {
    expect(normalizeUtmSource(' Instagram_Bio! ')).toBe('instagram_bio');
    expect(normalizeUtmSource('a'.repeat(60))).toHaveLength(40);
    expect(normalizeUtmSource('<script>')).toBe('script');
    expect(clickSource('whatsapp', 'https://l.instagram.com/')).toBe(
      'whatsapp'
    );
  });

  it('should use the Referer host when utm_source is missing or empty after cleaning', () => {
    expect(clickSource(null, 'https://l.instagram.com/?u=x')).toBe(
      'instagram.com'
    );
    expect(clickSource('!!!', 'https://www.google.com/search?q=fono')).toBe(
      'google.com'
    );
    expect(clickSource(null, null)).toBe('');
  });

  it('should keep only the normalized host of the Referer', () => {
    expect(normalizeReferrerHost('https://lm.facebook.com/l.php?u=abc')).toBe(
      'facebook.com'
    );
    expect(normalizeReferrerHost('https://WWW.Example.com.br/a/b?c=d')).toBe(
      'example.com.br'
    );
    expect(normalizeReferrerHost('android-app://com.instagram.android/')).toBe(
      ''
    );
    expect(normalizeReferrerHost('not a url')).toBe('');
    expect(normalizeReferrerHost('')).toBe('');
  });
});

describe('isLikelyBot (R3)', () => {
  it.each([
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Facebot',
    'WhatsApp/2.23.20.0 A',
    'TelegramBot (like TwitterBot)',
    'Slackbot-LinkExpanding 1.0',
    'Mozilla/5.0 (compatible; Discordbot/2.0)',
    'Twitterbot/1.0',
    'LinkedInBot/1.0',
    'Mozilla/5.0 (compatible; Googlebot/2.1)',
    'Mozilla/5.0 (compatible; bingbot/2.0)',
    'Mozilla/5.0 (Macintosh) Applebot/0.1',
  ])('should flag the preview robot %s', (ua) => {
    expect(isLikelyBot(ua)).toBe(true);
  });

  it.each([
    'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 312.0.0.0',
    'Mozilla/5.0 (Linux; Android 14) [FBAN/EMA;FBLC/pt_BR;FBAV/400.0.0]',
    'Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36',
  ])('should count people, including in-app browsers: %s', (ua) => {
    expect(isLikelyBot(ua)).toBe(false);
  });

  it('should count a request without user-agent', () => {
    expect(isLikelyBot(null)).toBe(false);
  });
});

describe('saoPauloDay', () => {
  it('should use the São Paulo calendar day, not UTC', () => {
    // 01:30 UTC on the 25th is still the 24th in São Paulo (UTC-3).
    expect(saoPauloDay(new Date('2026-12-25T01:30:00Z'))).toBe('2026-12-24');
    expect(saoPauloDay(new Date('2026-12-25T03:00:00Z'))).toBe('2026-12-25');
  });
});

describe('displayLink', () => {
  it('should drop protocol, www and trailing slash', () => {
    expect(displayLink('https://almq.link/@ana/')).toBe('almq.link/@ana');
    expect(displayLink('https://www.almanaquedafala.com.br/@ana')).toBe(
      'almanaquedafala.com.br/@ana'
    );
  });
});
