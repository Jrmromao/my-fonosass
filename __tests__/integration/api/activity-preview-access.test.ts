// /api/activities/[id]/preview: the large size (960px) is only for people who
// can download the activity. Free accounts get the card size (480px).

const ID = 'ckact0000000000000000000a';

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn() }));
jest.mock('@/app/db', () => ({
  prisma: { activityFile: { findMany: jest.fn() } },
}));
jest.mock('@/lib/auth/dbUser', () => ({ getOrCreateDbUser: jest.fn() }));
jest.mock('@/lib/auth/viewAs', () => ({ getEffectiveAccess: jest.fn() }));
jest.mock('@/lib/access', () => ({ isFreeSample: jest.fn() }));
jest.mock('@/lib/files/preview', () => ({
  PREVIEW_WIDTHS: [480, 960],
  canPreview: () => true,
  getPreview: jest.fn(async () => Buffer.from('x')),
}));

const m = () => ({
  auth: require('@clerk/nextjs/server').auth as jest.Mock,
  prisma: require('@/app/db').prisma,
  dbUser: require('@/lib/auth/dbUser').getOrCreateDbUser as jest.Mock,
  access: require('@/lib/auth/viewAs').getEffectiveAccess as jest.Mock,
  freeSample: require('@/lib/access').isFreeSample as jest.Mock,
  getPreview: require('@/lib/files/preview').getPreview as jest.Mock,
});

async function call(query = '', id = ID) {
  const { GET } = await import('@/app/api/activities/[id]/preview/route');
  const url = new URL(`http://localhost/x${query}`);
  return GET(Object.assign(new Request(url), { nextUrl: url }) as never, {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  const { auth, prisma, dbUser, access, freeSample } = m();
  auth.mockResolvedValue({ userId: 'clerk-1' });
  prisma.activityFile.findMany.mockResolvedValue([
    { id: 'f1', s3Key: 'k', fileType: 'image/png' },
  ]);
  dbUser.mockResolvedValue({ id: 'u1', role: 'USER' });
  access.mockResolvedValue({ isAdmin: false, subscribed: false });
  freeSample.mockResolvedValue(false);
});

describe('activity preview size by access', () => {
  it('401 without a session', async () => {
    m().auth.mockResolvedValue({ userId: null });
    expect((await call('?w=960')).status).toBe(401);
  });

  it('400 for an invalid activity id', async () => {
    expect((await call('?w=960', 'not-a-cuid')).status).toBe(400);
  });

  it('free account asking for 960 gets the 480 size', async () => {
    const res = await call('?w=960');
    expect(res.status).toBe(200);
    expect(m().getPreview).toHaveBeenCalledWith(expect.anything(), 480);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=60');
  });

  it('free account asking for 480 gets 480 with the normal cache', async () => {
    const res = await call('?w=480');
    expect(m().getPreview).toHaveBeenCalledWith(expect.anything(), 480);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=86400');
  });

  it('subscriber gets 960', async () => {
    m().access.mockResolvedValue({ isAdmin: false, subscribed: true });
    await call('?w=960');
    expect(m().getPreview).toHaveBeenCalledWith(expect.anything(), 960);
  });

  it('admin gets 960', async () => {
    m().access.mockResolvedValue({ isAdmin: true, subscribed: false });
    await call('?w=960');
    expect(m().getPreview).toHaveBeenCalledWith(expect.anything(), 960);
  });

  it("free account gets 960 on this month's free sample", async () => {
    m().freeSample.mockResolvedValue(true);
    await call('?w=960');
    expect(m().getPreview).toHaveBeenCalledWith(expect.anything(), 960);
  });

  it('an admin viewing as "sem assinatura" gets 480', async () => {
    m().access.mockResolvedValue({
      isAdmin: false,
      subscribed: false,
      viewAs: 'sem-assinatura',
    });
    await call('?w=960');
    expect(m().getPreview).toHaveBeenCalledWith(expect.anything(), 480);
  });

  it('no database user: fails closed to 480', async () => {
    m().dbUser.mockResolvedValue(null);
    await call('?w=960');
    expect(m().getPreview).toHaveBeenCalledWith(expect.anything(), 480);
  });
});
