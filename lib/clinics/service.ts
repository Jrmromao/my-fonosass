import { findManagedClinic, requireClinic } from './permissions';
import { recordAccountEvent } from '@/lib/account/history';
import type { AccountEventType } from '@/lib/account/eventTypes';
import 'server-only';
import { prisma } from '@/app/db';
import { findCityByCode } from '@/lib/geo/municipios';
import { logger } from '@/lib/logger';
import {
  claimHandle,
  HandleTakenError,
  isHandleFree,
  isUniqueViolation,
} from '@/lib/public-handle';
import {
  ageGroupLabel,
  modalityLabel,
  specialtyLabel,
} from '@/lib/public-profile/options';
import { photoPath, processPhoto } from '@/lib/public-profile/photo';
import { visibleProfileWhere } from '@/lib/public-profile/visibility';
import { ConsentService } from '@/lib/services/consentService';
import S3Service from '@/services/S3Service';
import { Prisma, type Clinic } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { visibleClinicWhere } from './access';
import {
  coverPath,
  newCoverKey,
  newSpacePhotoKey,
  processCover,
  processSpacePhoto,
  spacePhotoId,
  spacePhotoPath,
} from './cover';
import { MAX_CLINIC_PHOTOS } from './amenities';
import { knownAmenities } from './amenities';
import { knownAgeGroups, knownServices } from './services';
import type { ClinicThemeId } from './themes';
import { CLINIC_NOT_FOUND, ClinicError, HANDLE_TAKEN } from './errors';
import type { ClinicInput, ModerateClinicInput } from './schema';

/** Changes to these fields on an approved clinic need an admin look (R2). */
const SENSITIVE_FIELDS = [
  'handle',
  'name',
  'cnpj',
  'cep',
  'street',
  'number',
  'neighborhood',
  'uf',
  'cityIbgeCode',
] as const;

/** The clinic this user runs (responsible or administrator), or null. */
export async function getOwnClinic(userId: string): Promise<Clinic | null> {
  return (await findManagedClinic(userId))?.clinic ?? null;
}

// Fields an administrator cannot change: who the clinic legally is.
const IDENTITY_FIELDS = [
  ...SENSITIVE_FIELDS,
  'complement',
  'showCnpj',
  'techLeadName',
  'techLeadCrfa',
] as const;

/**
 * Create or update the owner's clinic (R1). An approved clinic stays live
 * and is flagged for review when a sensitive field changes (R2).
 */
