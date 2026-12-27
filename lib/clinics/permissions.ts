import 'server-only';
import { prisma } from '@/app/db';
import type { Clinic } from '@prisma/client';
import { ClinicError } from './errors';

/**
 * Who may do what on a clinic (docs/specs/clinica-papeis, R3). Denied by
 * default. The role always comes from the database and the session user; a
 * clinic id or role sent by the client is never trusted.
 *
 * "responsible" is Clinic.ownerId (she pays and answers for the clinic).
 * "admin" is a team member with role ADMIN, while the clinic is approved and
 * not suspended. What a professional does (accept, leave, see her own
 * history) is scoped by her own user id and needs no clinic permission.
 */
export type ClinicRole = 'responsible' | 'admin' | 'professional' | 'none';

export type ClinicAction =
  | 'view' // clinic data, previews and click counts
  | 'history'
  | 'edit' // contact, hours, texts, photos, logo, cover, theme
  | 'team' // invite, remove, resend
  | 'identity' // name, address, CNPJ, @, technical lead
  | 'publish' // send for approval, take down
  | 'billing' // anything about who pays
  | 'roles'; // promote and demote

const ADMIN_ACTIONS: readonly ClinicAction[] = [
  'view',
  'history',
  'edit',
  'team',
];

const ALLOWED: Record<ClinicRole, readonly ClinicAction[]> = {
  responsible: [...ADMIN_ACTIONS, 'identity', 'publish', 'billing', 'roles'],
  admin: ADMIN_ACTIONS,
  professional: [],
  none: [],
};

export function can(role: ClinicRole, action: ClinicAction): boolean {
  return ALLOWED[role].includes(action);
}

export interface ManagedClinic {
  clinic: Clinic;
  role: 'responsible' | 'admin';
}

/** The one clinic this user runs, as responsible or administrator, or null. */
export async function findManagedClinic(
  userId: string
): Promise<ManagedClinic | null> {
  // An empty id would make Prisma drop the filter and match any clinic.
  if (!userId) return null;
  const own = await prisma.clinic.findUnique({ where: { ownerId: userId } });
  if (own) return { clinic: own, role: 'responsible' };
  const member = await prisma.clinicMember.findFirst({
    where: {
      userId,
      role: 'ADMIN',
      status: 'ACTIVE',
      clinic: { status: 'APPROVED', suspended: false },
    },
    select: { clinic: true },
  });
  return member ? { clinic: member.clinic, role: 'admin' } : null;
}

/** Whether this user administers someone else's clinic right now. */
export async function isClinicAdministrator(userId: string): Promise<boolean> {
  return (await findManagedClinic(userId))?.role === 'admin';
}

/**
 * The clinic on which this user may do `action`. 404 when she runs none (it
 * reveals nothing); 403 when her role does not allow it.
 */
export async function requireClinic(
  userId: string,
  action: ClinicAction
): Promise<Clinic> {
  const managed = await findManagedClinic(userId);
  if (!managed) throw new ClinicError(404, 'Cadastre a clínica primeiro.');
  if (!can(managed.role, action)) {
    throw new ClinicError(
      403,
      'Só a responsável pela clínica pode fazer isso.'
    );
  }
  return managed.clinic;
}
