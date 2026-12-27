import {
  getHistoryPage,
  hasClinicRelation,
  historyQuerySchema,
} from '@/lib/account/historyView';
import { apiError, apiOk } from '@/lib/api/response';
import { getOrCreateDbUser } from '@/lib/auth/dbUser';
import { logger } from '@/lib/logger';
import { auth } from '@clerk/nextjs/server';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * The signed-in user's own history (docs/specs/historico-conta, R2). The
 * account always comes from the session; no user id is accepted.
 */
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return apiError('Faça login para continuar.', 401, { noStore: true });
    }
    const query = historyQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams)
    );
    if (!query.success) {
      return apiError('Pedido inválido.', 400, { noStore: true });
    }
    const user = await getOrCreateDbUser(userId);
    if (!user) {
      return apiError('Usuário não encontrado.', 404, { noStore: true });
    }
    const [{ items, pagination }, hasClinic] = await Promise.all([
      getHistoryPage({ userId: user.id, clinicId: null }, query.data.page),
      hasClinicRelation(user.id),
    ]);
    return apiOk({ items, hasClinic }, { noStore: true, pagination });
  } catch (error) {
    logger.error('account-history', 'Failed to list history', error);
    return apiError('Não foi possível carregar o histórico.', 500, {
      noStore: true,
    });
  }
}