export async function saveClinic(
  ownerId: string,
  input: ClinicInput
): Promise<{ clinic: Clinic; previousHandle: string | null }> {
  const data = {
    handle: input.handle,
    name: input.name,
    cnpj: input.cnpj,
    showCnpj: input.showCnpj,
    cep: input.cep,
    street: input.street,
    number: input.number,
    complement: input.complement ?? null,
    neighborhood: input.neighborhood,
    uf: input.uf,
    cityIbgeCode: input.cityIbgeCode,
    whatsapp: input.whatsapp,
    phone: input.phone ?? null,
    hours: input.hours ?? null,
    instagram: input.instagram ?? null,
    website: input.website ?? null,
    bio: input.bio ?? null,
    theme: input.theme ?? 'PADRAO',
    services: knownServices(input.services),
    story: input.story ?? null,
    foundedYear: input.foundedYear ?? null,
    techLeadName: input.techLeadName ?? null,
    techLeadCrfa: input.techLeadCrfa ?? null,
    amenities: knownAmenities(input.amenities),
    ageGroups: knownAgeGroups(input.ageGroups),
  };
  const managed = await findManagedClinic(ownerId);
  const before = managed?.clinic ?? null;
  const responsibleId = before?.ownerId ?? ownerId;
  // An administrator edits the clinic she helps run and nothing else.
  if (managed?.role === 'admin') {
    if (IDENTITY_FIELDS.some((field) => before![field] !== data[field])) {
      throw new ClinicError(
        403,
        'Só a responsável pode alterar nome, endereço, CNPJ, @ e responsável técnica.'
      );
    }
  } else if (
    !managed &&
    (await prisma.clinicMember.count({
      where: { userId: ownerId, role: 'ADMIN', status: 'ACTIVE' },
    })) > 0
  ) {
    throw new ClinicError(409, 'Você já administra outra clínica.');
  }
  // Kept while the same person stays; a new name or CRFa is a new declaration.
  const sameTechLead =
    before?.techLeadName === data.techLeadName &&
    before?.techLeadCrfa === data.techLeadCrfa;
  const techLeadDeclaredAt = data.techLeadName
    ? ((sameTechLead ? before?.techLeadDeclaredAt : null) ?? new Date())
    : null;
  const sensitiveChanged =
    !!before &&
    before.status === 'APPROVED' &&
    SENSITIVE_FIELDS.some((field) => before[field] !== data[field]);

  try {
    const clinic = await prisma.$transaction(async (tx) => {
      const saved = await tx.clinic.upsert({
        where: { ownerId: responsibleId },
        create: { ownerId: responsibleId, ...data, techLeadDeclaredAt },
        update: {
          ...data,
          techLeadDeclaredAt,
          ...(sensitiveChanged ? { needsReview: true } : {}),
        },
      });
      await claimHandle(tx, input.handle, {
        kind: 'CLINIC',
        clinicId: saved.id,
      });
      return saved;
    });
    await recordAccountEvent({
      userId: responsibleId,
      clinicId: clinic.id,
      type: 'clinic_page_updated',
      ...(responsibleId !== ownerId
        ? { metadata: { actorUserId: ownerId } }
        : {}),
    });
    return { clinic, previousHandle: before?.handle ?? null };
  } catch (error) {
    if (error instanceof HandleTakenError || isUniqueViolation(error)) {
      throw new ClinicError(409, HANDLE_TAKEN);
    }
    throw error;
  }
}

/** Whether a handle is free for this owner's clinic. */
export async function isClinicHandleAvailable(
  ownerId: string,
  handle: string
): Promise<boolean> {
  const mine = await getOwnClinic(ownerId);
  return isHandleFree(
    prisma,
    handle,
    mine ? { kind: 'CLINIC', clinicId: mine.id } : null
  );
}

/**
 * Send for approval (R2) or put back online after the owner took it down.
 * Consent is recorded every time.
 */
export async function submitClinic(ownerId: string): Promise<Clinic> {
  const clinic = await requireClinic(ownerId, 'publish');
  if (clinic.suspended) {
    throw new ClinicError(
      403,
      'Esta clínica foi suspensa pela equipe. Fale com o suporte para liberar.'
    );
  }
  if (clinic.status === 'PENDING_REVIEW') {
    throw new ClinicError(409, 'A clínica já está aguardando aprovação.');
  }
  const now = new Date();
  const updated = await prisma.clinic.update({
    where: { id: clinic.id },
    data:
      clinic.status === 'APPROVED'
        ? { published: true }
        : {
            status: 'PENDING_REVIEW',
            published: true,
            submittedAt: now,
            rejectionReason: null,
          },
  });
  await ConsentService.recordClinicConsent(ownerId);
  await recordAccountEvent({
    userId: ownerId,
    clinicId: clinic.id,
    type: 'clinic_submitted',
  });
  return updated;
}

/** Take the page offline (R2). The team keeps its access. */
export async function unpublishClinic(ownerId: string): Promise<Clinic> {
  const clinic = await requireClinic(ownerId, 'publish');
  const updated = await prisma.clinic.update({
    where: { id: clinic.id },
    data: { published: false },
  });
  await ConsentService.withdrawConsent(
    ownerId,
    'CLINIC_PAGE',
    'Página da clínica tirada do ar pela responsável'
  );
  await recordAccountEvent({
    userId: ownerId,
    clinicId: clinic.id,
    type: 'clinic_unpublished',
  });
  return updated;
}

