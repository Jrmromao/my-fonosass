import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Public contact form (app/api/contact/route.ts): standard response shape,
// rate limit, validation, honeypot, and no personal data in logs.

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
  rateLimiters: { userCreation: { checkAsync: () => mockCheck() } },
}));

const mockSend = jest.fn(async (_input: unknown) => undefined);
jest.mock('@/services/emailService', () => ({
  EmailService: { sendContactMessage: (input: unknown) => mockSend(input) },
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
  nome: 'Ana Souza',
  email: 'ana@example.com',
  assunto: 'DUVIDA',
  mensagem: 'Gostaria de saber como funciona a assinatura.',
};

const post = async (body: unknown) => {
  const { POST } = await import('@/app/api/contact/route');
  return POST(
    new Request('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }) as never
  );
};

describe('POST /api/contact', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCheck.mockResolvedValue({ success: true });
    mockSend.mockResolvedValue(undefined);
  });

  it('sends the message and answers 201 { success: true }', async () => {
    const res = await post(VALID);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ success: true });
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        senderEmail: 'ana@example.com',
        subjectLabel: 'Dúvida sobre a plataforma',
      })
    );
  });

  it('answers 400 with per-field errors for invalid input', async () => {
    const res = await post({ ...VALID, email: 'x', mensagem: 'oi' });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      success: boolean;
      error: string;
      fields: Record<string, string[]>;
    };
    expect(body.success).toBe(false);
    expect(body.error).toBe('Confira os campos e tente novamente.');
    expect(Object.keys(body.fields)).toEqual(
      expect.arrayContaining(['email', 'mensagem'])
    );
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('answers 400 for a body that is not JSON', async () => {
    const res = await post('not json');
    expect(res.status).toBe(400);
  });

  it('answers 429 when rate limited', async () => {
    mockCheck.mockResolvedValue({ success: false });
    const res = await post(VALID);
    expect(res.status).toBe(429);
    expect(((await res.json()) as { success: boolean }).success).toBe(false);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('pretends success for bots that fill the honeypot', async () => {
    const res = await post({ ...VALID, website: 'http://spam.example' });
    expect(res.status).toBe(201);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('answers 500 and logs without personal data when sending fails', async () => {
    mockSend.mockRejectedValue(new Error('Resend down'));
    const res = await post(VALID);
    expect(res.status).toBe(500);
    const body = (await res.json()) as { success: boolean; error: string };
    expect(body.success).toBe(false);
    expect(body.error).not.toMatch(/Resend/);

    expect(mockLogError).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(mockLogError.mock.calls[0]);
    expect(logged).not.toMatch(/ana@example\.com|Ana Souza|Gostaria/);
  });
});
