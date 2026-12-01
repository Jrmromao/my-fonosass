import { POST } from '@/app/api/user/report-issue/route';
import { prisma } from '@/app/db';
import { auth } from '@clerk/nextjs/server';

const mockSendIssueReport = jest.fn();

jest.mock('@/app/db', () => ({
  prisma: { user: { findUnique: jest.fn() } },
}));
jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn() }));
jest.mock('@/lib/security/securityMiddleware', () => ({
  SecurityMiddleware: {
    apply: jest.fn().mockResolvedValue({ success: true }),
  },
}));
jest.mock('@/services/emailService', () => ({
  EmailService: {
    sendIssueReport: (...args: unknown[]) => mockSendIssueReport(...args),
  },
}));

const mockAuth = auth as unknown as jest.Mock;
const mockFindUnique = prisma.user.findUnique as unknown as jest.Mock;

function req(body: unknown) {
  return { json: async () => body } as never;
}

describe('POST /api/user/report-issue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({ userId: 'clerk_1' });
    mockFindUnique.mockResolvedValue({
      email: 'ana@example.com',
      fullName: 'Ana Souza',
    });
  });

  it('should send the report when all fields are valid', async () => {
    const res = await POST(
      req({
        category: 'PROBLEMA',
        message: 'O download não começou.',
        pagePath: '/dashboard/biblioteca',
      })
    );
    expect(res.status).toBe(201);
    expect(mockSendIssueReport).toHaveBeenCalledWith(
      expect.objectContaining({
        userEmail: 'ana@example.com',
        categoryLabel: 'Algo não está funcionando',
        pagePath: '/dashboard/biblioteca',
      })
    );
  });

  it('should return 401 when user is not authenticated', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const res = await POST(
      req({ category: 'PROBLEMA', message: 'x'.repeat(20) })
    );
    expect(res.status).toBe(401);
    expect(mockSendIssueReport).not.toHaveBeenCalled();
  });

  it('should return 400 when the message is too short', async () => {
    const res = await POST(req({ category: 'PROBLEMA', message: 'curto' }));
    expect(res.status).toBe(400);
    expect(mockSendIssueReport).not.toHaveBeenCalled();
  });

  it('should return 400 when pagePath is a full URL', async () => {
    const res = await POST(
      req({
        category: 'DUVIDA',
        message: 'x'.repeat(20),
        pagePath: 'https://evil.com',
      })
    );
    expect(res.status).toBe(400);
  });

  it('should return 500 when the email fails to send', async () => {
    mockSendIssueReport.mockRejectedValueOnce(new Error('resend down'));
    const res = await POST(
      req({ category: 'PROBLEMA', message: 'x'.repeat(20) })
    );
    expect(res.status).toBe(500);
  });
});
