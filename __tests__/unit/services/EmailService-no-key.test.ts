/**
 * @jest-environment node
 *
 * Regression: on a preview without RESEND_API_KEY, `new Resend()` threw when
 * services/emailService was imported, so the daily clinic job (and any route
 * that imports the module) failed with 500 even with nothing to send. The
 * client is now created on first send, and a send without a key is logged
 * as a failed e-mail instead of throwing.
 */
const mockLoggerError = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    error: (...a: unknown[]) => mockLoggerError(...a),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));
jest.mock('resend', () => ({
  Resend: jest.fn((key?: string) => {
    if (!key)
      throw new Error(
        'Missing API key. Pass it to the constructor `new Resend("re_123")`'
      );
    return { emails: { send: jest.fn(async () => ({ error: null })) } };
  }),
}));

describe('EmailService without RESEND_API_KEY', () => {
  const original = process.env.RESEND_API_KEY;
  beforeEach(() => {
    delete process.env.RESEND_API_KEY;
    jest.resetModules();
    mockLoggerError.mockClear();
  });
  afterAll(() => {
    process.env.RESEND_API_KEY = original;
  });

  it('should import without throwing', async () => {
    await expect(import('@/services/emailService')).resolves.toBeDefined();
  });

  it('should log a failed send instead of throwing', async () => {
    const { EmailService } = await import('@/services/emailService');
    await expect(
      EmailService.sendClinicAccessEnded({
        to: 'ana@example.com',
        userName: 'Ana',
        clinicName: 'Clínica Fala',
      })
    ).resolves.toBe(false); // tells the history the e-mail did not go out
    expect(mockLoggerError).toHaveBeenCalledWith(
      'email',
      'Email failed',
      expect.any(Error),
      expect.objectContaining({ label: 'Clinic access ended' })
    );
  });
});
