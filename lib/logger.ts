import * as Sentry from '@sentry/nextjs';
import { scrubString } from '@/lib/monitoring/sentryScrub';

/**
 * Small server logger. Use it instead of console.* in app/, lib/ and services/
 * (see .kiro/rules.md, "Logging").
 *
 *   logger.error('contact', 'Failed to send', error, { subject: 'DUVIDA' });
 *   logger.warn('sitemap', 'Could not load resources');
 *   logger.info('migrate', 'Applied 2 migrations');
 *
 * - One line per entry: "[scope] message {context}", easy to grep in Vercel.
 * - LGPD: messages and string context values are scrubbed (emails, CPF,
 *   phones). Still, never pass names, emails, message bodies or tokens:
 *   pass ids and short codes.
 * - error() also reports to Sentry (caught errors don't reach it otherwise).
 *   Sentry is a no-op when it isn't configured (local, tests).
 * - debug() prints only outside production.
 */

export type LogContext = Record<
  string,
  string | number | boolean | null | undefined
>;

type Level = 'debug' | 'info' | 'warn' | 'error';

/** One line per entry: strip CR/LF so free text cannot forge log lines. */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ');
}

function scrubContext(context?: LogContext): LogContext | undefined {
  if (!context) return undefined;
  const out: LogContext = {};
  for (const [key, value] of Object.entries(context)) {
    out[key] =
      typeof value === 'string' ? oneLine(scrubString(value)) : value;
  }
  return out;
}

/** "Error: message" for logs; the stack goes to Sentry, not the log line. */
function describeError(error: unknown): string {
  if (error instanceof Error)
    return `${error.name}: ${oneLine(scrubString(error.message))}`;
  if (typeof error === 'string') return scrubString(error);
  return 'Unknown error';
}

function format(scope: string, message: string, context?: LogContext): string {
  const ctx = scrubContext(context);
  const tail =
    ctx && Object.keys(ctx).length > 0 ? ` ${JSON.stringify(ctx)}` : '';
  return `[${oneLine(scope)}] ${oneLine(scrubString(message))}${tail}`;
}

function write(level: Level, line: string) {
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug(scope: string, message: string, context?: LogContext) {
    if (process.env.NODE_ENV === 'production') return;
    write('debug', format(scope, message, context));
  },

  info(scope: string, message: string, context?: LogContext) {
    write('info', format(scope, message, context));
  },

  warn(scope: string, message: string, context?: LogContext) {
    write('warn', format(scope, message, context));
  },

  /** Logs and reports to Sentry. Pass the caught error as the third argument. */
  error(scope: string, message: string, error?: unknown, context?: LogContext) {
    const detail = error === undefined ? '' : ` (${describeError(error)})`;
    write('error', `${format(scope, message, context)}${detail}`);
    Sentry.captureException(error ?? new Error(message), {
      tags: { scope },
      extra: { message: scrubString(message), ...scrubContext(context) },
    });
  },
};
