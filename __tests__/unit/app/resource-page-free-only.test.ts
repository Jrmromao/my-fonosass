/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockFindFirst = jest.fn<(args: unknown) => Promise<unknown>>();
const mockFindMany = jest.fn<(args: unknown) => Promise<unknown[]>>();

jest.mock('@/app/db', () => ({
  prisma: {
    resource: {
      findFirst: (args: unknown) => mockFindFirst(args),
      findMany: (args: unknown) => mockFindMany(args),
    },
  },
}));

const mockNotFound = jest.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});
const mockRedirect = jest.fn();
jest.mock('next/navigation', () => ({
  notFound: () => mockNotFound(),
  redirect: (url: string) => mockRedirect(url),
}));

jest.mock('@/app/recursos-gratuitos/[id]/ResourcePageClient', () => ({
  __esModule: true,
  default: () => null,
}));

import ResourcePage, {
  generateMetadata,
  generateStaticParams,
} from '@/app/recursos-gratuitos/[id]/page';

// Regression (OWASP 2026-12-25, H1): the public "free resources" page must
// only load `isFree: true` resources; premium content is served only by the
// gated API routes.

const freeResource = {
  id: 'res_1',
  slug: 'atividade-gratis',
  title: 'Atividade grátis',
  description: 'Descrição',
  content: 'Conteúdo público',
  type: 'PDF',
  category: 'Fala',
  ageGroup: 'CRIANCAS',
  duration: 10,
  fileSize: 100,
  downloadCount: 1,
  viewCount: 1,
  rating: 5,
  tags: ['fala'],
  downloadUrl: '/api/resources/res_1/file',
  viewUrl: null,
  thumbnailUrl: null,
  isFree: true,
  isFeatured: false,
  isPublished: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const FREE_WHERE = {
  OR: [{ id: 'premium' }, { slug: 'premium' }],
  isPublished: true,
  isFree: true,
};

beforeEach(() => {
  mockFindFirst.mockReset();
  mockFindMany.mockReset();
  mockNotFound.mockClear();
  mockRedirect.mockClear();
});

describe('/recursos-gratuitos/[id] only serves free resources', () => {
  it('generateStaticParams only lists published free resources', async () => {
    mockFindMany.mockResolvedValue([]);
    await generateStaticParams();

    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isPublished: true, isFree: true },
      })
    );
  });

  it('queries the page with isFree: true and 404s when it is not a free resource', async () => {
    mockFindFirst.mockResolvedValue(null);

    await expect(
      ResourcePage({ params: Promise.resolve({ id: 'premium' }) })
    ).rejects.toThrow('NEXT_NOT_FOUND');

    expect(mockFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: FREE_WHERE })
    );
    expect(mockNotFound).toHaveBeenCalled();
  });

  it('queries metadata with isFree: true too', async () => {
    mockFindFirst.mockResolvedValue(freeResource);
    await generateMetadata({ params: Promise.resolve({ id: 'premium' }) });

    expect(mockFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: FREE_WHERE })
    );
  });

  it('renders a free resource', async () => {
    mockFindFirst.mockResolvedValue(freeResource);
    const result = await ResourcePage({
      params: Promise.resolve({ id: 'atividade-gratis' }),
    });
    expect(result).toBeTruthy();
  });
});