/** Result of an admin action; the caller sends emails and asks the team. */
export interface ModerationResult {
  clinic: Clinic;
  /** The action stopped paid access (suspension): ask the team (R4d). */
  stoppedPaying: boolean;
  /** The action restored paid access (unsuspend). */
  resumedPaying: boolean;
}

const DECISION_EVENTS: Partial<
  Record<ModerateClinicInput['action'], AccountEventType>
> = {
  approve: 'clinic_approved',
  reject: 'clinic_rejected',
  suspend: 'clinic_suspended',
  unsuspend: 'clinic_unsuspended',
};

export async function moderateClinic(
  clinicId: string,
  input: ModerateClinicInput
): Promise<ModerationResult> {
  const current = await prisma.clinic.findUnique({ where: { id: clinicId } });
  if (!current) throw new ClinicError(404, CLINIC_NOT_FOUND);
  const now = new Date();
  let data: Prisma.ClinicUpdateInput;
  switch (input.action) {
    case 'approve':
      if (
        current.status !== 'PENDING_REVIEW' &&
        current.status !== 'REJECTED'
      ) {
        throw new ClinicError(
          409,
          'Só é possível aprovar uma clínica enviada.'
        );
      }
      data = {
        status: 'APPROVED',
        approvedAt: now,
        needsReview: false,
        rejectionReason: null,
      };
      break;
    case 'reject':
      if (current.status !== 'PENDING_REVIEW') {
        throw new ClinicError(
          409,
          'Só é possível recusar uma clínica enviada.'
        );
      }
      data = {
        status: 'REJECTED',
        rejectionReason: input.reason,
        published: false,
      };
      break;
    case 'suspend':
      if (current.suspended) return noChange(current);
      data = { suspended: true, suspendedAt: now };
      break;
    case 'unsuspend':
      if (!current.suspended) return noChange(current);
      data = { suspended: false, suspendedAt: null };
      break;
    case 'reviewed':
      data = { needsReview: false };
      break;
  }
  const clinic = await prisma.clinic.update({ where: { id: clinicId }, data });
  const decision = DECISION_EVENTS[input.action];
  if (decision) {
    await recordAccountEvent({
      userId: clinic.ownerId,
      clinicId: clinic.id,
      type: decision,
    });
  }
  return {
    clinic,
    stoppedPaying: input.action === 'suspend' && current.status === 'APPROVED',
    resumedPaying:
      input.action === 'unsuspend' && current.status === 'APPROVED',
  };
}

function noChange(clinic: Clinic): ModerationResult {
  return { clinic, stoppedPaying: false, resumedPaying: false };
}

/**
 * Seats in use (R4a): active members and pending invitations paid by the
 * clinic, plus active members with a "Só vincular" -> "A clínica paga"
 * change waiting for their answer (the seat is held for them).
 */
export async function countUsedSeats(
  db: Pick<Prisma.TransactionClient, 'clinicMember'>,
  clinicId: string,
  now: Date = new Date()
): Promise<number> {
  return db.clinicMember.count({
    where: {
      clinicId,
      OR: [
        { status: 'ACTIVE', billing: 'CLINIC' },
        { status: 'INVITED', billing: 'CLINIC', expiresAt: { gt: now } },
        { status: 'ACTIVE', pendingBilling: 'CLINIC' },
      ],
    },
  });
}

/** Admin sets the seat limit (R4a); never below the seats in use. */
export async function setSeatLimit(
  clinicId: string,
  seatLimit: number
): Promise<Clinic> {
  return prisma.$transaction(async (tx) => {
    const clinic = await tx.clinic.findUnique({ where: { id: clinicId } });
    if (!clinic) throw new ClinicError(404, CLINIC_NOT_FOUND);
    const used = await countUsedSeats(tx, clinicId);
    if (seatLimit < used) {
      throw new ClinicError(
        422,
        `A clínica já usa ${used} vagas. Remova profissionais antes de reduzir.`
      );
    }
    return tx.clinic.update({ where: { id: clinicId }, data: { seatLimit } });
  });
}

const ADMIN_PAGE_SIZE = 20;

export type AdminClinicFilter = 'pending' | 'review' | 'approved' | 'all';

