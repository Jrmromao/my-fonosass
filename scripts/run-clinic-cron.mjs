#!/usr/bin/env node
/**
 * Run the daily clinic job (docs/specs/clinicas, D4c) by hand. Vercel only
 * runs crons on production, so on UAT call it with this script:
 *
 *   CRON_SECRET=... node scripts/run-clinic-cron.mjs [base-url]
 *
 * base-url defaults to https://uat.almanaquedafala.com.br.
 */
const base = (process.argv[2] || 'https://uat.almanaquedafala.com.br').replace(
  /\/+$/,
  ''
);
const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error('Set CRON_SECRET (the same value as in Vercel).');
  process.exit(1);
}
if (/www\.almanaquedafala\.com\.br|^https:\/\/almanaquedafala\.com\.br/.test(base)) {
  console.error('Refusing to run against production from a script.');
  process.exit(1);
}

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 60_000);
try {
  const res = await fetch(`${base}/api/cron/clinic-access`, {
    headers: { Authorization: `Bearer ${secret}` },
    signal: controller.signal,
  });
  console.log(res.status, await res.text());
  process.exit(res.ok ? 0 : 1);
} catch (error) {
  console.error('Request failed:', error instanceof Error ? error.message : error);
  process.exit(1);
} finally {
  clearTimeout(timer);
}
