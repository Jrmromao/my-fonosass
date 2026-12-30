/**
 * @jest-environment node
 */
// docs/specs/kits-compartilhaveis, R1-R4, R7.
const mockKit = {
  findFirst: jest.fn(),
  findMany: jest.fn(),
  create: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
};
const mockCount = jest.fn();
const mockSamples = jest.fn();

jest.mock('@/app/db', () => ({
  prisma: {
    get kit() {
      return mockKit;
    },
    activity: { count: () => mockCount() },
  },
}));
jest.mock('@/lib/access', () => ({ getFreeSamples: () => mockSamples() }));

import {
  createKit,
  getPublicKit,
  KitError,
  updateKit,
} from '@/lib/kits/service';

const activity = (id: string, name: string) => ({
  activity: {
    id,
    name,
    description: 'Descrição da atividade.',
    phoneme: 'S',
    type: 'SPEECH',
  },
});
const row = {
  slug: 'primeiras-sessoes-s',
  title: 'Primeiras sessões de /s/',
  tip: 'Uso nas primeiras sessões.',
  ageRange: '4 a 6 anos',
  author: { fullName: 'Eliane Mota', publicProfile: null },
  items: [activity('free1', 'Sapo (Fonema /S/)'), activity('paid1', 'Trilha')],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockKit.findFirst.mockResolvedValue(row);
  mockKit.findMany.mockResolvedValue([]);
  mockSamples.mockResolvedValue([{ id: 'free1', imageFileId: 'file-free' }]);
});

it('should ask only for published kits and published activities', async () => {
  await getPublicKit('primeiras-sessoes-s');
  const query = mockKit.findFirst.mock.calls[0][0];
  expect(query.where).toEqual({
    slug: 'primeiras-sessoes-s',
    published: true,
  });
  expect(query.include.items.where).toEqual({
    activity: { status: 'PUBLISHED', isPublic: true },
  });
});

it('should show free sheets sharp and paid ones only blurred', async () => {
  const kit = (await getPublicKit('primeiras-sessoes-s'))!;
  expect(kit.activities.map((a) => [a.title, a.free, a.image])).toEqual([
    ['Sapo', true, '/api/free-preview/file-free?w=512'],
    ['Trilha', false, '/api/public-preview/paid1'],
  ]);
  expect(kit.freeImageFileIds).toEqual(['file-free']);
  expect(kit.phoneme).toBe('Fonema /s/');
});

it('should not exist without any visible activity', async () => {
  mockKit.findFirst.mockResolvedValue({ ...row, published: true, items: [] });
  await expect(getPublicKit('primeiras-sessoes-s')).resolves.toBeNull();
});

const input = {
  title: 'Primeiras sessões de /s/',
  tip: 'Uso nas primeiras sessões.',
  ageRange: null,
  activityIds: ['a', 'b'],
  published: true,
};

it('should refuse an activity that is not published', async () => {
  mockCount.mockResolvedValue(1);
  await expect(createKit('admin', input)).rejects.toBeInstanceOf(KitError);
  expect(mockKit.create).not.toHaveBeenCalled();
});

it('should give a draft no public address', async () => {
  mockCount.mockResolvedValue(2);
  await createKit('admin', { ...input, published: false });
  expect(mockKit.create.mock.calls[0][0].data.slug).toMatch(/^_/);
});

it('should set the address when first published, unique by title', async () => {
  mockCount.mockResolvedValue(2);
  mockKit.findUnique.mockResolvedValue({ slug: '_abc' });
  mockKit.findMany.mockResolvedValue([{ slug: 'primeiras-sessoes-de-s' }]);
  await updateKit('k1', input);
  expect(mockKit.update.mock.calls[0][0].data.slug).toBe(
    'primeiras-sessoes-de-s-2'
  );
});

it('should never change an address already published', async () => {
  mockCount.mockResolvedValue(2);
  mockKit.findUnique.mockResolvedValue({ slug: 'antigo' });
  await updateKit('k1', { ...input, title: 'Outro título' });
  expect(mockKit.update.mock.calls[0][0].data.slug).toBeUndefined();
});