/** Admin queue (R11), paginated in the database. */
export async function listClinicsForAdmin(
  filter: AdminClinicFilter,
  page: number
) {
  const where: Prisma.ClinicWhereInput =
    filter === 'pending'
      ? { status: 'PENDING_REVIEW' }
      : filter === 'review'
        ? { status: 'APPROVED', needsReview: true }
        : filter === 'approved'
          ? { status: 'APPROVED' }
          : {};
  const [rows, total] = await Promise.all([
    prisma.clinic.findMany({
      where,
      orderBy: [{ submittedAt: 'asc' }, { createdAt: 'asc' }],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      include: {
        owner: { select: { fullName: true, email: true } },
        _count: { select: { members: { where: { status: 'ACTIVE' } } } },
      },
    }),
    prisma.clinic.count({ where }),
  ]);
  return {
    clinics: rows.map((c) => ({
      id: c.id,
      handle: c.handle,
      name: c.name,
      cnpj: c.cnpj,
      uf: c.uf,
      cityName: findCityByCode(c.uf, c.cityIbgeCode)?.name ?? '',
      street: c.street,
      number: c.number,
      neighborhood: c.neighborhood,
      cep: c.cep,
      status: c.status,
      needsReview: c.needsReview,
      suspended: c.suspended,
      published: c.published,
      seatLimit: c.seatLimit,
      activeMembers: c._count.members,
      submittedAt: c.submittedAt?.toISOString() ?? null,
      ownerName: c.owner.fullName,
      ownerEmail: c.owner.email,
    })),
    page,
    total,
    totalPages: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
  };
}

// ---------------------------------------------------------------- logo (D8)

const LOGO_SCOPE = 'clinic';

function newLogoKey(clinicId: string): string {
  return `clinics/${clinicId}/${randomUUID()}.webp`;
}

async function deleteLogoObject(key: string): Promise<void> {
  try {
    await S3Service.getInstance().deleteFile(LOGO_SCOPE, key);
  } catch (error) {
    logger.error('clinics', 'Failed to delete logo object', error);
  }
}

export async function setLogo(ownerId: string, bytes: Buffer): Promise<Clinic> {
  const clinic = await requireClinic(ownerId, 'edit');
  const image = await processPhoto(bytes);
  const key = newLogoKey(clinic.id);
  await S3Service.getInstance().uploadFile(key, image, 'image/webp');
  const updated = await prisma.clinic.update({
    where: { id: clinic.id },
    data: { logoKey: key },
  });
  if (clinic.logoKey) await deleteLogoObject(clinic.logoKey);
  return updated;
}

export async function removeLogo(ownerId: string): Promise<Clinic | null> {
  const clinic = await getOwnClinic(ownerId);
  if (!clinic?.logoKey) return clinic;
  const updated = await prisma.clinic.update({
    where: { id: clinic.id },
    data: { logoKey: null },
  });
  await deleteLogoObject(clinic.logoKey);
  return updated;
}

/** Delete a logo object during account erasure (after the rows are gone). */
export async function deleteLogoForErasure(key: string): Promise<void> {
  await deleteLogoObject(key);
}

// --------------------------------------------- cover (clinica-site, D2)

export async function setCover(
  ownerId: string,
  bytes: Buffer
): Promise<Clinic> {
  const clinic = await requireClinic(ownerId, 'edit');
  const image = await processCover(bytes);
  const key = newCoverKey(clinic.id);
  await S3Service.getInstance().uploadFile(key, image, 'image/webp');
  const updated = await prisma.clinic.update({
    where: { id: clinic.id },
    data: { coverKey: key },
  });
  if (clinic.coverKey) await deleteLogoObject(clinic.coverKey);
  return updated;
}

export async function removeCover(ownerId: string): Promise<Clinic | null> {
  const clinic = await getOwnClinic(ownerId);
  if (!clinic?.coverKey) return clinic;
  const updated = await prisma.clinic.update({
    where: { id: clinic.id },
    data: { coverKey: null },
  });
  await deleteLogoObject(clinic.coverKey);
  return updated;
}

