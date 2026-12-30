import { apiError, apiOk } from '@/lib/api/response';
import { isKitsEnabled } from '@/lib/features';
import { guardKitAdmin, kitFailure } from '@/lib/kits/routeGuard';
import { searchKitActivities } from '@/lib/kits/service';
import type { NextRequest } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const searchSchema = z.string().max(60).catch('');

/** Published activities for the kit editor (admins only). */
export async function GET(request: NextRequest) {
  if (!isKitsEnabled()) return apiError('Não encontrado.', 404);
  const guard = await guardKitAdmin(request, { mutation: false });
  if ('response' in guard) return guard.response;
  try {
    const search = searchSchema.parse(
      request.nextUrl.searchParams.get('busca') ?? ''
    );
    return apiOk(await searchKitActivities(search), { noStore: true });
  } catch (error) {
    return kitFailure(error);
  }
}
