import { apiOk } from '@/lib/api/response';
import {
  clinicErrorResponse,
  guardClinicAdmin,
} from '@/lib/clinics/routeGuard';
import {
  listClinicsForAdmin,
  type AdminClinicFilter,
} from '@/lib/clinics/service';
import type { NextRequest } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  status: z
    .enum(['pending', 'review', 'approved', 'all'])
    .catch('pending' as AdminClinicFilter),
  pagina: z.coerce.number().int().min(1).max(500).catch(1),
});

/** Admin queue of clinics (R2, R11). Includes the CNPJ for checking. */
export async function GET(request: NextRequest) {
  const guard = await guardClinicAdmin(request, { mutation: false });
  if ('response' in guard) return guard.response;
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse({
    status: params.get('status') ?? undefined,
    pagina: params.get('pagina') ?? undefined,
  });
  try {
    const result = await listClinicsForAdmin(query.status, query.pagina);
    return apiOk(result.clinics, {
      noStore: true,
      pagination: {
        page: result.page,
        limit: 20,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    return clinicErrorResponse(
      error,
      'Não foi possível carregar as clínicas.',
      {
        adminId: guard.adminId,
      }
    );
  }
}