/** S3 key of a visible clinic's cover. */
export async function getVisibleCoverKey(
  handle: string
): Promise<string | null> {
  const row = await prisma.clinic.findFirst({
    where: { ...visibleClinicWhere(new Date()), handle },
    select: { coverKey: true },
  });
  return row?.coverKey ?? null;
}

/** S3 key of a visible clinic's logo. */
export async function getVisibleLogoKey(
  handle: string
): Promise<string | null> {
  const row = await prisma.clinic.findFirst({
    where: { ...visibleClinicWhere(new Date()), handle },
    select: { logoKey: true },
  });
  return row?.logoKey ?? null;
}

export function logoPath(handle: string, logoKey: string): string {
  const version = logoKey
    .split('/')
    .pop()!
    .replace(/\.webp$/, '')
    .slice(0, 12);
  return `/api/clinicas/logo/${encodeURIComponent(handle)}?v=${version}`;
}

// ---------------------------------------------------------- public pages (R5)

export interface ClinicTeamMember {
  slug: string;
  displayName: string;
  crfa: string;
  photoUrl: string | null;
  /** Up to 3 areas, pt-BR labels (team cards). */
  specialties: string[];
  /** Details shown in the team popup on the clinic page (pt-BR labels). */
  allSpecialties: string[];
  ageGroups: string[];
  modalities: string[];
  bio: string | null;
}

export interface PublicClinicView {
  id: string;
  handle: string;
  name: string;
  cnpj: string | null;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  cep: string;
  uf: string;
  cityIbgeCode: number;
  cityName: string;
  citySlug: string;
  whatsapp: string;
  phone: string | null;
  hours: string | null;
  instagram: string | null;
  website: string | null;
  bio: string | null;
  logoUrl: string | null;
  /** Appearance (docs/specs/clinica-site). */
  theme: ClinicThemeId;
  services: string[];
  /** Ids of CLINIC_AGE_GROUPS (who the clinic serves). */
  ageGroups: string[];
  coverUrl: string | null;
  /** "Sobre" tab (docs/specs/clinica-site, R6). */
  story: string | null;
  foundedYear: number | null;
  techLead: { name: string; crfa: string } | null;
  amenities: string[];
  photos: { id: string; url: string }[];
  updatedAt: Date;
  team: ClinicTeamMember[];
}

const PUBLIC_CLINIC_SELECT = {
  id: true,
  handle: true,
  name: true,
  cnpj: true,
  showCnpj: true,
  street: true,
  number: true,
  complement: true,
  neighborhood: true,
  cep: true,
  uf: true,
  cityIbgeCode: true,
  whatsapp: true,
  phone: true,
  hours: true,
  instagram: true,
  website: true,
  bio: true,
  logoKey: true,
  theme: true,
  services: true,
  ageGroups: true,
  coverKey: true,
  story: true,
  foundedYear: true,
  techLeadName: true,
  techLeadCrfa: true,
  amenities: true,
  photoKeys: true,
  updatedAt: true,
} satisfies Prisma.ClinicSelect;

type PublicClinicRow = Prisma.ClinicGetPayload<{
  select: typeof PUBLIC_CLINIC_SELECT;
}>;

