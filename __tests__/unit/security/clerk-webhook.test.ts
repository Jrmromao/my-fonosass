/**
 * @jest-environment node
 */
import { describe, expect, it } from '@jest/globals';
import { Webhook } from 'svix';
import {
  parseClerkWebhookEvent,
  primaryVerifiedEmail,
  verifyClerkWebhookSignature,
  type ClerkWebhookHeaders,
} from '@/lib/security/clerkWebhook';

// Regression: svix 2.x Webhook.verify() only validates the signature and
// returns undefined, so the route verifies and parses the raw body separately.

const secret = `whsec_${Buffer.from('test-secret-test-secret').toString('base64')}`;
const body = JSON.stringify({
  type: 'user.created',
  data: { id: 'user_123' },
});

function signedHeaders(
  payload: string,
  signingSecret: string = secret
): ClerkWebhookHeaders {
  const webhook = new Webhook(signingSecret);
  const id = 'msg_1';
  const timestamp = new Date();
  return {
    'svix-id': id,
    'svix-timestamp': Math.floor(timestamp.getTime() / 1000).toString(),
    'svix-signature': webhook.sign(id, timestamp, payload),
  };
}

describe('Clerk webhook verification (svix 2)', () => {
  it('accepts a valid signature and parses the event body', () => {
    const headers = signedHeaders(body);

    expect(() =>
      verifyClerkWebhookSignature(body, headers, secret)
    ).not.toThrow();
    expect(parseClerkWebhookEvent(body)).toEqual({
      type: 'user.created',
      data: { id: 'user_123' },
    });
  });

  it('rejects tampered payloads and wrong secrets', () => {
    const headers = signedHeaders(body);

    expect(() =>
      verifyClerkWebhookSignature(`${body} `, headers, secret)
    ).toThrow();
    expect(() =>
      verifyClerkWebhookSignature(body, headers, `${secret}wrong`)
    ).toThrow();
  });

  it('rejects payloads that are not Clerk webhook events', () => {
    expect(() => parseClerkWebhookEvent('not json')).toThrow();
    expect(() => parseClerkWebhookEvent('null')).toThrow();
    expect(() => parseClerkWebhookEvent('[]')).toThrow();
    expect(() => parseClerkWebhookEvent('{"type":"user.created"}')).toThrow();
    expect(() => parseClerkWebhookEvent('{"type":1,"data":{}}')).toThrow();
  });
});

describe('primaryVerifiedEmail (OWASP 2026-12-25, M7)', () => {
  const webhookEmails = [
    {
      id: 'id_secondary',
      email_address: 'secundario@example.com',
      verification: { status: 'verified' },
    },
    {
      id: 'id_primary',
      email_address: 'principal@example.com',
      verification: { status: 'verified' },
    },
  ];

  it('picks the primary address, not the first array element (snake_case webhook)', () => {
    expect(primaryVerifiedEmail(webhookEmails, 'id_primary')).toBe(
      'principal@example.com'
    );
  });

  it('supports the Clerk SDK shape (camelCase)', () => {
    expect(
      primaryVerifiedEmail(
        [
          {
            id: 'id_a',
            emailAddress: 'nao-primario@example.com',
            verification: { status: 'verified' },
          },
          {
            id: 'id_b',
            emailAddress: 'primario@example.com',
            verification: { status: 'verified' },
          },
        ],
        'id_b'
      )
    ).toBe('primario@example.com');
  });

  it('returns null when the primary address is not verified', () => {
    expect(
      primaryVerifiedEmail(
        [
          {
            id: 'id_primary',
            email_address: 'principal@example.com',
            verification: { status: 'unverified' },
          },
          {
            id: 'id_other',
            email_address: 'outro@example.com',
            verification: { status: 'verified' },
          },
        ],
        'id_primary'
      )
    ).toBeNull();
  });

  it('returns null when the primary id is missing or unknown', () => {
    expect(primaryVerifiedEmail(webhookEmails, null)).toBeNull();
    expect(primaryVerifiedEmail(webhookEmails, 'id_unknown')).toBeNull();
    expect(primaryVerifiedEmail(undefined, 'id_primary')).toBeNull();
  });

  it('returns null for an invalid e-mail', () => {
    expect(
      primaryVerifiedEmail(
        [
          {
            id: 'id_primary',
            email_address: 'not-an-email',
            verification: { status: 'verified' },
          },
        ],
        'id_primary'
      )
    ).toBeNull();
  });
});
