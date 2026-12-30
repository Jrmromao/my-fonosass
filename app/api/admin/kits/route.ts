import { apiError, apiOk } from '@/lib/api/response';
import { isKitsEnabled } from '@/lib/features';
import { guardKitAdmin, kitFailure, readKit } from '@/lib/kits/routeGuard';
import { createKit, listKits } from '@/lib/kits/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Kits with their visit and new account counts (admins only). */
export async function GET(request: NextRequest) {
  if (!isKitsEnabled()) return apiError('Não encontrado.', 404);
  const guard = await guardKitAdmin(request, { mutation: false });
  if ('response' in guard) return guard.response;
  try {
    return apiOk(await listKits(), { noStore: true });
  } catch (error) {
    return kitFailure(error);
  }
}

export async function POST(request: NextRequest) {
  if (!isKitsEnabled()) return apiError('Não encontrado.', 404);
  const guard = await guardKitAdmin(request, { mutation: true });
  if ('response' in guard) return guard.response;
  const input = await readKit(request);
  if ('response' in input) return input.response;
  try {
    return apiOk(await createKit(guard.adminId, input.data), {
      status: 201,
      noStore: true,
    });
  } catch (error) {
    return kitFailure(error);
  }
}
