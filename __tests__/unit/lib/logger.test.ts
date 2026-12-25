/**
 * @jest-environment node
 */
import * as Sentry from '@sentry/nextjs';
import { logger } from '@/lib/logger';

jest.mock('@sentry/nextjs', () => ({ captureException: jest.fn() }));

const captureException = Sentry.captureException as jest.Mock;

describe('logger', () => {
  let error: jest.SpyInstance;
  let warn: jest.SpyInstance;
  let log: jest.SpyInstance;

  // The global setup already replaces console.* with mocks; spy on them and
  // clear the calls between tests.
  beforeEach(() => {
    error = jest.spyOn(console, 'error').mockImplementation(() => {});
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
    error.mockClear();
    warn.mockClear();
    log.mockClear();
    captureException.mockClear();
  });

  it('writes one scoped line with the context', () => {
    logger.info('sitemap', 'Built', { urls: 19 });
    expect(log).toHaveBeenCalledWith('[sitemap] Built {"urls":19}');
  });

  it('routes warn and error to the matching console method', () => {
    logger.warn('blog', 'Slow');
    logger.error('blog', 'Failed');
    expect(warn).toHaveBeenCalledWith('[blog] Slow');
    expect(error).toHaveBeenCalledWith('[blog] Failed');
  });

  it('scrubs emails, CPF and phones from messages and context (LGPD)', () => {
    logger.warn('contact', 'From ana@example.com', {
      cpf: '123.456.789-09',
      phone: '(11) 99999-9999',
      count: 2,
    });
    const line = warn.mock.calls[0][0] as string;
    expect(line).not.toMatch(/ana@example\.com|123\.456\.789-09|99999-9999/);
    expect(line).toContain('[email]');
    expect(line).toContain('[cpf]');
    expect(line).toContain('[phone]');
    expect(line).toContain('"count":2');
  });

  it('reports errors to Sentry with the scope, without PII', () => {
    const failure = new Error('SMTP rejected ana@example.com');
    logger.error('contact', 'Failed to send', failure, { subject: 'DUVIDA' });

    expect(error.mock.calls[0][0]).toBe(
      '[contact] Failed to send {"subject":"DUVIDA"} (Error: SMTP rejected [email])'
    );
    expect(captureException).toHaveBeenCalledWith(failure, {
      tags: { scope: 'contact' },
      extra: { message: 'Failed to send', subject: 'DUVIDA' },
    });
  });

  it('reports a synthetic error when none is passed', () => {
    logger.error('cron', 'Job skipped');
    expect(captureException.mock.calls[0][0]).toBeInstanceOf(Error);
    expect((captureException.mock.calls[0][0] as Error).message).toBe(
      'Job skipped'
    );
  });

  it('does not report warnings or info to Sentry', () => {
    logger.warn('x', 'a');
    logger.info('x', 'b');
    expect(captureException).not.toHaveBeenCalled();
  });

  it('prints debug only outside production', () => {
    const env = process.env as Record<string, string | undefined>;
    const original = env.NODE_ENV;
    env.NODE_ENV = 'production';
    logger.debug('x', 'hidden');
    expect(log).not.toHaveBeenCalled();
    env.NODE_ENV = 'test';
    logger.debug('x', 'shown');
    expect(log).toHaveBeenCalledWith('[x] shown');
    env.NODE_ENV = original;
  });
});

describe('logger one-line output (OWASP 2026-12-25, L8)', () => {
  it('strips CR/LF from scope, message and context', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    warn.mockClear();
    logger.warn('scope\nforged', 'message\r\nfake line', { k: 'v\nw' });
    const line = warn.mock.calls[0]?.[0] as string;
    expect(line).not.toMatch(/[\r\n]/);
    expect(line).toContain('[scope forged] message fake line');
    warn.mockRestore();
  });
});
