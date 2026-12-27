import 'server-only';
import { prisma } from '@/app/db';
import type { Clinic } from '@prisma/client';
import { ClinicError } from './errors';

/**
 * Who may do what on a clinic (docs/specs/historico-conta, R5). Denied by
 * default. The role always comes from the database and the session user; a
 * clinic id or role sent by the client is never trusted.
 *
 * Only the person responsible (Clinic.ownerId) has these actions. What a
 * professional does (accept, leave, see her own history) is scoped by her own
 * user id and needs no clinic permission.
 */
export type ClinicRole = 'responsible' | 'professional' | 'none';

export type ClinicAction =
  | 'view' // clinic data, previews and click counts
  | 'edit' // data, look, photos, publish
  | 'team' // invite, remove, change who pays
  | 'history';

const ALLOWED: Record<ClinicRole, readonly ClinicAction[]> = {
  responsible: ['view', 'edit', 'team', 'history'],
  professional: [],
  none: [],
};

export function can(role: ClinicRole, action: ClinicAction): boolean {
  return ALLOWED[role].includes(action);
}

/** The clinic this user is responsible for, or null. */
export async function findOwnClinic(userId: string): Promise<Clinic | null> {
  // An empty id would make Prisma drop the filter and match any clinic.
  if (!userId) return null;
  return prisma.clinic.findUnique({ where: { ownerId: userId } });
}

/** The clinic on which this user may do `action`; 404 reveals nothing. */
export async function requireClinic(
  userId: string,
  action: ClinicAction
): Promise<Clinic> {
  const clinic = await findOwnClinic(userId);
  if (!clinic || !can('responsible', action)) {
    throw new ClinicError(404, 'Cadastre a clínica primeiro.');
  }
  return clinic;
}
