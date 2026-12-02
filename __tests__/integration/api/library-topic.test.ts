/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// GET /api/library/topics/[slug]: the paragraph of a library topic page and
// whether a longer public text exists (the page then links to
// /atividades/[slug]#sobre).

jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), init);
    }
  }
  return { NextResponse };
});

const mockAuth = jest.fn(async () => ({ userId: 'user_1' as string | null }));
jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));

const mockAbout = jest.fn<(slug: string) => Promise<string | null>>();
const mockPublic = jest.fn<(slug: string) => Promise<string | null>>();
jest.mock('@/lib/libraryTopicContent', () => ({
  getTopicAbout: (slug: string) => mockAbout(slug),
  getTopicPublicBody: (slug: string) => mockPublic(slug),
}));

const mockWarn = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: (...a: unknown[]) => mockWarn(...a),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const get = async (slug: string) => {
  const { GET } = await import('@/app/api/library/topics/[slug]/route');
  return GET(new Request(`http://localhost/api/library/topics/${slug}`), {
    params: Promise.resolve({ slug }),
  });
};

type Body = {
  success: boolean;
  data?: { about: string; hasPublicText: boolean };
  error?: string;
};

describe('GET /api/library/topics/[slug]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({ userId: 'user_1' });
    mockAbout.mockResolvedValue(
      'Fonema plosivo bilabial surdo, como em “pato”.'
    );
    mockPublic.mockResolvedValue(null);
  });

  it('returns the paragraph and hasPublicText: false when there is no text', async () => {
    const res = await get('p');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect((await res.json()) as Body).toEqual({
      success: true,
      data: {
        about: 'Fonema plosivo bilabial surdo, como em “pato”.',
        hasPublicText: false,
      },
    });
  });

  it('hasPublicText: true when the clinical team wrote a public text', async () => {
    mockPublic.mockResolvedValue('## Como o fonema /p/ é produzido\n\n...');
    const body = (await (await get('p')).json()) as Body;
    expect(body.data?.hasPublicText).toBe(true);
    expect(mockPublic).toHaveBeenCalledWith('p');
  });

  it('still answers when the public text check fails (no link, logged)', async () => {
    mockPublic.mockRejectedValue(new Error('relation does not exist'));
    const res = await get('p');
    expect(res.status).toBe(200);
    expect(((await res.json()) as Body).data?.hasPublicText).toBe(false);
    expect(mockWarn).toHaveBeenCalled();
  });

  it('401 when not signed in', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const res = await get('p');
    expect(res.status).toBe(401);
    expect(((await res.json()) as Body).success).toBe(false);
    expect(mockAbout).not.toHaveBeenCalled();
  });

  it('400 for an invalid slug', async () => {
    expect((await get('../etc')).status).toBe(400);
  });

  it('404 for an unknown topic', async () => {
    mockAbout.mockResolvedValue(null);
    expect((await get('xyz')).status).toBe(404);
  });

  it('500 without details when the paragraph cannot be loaded', async () => {
    mockAbout.mockRejectedValue(new Error('db at 10.0.0.5 down'));
    const res = await get('p');
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/10\.0\.0\.5/);
  });
});
