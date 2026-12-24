import { apiError, apiOk } from '@/lib/api/response';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import { logger } from '@/lib/logger';
import { guardProfileOwner } from '@/lib/public-profile/routeGuard';
import {
  isUsernameAvailable,
  USERNAME_TAKEN,
} from '@/lib/public-profile/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Live check of a username while the subscriber types (like Instagram):
 * GET ?nome=ana.souza -> { available, username, message? }.
 */
export async function GET(request: NextRequest) {
  const guard = await guardProfileOwner(request, { mutation: false });
  if ('response' in guard) return guard.response;

  const raw = new URL(request.url).searchParams.get('nome') ?? '';
  if (raw.length > 40) {
    return apiError('Nome de usuário muito longo.', 400, { noStore: true });
  }
  const username = normalizeHandle(raw);
  const problem = handleProblem(username);
  if (problem) {
    return apiOk(
      { username, available: false, message: problem },
      { noStore: true }
    );
  }

  try {
    const available = await isUsernameAvailable(guard.user.id, username);
    return apiOk(
      {
        username,
        available,
        ...(available ? {} : { message: USERNAME_TAKEN }),
      },
      { noStore: true }
    );
  } catch (error) {
    logger.error('public-profile', 'Failed to check username', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível verificar o nome de usuário.', 500, {
      noStore: true,
    });
  }
}
