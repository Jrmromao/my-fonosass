import { apiError, apiOk } from '@/lib/api/response';
import { isKitsEnabled } from '@/lib/features';
import { guardKitAdmin, kitFailure, readKit } from '@/lib/kits/routeGuard';
import { deleteKit, updateKit } from '@/lib/kits/service';
import type { NextRequest } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const idSchema = z.string().cuid();

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isKitsEnabled()) return apiError('Não encontrado.', 404);
  const guard = await guardKitAdmin(request, { mutation: true });
  if ('response' in guard) return guard.response;
  const id = idSchema.safeParse((await params).id);
  if (!id.success) return apiError('Kit não encontrado.', 404);
  const input = await readKit(request);
  if ('response' in input) return input.response;
  try {
    return apiOk(await updateKit(id.data, input.data), { noStore: true });
  } catch (error) {
    return kitFailure(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isKitsEnabled()) return apiError('Não encontrado.', 404);
  const guard = await guardKitAdmin(request, { mutation: true });
  if ('response' in guard) return guard.response;
  const id = idSchema.safeParse((await params).id);
  if (!id.success) return apiError('Kit não encontrado.', 404);
  try {
    await deleteKit(id.data);
    return apiOk(undefined, { noStore: true });
  } catch (error) {
    return kitFailure(error);
  }
}