function toPublicClinic(
  row: PublicClinicRow,
  team: ClinicTeamMember[],
  /** Preview: images through the authorised preview route (D: preview). */
  imageUrl?: (kind: 'logo' | 'capa' | 'foto', key: string) => string
): PublicClinicView {
  const city = findCityByCode(row.uf, row.cityIbgeCode);
  return {
    id: row.id,
    handle: row.handle,
    name: row.name,
    cnpj: row.showCnpj ? row.cnpj : null,
    street: row.street,
    number: row.number,
    complement: row.complement,
    neighborhood: row.neighborhood,
    cep: row.cep,
    uf: row.uf,
    cityIbgeCode: row.cityIbgeCode,
    cityName: city?.name ?? '',
    citySlug: city?.slug ?? '',
    whatsapp: row.whatsapp,
    phone: row.phone,
    hours: row.hours,
    instagram: row.instagram,
    website: row.website,
    bio: row.bio,
    logoUrl: row.logoKey
      ? (imageUrl?.('logo', row.logoKey) ?? logoPath(row.handle, row.logoKey))
      : null,
    theme: row.theme,
    services: knownServices(row.services),
    ageGroups: knownAgeGroups(row.ageGroups),
    coverUrl: row.coverKey
      ? (imageUrl?.('capa', row.coverKey) ??
        coverPath(row.handle, row.coverKey))
      : null,
    story: row.story,
    foundedYear: row.foundedYear,
    techLead:
      row.techLeadName && row.techLeadCrfa
        ? { name: row.techLeadName, crfa: row.techLeadCrfa }
        : null,
    amenities: knownAmenities(row.amenities),
    photos: (row.photoKeys ?? []).map((key) => ({
      id: spacePhotoId(key),
      url: imageUrl?.('foto', key) ?? spacePhotoPath(row.handle, key),
    })),
    updatedAt: row.updatedAt,
    team,
  };
}

/** Team shown on the clinic page: active members with a visible profile (D5). */
async function visibleTeam(clinicId: string): Promise<ClinicTeamMember[]> {
  const visible = visibleProfileWhere(new Date());
  const profiles = await prisma.publicProfile.findMany({
    where: {
      ...visible,
      user: {
        AND: [
          visible.user as Prisma.UserWhereInput,
          { clinicMemberships: { some: { clinicId, status: 'ACTIVE' } } },
        ],
      },
    },
    select: {
      slug: true,
      displayName: true,
      crfa: true,
      photoKey: true,
      specialties: true,
      ageGroups: true,
      modalities: true,
      bio: true,
    },
    orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
    take: 60,
  });
  return profiles
    .filter((p): p is typeof p & { slug: string } => !!p.slug)
    .map((p) => ({
      slug: p.slug,
      displayName: p.displayName,
      crfa: p.crfa,
      photoUrl: p.photoKey ? photoPath(p.slug, p.photoKey) : null,
      specialties: p.specialties.slice(0, 3).map(specialtyLabel),
      allSpecialties: p.specialties.map(specialtyLabel),
      ageGroups: p.ageGroups.map(ageGroupLabel),
      modalities: p.modalities.map(modalityLabel),
      bio: p.bio,
    }));
}

export async function getVisibleClinicByHandle(
  handle: string
): Promise<PublicClinicView | null> {
  const row = await prisma.clinic.findFirst({
    where: { ...visibleClinicWhere(new Date()), handle },
    select: PUBLIC_CLINIC_SELECT,
  });
  if (!row) return null;
  return toPublicClinic(row, await visibleTeam(row.id));
}

export interface ClinicCard {
  handle: string;
  name: string;
  neighborhood: string;
  logoUrl: string | null;
  teamSize: number;
}

/** Visible clinics of a city (R8), without the team list. */
export async function listCityClinics(
  uf: string,
  cityIbgeCode: number
): Promise<ClinicCard[]> {
  const rows = await prisma.clinic.findMany({
    where: { ...visibleClinicWhere(new Date()), uf, cityIbgeCode },
    select: {
      handle: true,
      name: true,
      neighborhood: true,
      logoKey: true,
      _count: { select: { members: { where: { status: 'ACTIVE' } } } },
    },
    orderBy: [{ approvedAt: 'asc' }, { id: 'asc' }],
    take: 30,
  });
  return rows.map((r) => ({
    handle: r.handle,
    name: r.name,
    neighborhood: r.neighborhood,
    logoUrl: r.logoKey ? logoPath(r.handle, r.logoKey) : null,
    teamSize: r._count.members,
  }));
}

/** Clinics shown on a professional's profile ("Atende em", R7). */
export async function listClinicsOfProfessional(
  userId: string
): Promise<{ handle: string; name: string }[]> {
  return prisma.clinic.findMany({
    where: {
      ...visibleClinicWhere(new Date()),
      members: { some: { userId, status: 'ACTIVE' } },
    },
    select: { handle: true, name: true },
    orderBy: { name: 'asc' },
    take: 5,
  });
}

