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
