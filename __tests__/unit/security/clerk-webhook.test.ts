/**
 * @jest-environment node
 */
import { describe, expect, it } from '@jest/globals';
import { Webhook } from 'svix';
import {
  parseClerkWebhookEvent,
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