/** Clinics shown on a profile page ("Atende em", R7), by username. */
export async function listClinicsOfProfileSlug(
  slug: string
): Promise<{ handle: string; name: string }[]> {
  return prisma.clinic.findMany({
    where: {
      ...visibleClinicWhere(new Date()),
      members: {
        some: { status: 'ACTIVE', user: { publicProfile: { slug } } },
      },
    },
    select: { handle: true, name: true },
    orderBy: { name: 'asc' },
    take: 5,
  });
}

/** Sitemap entries for visible clinics (R9). */
export async function listSitemapClinics(): Promise<
  { handle: string; updatedAt: Date }[]
> {
  return prisma.clinic.findMany({
    where: visibleClinicWhere(new Date()),
    select: { handle: true, updatedAt: true },
    orderBy: { handle: 'asc' },
    take: 5000,
  });
}

/** Whether the owner's clinic is live right now (for the panel). */
export async function isClinicVisible(clinicId: string): Promise<boolean> {
  return (
    (await prisma.clinic.count({
      where: { id: clinicId, ...visibleClinicWhere(new Date()) },
    })) > 0
  );
}

// ------------------------------------------------- preview (owner, admin)

export interface ClinicPreview {
  view: PublicClinicView;
  status: Clinic['status'];
  published: boolean;
  suspended: boolean;
  needsReview: boolean;
  visible: boolean;
}

/**
 * Who may preview a clinic page whatever its status: its owner, or an admin
 * (real database role, so "Ver como" never grants it). Null when neither.
 */
export async function previewAccess(
  clerkUserId: string,
  clinicId: string
): Promise<{ clinicId: string; isOwner: boolean } | null> {
  const [user, clinic] = await Promise.all([
    prisma.user.findUnique({
      where: { clerkUserId },
      select: { id: true, role: true },
    }),
    prisma.clinic.findUnique({
      where: { id: clinicId },
      select: { id: true, ownerId: true },
    }),
  ]);
  if (!user || !clinic) return null;
  const isOwner = clinic.ownerId === user.id;
  const administers =
    !isOwner && (await findManagedClinic(user.id))?.clinic.id === clinic.id;
  return user.role === 'ADMIN' || isOwner || administers
    ? { clinicId: clinic.id, isOwner }
    : null;
}

/** The clinic page exactly as it would look, before approval or publishing. */
export async function getClinicPreview(
  clinicId: string
): Promise<ClinicPreview | null> {
  const row = await prisma.clinic.findUnique({
    where: { id: clinicId },
    select: {
      ...PUBLIC_CLINIC_SELECT,
      status: true,
      published: true,
      suspended: true,
      needsReview: true,
    },
  });
  if (!row) return null;
  const version = (key: string) =>
    key
      .split('/')
      .pop()!
      .replace(/\.webp$/, '')
      .slice(-12);
  const view = toPublicClinic(row, await visibleTeam(row.id), (kind, key) =>
    kind === 'foto'
      ? `/api/previa/clinica/${encodeURIComponent(row.id)}/foto-${spacePhotoId(key)}`
      : `/api/previa/clinica/${encodeURIComponent(row.id)}/${kind}?v=${version(key)}`
  );
  return {
    view,
    status: row.status,
    published: row.published,
    suspended: row.suspended,
    needsReview: row.needsReview,
    visible: await isClinicVisible(row.id),
  };
}

/**
 * S3 key of a clinic image for the preview (no visibility rule): 'logo',
 * 'capa' or 'foto-<photoId>'.
 */
export async function getPreviewImageKey(
  clinicId: string,
  kind: string
): Promise<string | null> {
  const row = await prisma.clinic.findUnique({
    where: { id: clinicId },
    select: { logoKey: true, coverKey: true, photoKeys: true },
  });
  if (!row) return null;
  if (kind === 'logo') return row.logoKey;
  if (kind === 'capa') return row.coverKey;
  if (kind.startsWith('foto-')) {
    const id = kind.slice('foto-'.length);
    return row.photoKeys.find((k) => spacePhotoId(k) === id) ?? null;
  }
  return null;
}

