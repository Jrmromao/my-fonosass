import { apiError, apiOk } from '@/lib/api/response';
import { isKitsEnabled } from '@/lib/features';
import { kitFailure } from '@/lib/kits/routeGuard';
import { listLibraryKits } from '@/lib/kits/service';
import { auth } from '@clerk/nextjs/server';

export const dynamic = 'force-dynamic';

/** Published kits for the library (signed in). */
export async function GET() {
  if (!isKitsEnabled()) return apiError('Não encontrado.', 404);
  const { userId } = await auth();
  if (!userId) return apiError('Faça login para continuar.', 401);
  try {
    return apiOk(await listLibraryKits(), { noStore: true });
  } catch (error) {
    return kitFailure(error);
  }
}
