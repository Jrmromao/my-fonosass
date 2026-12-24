import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

// Regression: the Clerk webhook once logged a raw email address with
// console.error (LGPD). It must log through lib/logger (which scrubs PII) and
// never interpolate personal data into a message.

const source = readFileSync(
  join(process.cwd(), 'app/api/webhooks/clerk/route.ts'),
  'utf8'
);

describe('Clerk webhook logging', () => {
  it('should not use console.* (use lib/logger)', () => {
    expect(source).not.toMatch(/console\.(log|error|warn|info)/);
  });

  it('should not interpolate email or user ids into log messages', () => {
    const logCalls = source.match(/logger\.(warn|error|info)\([^;]*\);/g) ?? [];
    expect(logCalls.length).toBeGreaterThan(0);
    for (const call of logCalls) {
      expect(call).not.toMatch(/\$\{\s*(email|clerkUserId|userId)/);
    }
  });
});
