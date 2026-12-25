// Clerk webhook signature verification and payload parsing.
// svix 2.x verify() only checks the signature (throws on failure) and returns
// undefined, so the event body is parsed separately here.

import type { WebhookEvent } from '@clerk/nextjs/server';
import { Webhook } from 'svix';

export type ClerkWebhookHeaders = Record<
  'svix-id' | 'svix-timestamp' | 'svix-signature',
  string
>;

/** Throws when the signature, timestamp or payload is invalid. */
export function verifyClerkWebhookSignature(
  payload: string,
  headers: ClerkWebhookHeaders,
  secret: string
): void {
  const webhook = new Webhook(secret);
  webhook.verify(payload, headers);
}

/** Parses the already verified body into a Clerk webhook event. */
export function parseClerkWebhookEvent(payload: string): WebhookEvent {
  const parsed: unknown = JSON.parse(payload);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('type' in parsed) ||
    typeof parsed.type !== 'string' ||
    !('data' in parsed) ||
    typeof parsed.data !== 'object' ||
    parsed.data === null
  ) {
    throw new Error('Invalid webhook payload');
  }
  return parsed as WebhookEvent;
}

type EmailCandidate = {
  id?: string | null;
  emailAddress?: string | null;
  email_address?: string | null;
  verification?: { status?: string | null } | null;
};

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/**
 * The primary e-mail only, and only when Clerk marks it verified (OWASP
 * 2026-12-25, M7). Never falls back to a secondary or unverified address.
 */
export function primaryVerifiedEmail(
  emails: EmailCandidate[] | null | undefined,
  primaryId: string | null | undefined
): string | null {
  const primary = primaryId
    ? (emails ?? []).find((address) => address.id === primaryId)
    : undefined;
  if (!primary || primary.verification?.status !== 'verified') return null;
  const email = primary.emailAddress ?? primary.email_address ?? null;
  return email && EMAIL_REGEX.test(email) ? email : null;
}
