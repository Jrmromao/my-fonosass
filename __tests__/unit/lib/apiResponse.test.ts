/**
 * @jest-environment node
 */
import { apiError, apiOk } from '@/lib/api/response';

describe('apiOk', () => {
  it('wraps data in { success: true, data }', async () => {
    const res = apiOk({ posts: [1, 2] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      data: { posts: [1, 2] },
    });
  });

  it('omits data when there is none', async () => {
    const res = apiOk(undefined, { status: 201 });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ success: true });
  });

  it('adds pagination and the no-store header on request', async () => {
    const pagination = { page: 2, limit: 10, total: 25, totalPages: 3 };
    const res = apiOk([], { pagination, noStore: true });
    expect(await res.json()).toEqual({ success: true, data: [], pagination });
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('keeps custom headers', () => {
    const res = apiOk({}, { headers: { 'X-Test': '1' } });
    expect(res.headers.get('X-Test')).toBe('1');
    expect(res.headers.get('Cache-Control')).toBeNull();
  });
});

describe('apiError', () => {
  it('returns { success: false, error } with the status', async () => {
    const res = apiError('Tema não encontrado', 404);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      success: false,
      error: 'Tema não encontrado',
    });
  });

  it('includes per-field messages when given', async () => {
    const res = apiError('Confira os campos', 400, {
      fields: { email: ['Informe um e-mail válido.'] },
      noStore: true,
    });
    expect(await res.json()).toEqual({
      success: false,
      error: 'Confira os campos',
      fields: { email: ['Informe um e-mail válido.'] },
    });
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
