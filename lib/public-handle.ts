import 'server-only';

import { Prisma } from '@prisma/client';

/**
 * Shared /@ namespace for profiles and clinics (docs/specs/clinicas, D2).
 * Every public handle has one row in `public_handles`; its primary key is
 * what stops a profile and a clinic from taking the same name, even when
 * both save at the same time.
 */

export type HandleOwner =
  { kind: 'PROFILE'; profileId: string } | { kind: 'CLINIC'; clinicId: string };

export class HandleTakenError extends Error {
  constructor() {
    super('handle taken');
    this.name = 'HandleTakenError';
  }
}

function ownerWhere(owner: HandleOwner): Prisma.PublicHandleWhereInput {
  return owner.kind === 'PROFILE'
    ? { profileId: owner.profileId }
    : { clinicId: owner.clinicId };
}

/**
 * Point the owner's handle row at `handle` inside the caller's transaction.
 * Throws HandleTakenError when someone else holds it; any other unique
 * violation from the caller's own writes is left to the caller.
 */
export async function claimHandle(
  tx: Prisma.TransactionClient,
  handle: string,
  owner: HandleOwner
): Promise<void> {
  const current = await tx.publicHandle.findUnique({ where: { handle } });
  if (current) {
    const mine =
      owner.kind === 'PROFILE'
        ? current.profileId === owner.profileId
        : current.clinicId === owner.clinicId;
    if (mine) return;
    throw new HandleTakenError();
  }
  await tx.publicHandle.deleteMany({ where: ownerWhere(owner) });
  try {
    await tx.publicHandle.create({
      data:
        owner.kind === 'PROFILE'
          ? { handle, kind: 'PROFILE', profileId: owner.profileId }
          : { handle, kind: 'CLINIC', clinicId: owner.clinicId },
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HandleTakenError();
    throw error;
  }
}

/** Whether `handle` is free or already belongs to `owner`. */
export async function isHandleFree(
  db: Pick<Prisma.TransactionClient, 'publicHandle'>,
  handle: string,
  owner: HandleOwner | null
): Promise<boolean> {
  const current = await db.publicHandle.findUnique({ where: { handle } });
  if (!current) return true;
  if (!owner) return false;
  return owner.kind === 'PROFILE'
    ? current.profileId === owner.profileId
    : current.clinicId === owner.clinicId;
}

export type ResolvedHandle =
  | { kind: 'PROFILE'; profileId: string }
  | { kind: 'CLINIC'; clinicId: string }
  | null;

/** Who owns a handle, for the /@:handle page. */
export async function resolveHandle(
  db: Pick<Prisma.TransactionClient, 'publicHandle'>,
  handle: string
): Promise<ResolvedHandle> {
  const row = await db.publicHandle.findUnique({ where: { handle } });
  if (!row) return null;
  if (row.kind === 'CLINIC' && row.clinicId) {
    return { kind: 'CLINIC', clinicId: row.clinicId };
  }
  if (row.kind === 'PROFILE' && row.profileId) {
    return { kind: 'PROFILE', profileId: row.profileId };
  }
  return null;
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
