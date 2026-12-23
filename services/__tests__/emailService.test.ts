// Mock server-only module
jest.mock('server-only', () => ({}), { virtual: true });

// Mock Resend properly
jest.mock('resend', () => {
  const mockSend = jest.fn();
  return {
    Resend: jest.fn().mockImplementation(() => ({
      emails: {
        send: mockSend,
      },
    })),
    mockSend, // Export mockSend to be accessible in tests
  };
});

const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    error: (...args: unknown[]) => mockLogError(...args),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

import { EmailService } from '../emailService';

// Get the mockSend function from the mocked module
const { mockSend } = require('resend');

describe('EmailService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('sendWelcomeEmail', () => {
    it('should send welcome email with onboarding content', async () => {
      mockSend.mockResolvedValue({ id: 'email-id' });

      await EmailService.sendWelcomeEmail('newuser@test.com', 'Pedro Costa');

      expect(mockSend).toHaveBeenCalledWith({
        attachments: expect.any(Array),
        from: 'Eliane Mota <noreply@almanaquedafala.com.br>',
        to: 'newuser@test.com',
        subject: 'Boas-vindas ao Almanaque da Fala',
        html: expect.stringContaining('Olá, Pedro!'),
      });
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          // The free activities can change every month, so the email points
          // to the "Grátis" badge instead of naming a phoneme.
          html: expect.stringContaining(
            'Baixe grátis as 2 atividades com o selo'
          ),
        })
      );
    });

    it('should be signed by Eliane Mota in pt-BR', async () => {
      mockSend.mockResolvedValue({ id: 'email-id' });

      await EmailService.sendWelcomeEmail('newuser@test.com', 'Pedro Costa');

      const { html } = mockSend.mock.calls[0][0];
      expect(html).toContain('<strong>Eliane Mota</strong>');
      expect(html).toContain('Um abraço');
      expect(html).not.toMatch(/por mês|Contacto/);
      expect(html).not.toMatch(/connosco|descarregar|\bvoce\b|\bOla\b/i);
    });

    it('should embed the logo inline (cid) instead of a remote URL', async () => {
      mockSend.mockResolvedValue({ id: 'email-id' });

      await EmailService.sendWelcomeEmail('newuser@test.com', 'Pedro Costa');

      const { html, attachments } = mockSend.mock.calls[0][0];
      expect(html).toContain('src="cid:almanaque-logo"');
      expect(attachments).toEqual([
        expect.objectContaining({
          contentId: 'almanaque-logo',
          filename: 'logo.png',
        }),
      ]);
    });

    it('should escape HTML in the user name', async () => {
      mockSend.mockResolvedValue({ id: 'email-id' });

      await EmailService.sendWelcomeEmail(
        'newuser@test.com',
        '<script>alert(1)</script> X'
      );

      const { html } = mockSend.mock.calls[0][0];
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');
    });

    it('should include correct CTA links', async () => {
      mockSend.mockResolvedValue({ id: 'email-id' });

      await EmailService.sendWelcomeEmail('newuser@test.com', 'Pedro Costa');

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining('/painel/biblioteca'),
        })
      );
    });

    it('should handle email sending errors gracefully', async () => {
      mockSend.mockRejectedValue(new Error('Email service error'));

      await EmailService.sendWelcomeEmail('newuser@test.com', 'Pedro Costa');

      expect(mockLogError).toHaveBeenCalledWith(
        'email',
        'Email failed',
        expect.any(Error),
        { label: 'Welcome' }
      );
      // No recipient address in the log context (LGPD).
      expect(JSON.stringify(mockLogError.mock.calls)).not.toContain(
        'newuser@test.com'
      );
    });
  });
});
