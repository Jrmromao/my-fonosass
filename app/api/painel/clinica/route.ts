import { apiError, apiOk } from '@/lib/api/response';
import {
  revalidateClinicPages,
  toClinicOwnerView,
} from '@/lib/clinics/ownerView';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { clinicInputSchema } from '@/lib/clinics/schema';
import { findManagedClinic } from '@/lib/clinics/permissions';
import { isClinicVisible, saveClinic } from '@/lib/clinics/service';
import { HANDLE_TAKEN } from '@/lib/clinics/errors';
import { getTeam } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** The owner's clinic and team (R1, R4a); null before the first save. */
export async function GET(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: false,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  try {
    const managed = await findManagedClinic(guard.user.id);
    if (!managed) return apiOk(null, { noStore: true });
    const { clinic, role } = managed;
    const [visible, team] = await Promise.all([
      isClinicVisible(clinic.id),
      getTeam(clinic.id, role),
    ]);
    return apiOk(
      { clinic: toClinicOwnerView(clinic, visible), team, role },
      { noStore: true }
    );
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível carregar a clínica.', {
      userId: guard.user.id,
    });
  }
}

/** Create or update the clinic (R1). */
export async function PUT(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;

  const parsed = clinicInputSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return apiError('Revise os campos destacados.', 400, {
      noStore: true,
      fields: parsed.error.flatten().fieldErrors,
    });
  }
  try {
    const { clinic, previousHandle } = await saveClinic(
      guard.user.id,
      parsed.data
    );
    revalidateClinicPages(clinic, previousHandle);
    return apiOk(
      { clinic: toClinicOwnerView(clinic, await isClinicVisible(clinic.id)) },
      { noStore: true }
    );
  } catch (error) {
    if (error instanceof Error && error.message === HANDLE_TAKEN) {
      return apiError(HANDLE_TAKEN, 409, {
        noStore: true,
        fields: { handle: [HANDLE_TAKEN] },
      });
    }
    return clinicErrorResponse(error, 'Não foi possível salvar a clínica.', {
      userId: guard.user.id,
    });
  }
}