// --------------------------------- photos of the space (clinica-site, R6)

const TOO_MANY_PHOTOS = `A clínica pode ter até ${MAX_CLINIC_PHOTOS} fotos. Remova uma antes.`;

export async function addSpacePhoto(
  ownerId: string,
  bytes: Buffer
): Promise<Clinic> {
  const clinic = await requireClinic(ownerId, 'edit');
  if (clinic.photoKeys.length >= MAX_CLINIC_PHOTOS) {
    throw new ClinicError(422, TOO_MANY_PHOTOS);
  }
  const image = await processSpacePhoto(bytes);
  const key = newSpacePhotoKey(clinic.id);
  await S3Service.getInstance().uploadFile(key, image, 'image/webp');
  try {
    // Limit checked again under a row lock: two uploads at once cannot pass 4.
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "public"."clinics" WHERE "id" = ${clinic.id} FOR UPDATE`;
      const current = await tx.clinic.findUniqueOrThrow({
        where: { id: clinic.id },
        select: { photoKeys: true },
      });
      if (current.photoKeys.length >= MAX_CLINIC_PHOTOS) {
        throw new ClinicError(422, TOO_MANY_PHOTOS);
      }
      return tx.clinic.update({
        where: { id: clinic.id },
        data: { photoKeys: [...current.photoKeys, key] },
      });
    });
  } catch (error) {
    await deleteLogoObject(key);
    throw error;
  }
}

export async function removeSpacePhoto(
  ownerId: string,
  photoId: string
): Promise<Clinic> {
  const clinic = await requireClinic(ownerId, 'edit');
  const key = clinic.photoKeys.find((k) => spacePhotoId(k) === photoId);
  if (!key) throw new ClinicError(404, 'Foto não encontrada.');
  const updated = await prisma.clinic.update({
    where: { id: clinic.id },
    data: { photoKeys: clinic.photoKeys.filter((k) => k !== key) },
  });
  await deleteLogoObject(key);
  return updated;
}

/**
 * New order of the photos (first = first slide on the page). The list must
 * hold exactly the current photos; checked under a row lock so an upload or
 * removal in another tab cannot be lost or brought back.
 */
export async function reorderSpacePhotos(
  ownerId: string,
  order: string[]
): Promise<Clinic> {
  const clinic = await requireClinic(ownerId, 'edit');
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "public"."clinics" WHERE "id" = ${clinic.id} FOR UPDATE`;
    const { photoKeys } = await tx.clinic.findUniqueOrThrow({
      where: { id: clinic.id },
      select: { photoKeys: true },
    });
    const byId = new Map(photoKeys.map((k) => [spacePhotoId(k), k]));
    if (
      order.length !== photoKeys.length ||
      !order.every((id) => byId.has(id))
    ) {
      throw new ClinicError(
        409,
        'As fotos mudaram em outra janela. Recarregue a página.'
      );
    }
    return tx.clinic.update({
      where: { id: clinic.id },
      data: { photoKeys: order.map((id) => byId.get(id)!) },
    });
  });
}

/** S3 key of a photo of a visible clinic. */
export async function getVisibleSpacePhotoKey(
  handle: string,
  photoId: string
): Promise<string | null> {
  const row = await prisma.clinic.findFirst({
    where: { ...visibleClinicWhere(new Date()), handle },
    select: { photoKeys: true },
  });
  return row?.photoKeys.find((k) => spacePhotoId(k) === photoId) ?? null;
}

/** S3 key of one of the owner's photos (panel preview). */
export async function getOwnSpacePhotoKey(
  ownerId: string,
  photoId: string
): Promise<string | null> {
  const clinic = await getOwnClinic(ownerId);
  return clinic?.photoKeys.find((k) => spacePhotoId(k) === photoId) ?? null;
}
