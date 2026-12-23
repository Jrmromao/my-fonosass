import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Captura de e-mail (app/api/leads/route.ts) com double opt-in: formato padrão
// de resposta, rate limit, validação Zod, honeypot, envio do e-mail de
// confirmação e nenhum dado pessoal nos logs.

jest.mock('next/server', () => ({
  NextResponse: {
    json: (data: unknown, init?: { status?: number; headers?: HeadersInit }) =>
      new Response(JSON.stringify(data), {
        status: init?.status ?? 200,
        headers: init?.headers,
      }),
  },
}));

const mockCheck = jest.fn(async () => ({ success: true }));
jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: { leadCapture: { checkAsync: () => mockCheck() } },
}));

const mockToken = 'a'.repeat(48);
const mockSavePending = jest.fn(async (_input: unknown) => undefined);
const mockDeletePending = jest.fn(async (_token: string) => undefined);
jest.mock('@/lib/leads/leadStore', () => ({
  createLeadToken: () => mockToken,
  savePendingLead: (input: unknown) => mockSavePending(input),
  deletePendingLead: (token: string) => mockDeletePending(token),
}));

const mockSendConfirmation = jest.fn(async (_input: unknown) => undefined);
jest.mock('@/services/emailService', () => ({
  EmailService: {
    sendLeadConfirmation: (input: unknown) => mockSendConfirmation(input),
  },
}));

const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    error: (...args: unknown[]) => mockLogError(...args),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const VALID = {
  email: 'Ana@Example.com',
  source: 'roleta',
  phoneme: 's',
};

const post = async (body: unknown) => {
  const { POST } = await import('@/app/api/leads/route');
  return POST(
    new Request('http://localhost/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }) as never
  );
};

describe('POST /api/leads', () => {
  const originalResendKey = process.env.RESEND_API_KEY;
  const originalVercelEnv = process.env.VERCEL_ENV;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.RESEND_API_KEY = 're_test_key';
    delete process.env.VERCEL_ENV;
    mockCheck.mockResolvedValue({ success: true });
    mockSavePending.mockResolvedValue(undefined);
    mockDeletePending.mockResolvedValue(undefined);
    mockSendConfirmation.mockResolvedValue(undefined);
  });

  afterAll(() => {
    if (originalResendKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalResendKey;
    if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = originalVercelEnv;
  });

  it('stores a pending normalized lead and sends the confirmation e-mail', async () => {
    const res = await post(VALID);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ success: true });
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');

    expect(mockSavePending).toHaveBeenCalledWith({
      token: mockToken,
      email: 'ana@example.com',
      source: 'roleta',
      phoneme: 's',
      createdAt: expect.any(String),
    });
    expect(mockSendConfirmation).toHaveBeenCalledWith({
      to: 'ana@example.com',
      confirmUrl: `http://localhost/api/leads/confirm?token=${mockToken}`,
    });
  });

  it('accepts the in-result nudge source with the selected phoneme', async () => {
    const res = await post({
      email: 'bia@example.com',
      source: 'roleta-result',
      phoneme: 'k',
    });
    expect(res.status).toBe(201);
    expect(mockSavePending).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'bia@example.com',
        source: 'roleta-result',
        phoneme: 'k',
      })
    );
  });

  it('answers 400 with per-field errors for invalid input', async () => {
    const res = await post({ email: 'x', source: 'outro', extra: true });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      success: boolean;
      error: string;
      fields: Record<string, string[]>;
    };
    expect(body.success).toBe(false);
    expect(body.error).toBe('Confira os campos e tente novamente.');
    expect(Object.keys(body.fields)).toEqual(
      expect.arrayContaining(['email', 'source'])
    );
    expect(mockSavePending).not.toHaveBeenCalled();
    expect(mockSendConfirmation).not.toHaveBeenCalled();
  });

  it('answers 400 for a body that is not JSON', async () => {
    const res = await post('not json');
    expect(res.status).toBe(400);
    expect(mockSavePending).not.toHaveBeenCalled();
  });

  it('answers 429 when rate limited', async () => {
    mockCheck.mockResolvedValue({ success: false });
    const res = await post(VALID);
    expect(res.status).toBe(429);
    expect(((await res.json()) as { success: boolean }).success).toBe(false);
    expect(mockSavePending).not.toHaveBeenCalled();
  });

  it('pretends success for bots that fill the honeypot', async () => {
    const res = await post({ ...VALID, website: 'http://spam.example' });
    expect(res.status).toBe(201);
    expect(mockSavePending).not.toHaveBeenCalled();
    expect(mockSendConfirmation).not.toHaveBeenCalled();
  });

  it('answers 500, rolls back the pending lead and logs without the e-mail when sending fails', async () => {
    mockSendConfirmation.mockRejectedValue(new Error('Resend down'));
    const res = await post(VALID);
    expect(res.status).toBe(500);
    const body = (await res.json()) as { success: boolean; error: string };
    expect(body.success).toBe(false);
    expect(body.error).not.toMatch(/Resend/);
    expect(mockDeletePending).toHaveBeenCalledWith(mockToken);

    expect(mockLogError).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(mockLogError.mock.calls[0]);
    expect(logged).not.toMatch(/ana@example\.com/i);
  });

  it('keeps the pending lead without sending e-mail on preview when the key is missing', async () => {
    delete process.env.RESEND_API_KEY;
    process.env.VERCEL_ENV = 'preview';
    const res = await post(VALID);
    expect(res.status).toBe(201);
    expect(mockSavePending).toHaveBeenCalledTimes(1);
    expect(mockSendConfirmation).not.toHaveBeenCalled();
    expect(mockDeletePending).not.toHaveBeenCalled();
  });

  it('never confirms silently in production without the e-mail key', async () => {
    delete process.env.RESEND_API_KEY;
    process.env.VERCEL_ENV = 'production';
    const res = await post(VALID);
    expect(res.status).toBe(500);
    expect(mockDeletePending).toHaveBeenCalledWith(mockToken);
    expect(mockSendConfirmation).not.toHaveBeenCalled();
  });
});
