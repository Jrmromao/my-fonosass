/**
 * Every clinic route against the wrong role (docs/specs/historico-conta, R5),
 * on a real Postgres. Only the session is faked: the guard hands the route a
 * professional of the team, or a stranger.
 */
process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';

jest.unmock('@prisma/client');
jest.mock('server-only', () => ({}));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/services/S3Service', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      uploadFile: async () => ({}),
      deleteFile: async () => undefined,
    }),
  },
}));
jest.mock('@/services/emailService', () => ({ EmailService: {} }));
let mockUserId = '';
jest.mock('@/lib/clinics/routeGuard', () => ({
  ...jest.requireActual('@/lib/clinics/routeGuard'),
  guardClinicRoute: async () => ({
    user: { id: mockUserId },
    clerkUserId: `clerk_${mockUserId}`,
  }),
  getVerifiedPrimaryEmail: async () => null,
}));

import { PrismaClient } from '@prisma/client';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});
const PREFIX = 'perm_docker_';
const API = path.join(process.cwd(), 'app/api/painel');

type Handler = (request: Request, context: unknown) => Promise<Response>;
interface Case {
  file: string;
  method: string;
  body?: () => BodyInit;
  query?: string;
}

const ids = {
  clinic: '',
  member: '',
  owner: '',
  pro: '',
  stranger: '',
  admin: '',
  adminMember: '',
};
let png: Buffer;

const json = (value: unknown) => () => JSON.stringify(value);
const upload = () => {
  const form = new FormData();
  const file = new File([new Uint8Array(png)], 'a.png', { type: 'image/png' });
  form.set('foto', file);
  form.set('logo', file);
  form.set('cover', file);
  return form;
};

const CLINIC_DATA = {
  name: 'Clínica Invadida',
  handle: 'clinica.invadida',
  cnpj: '11222333000181',
  showCnpj: false,
  cep: '89700000',
  street: 'Rua A',
  number: '1',
  neighborhood: 'Centro',
  uf: 'SC',
  cityIbgeCode: 4204301,
  whatsapp: '49999991234',
};

/** Responsible-only actions: a professional and a stranger must get nothing. */
const RESPONSIBLE: Case[] = [
  { file: 'clinica/route.ts', method: 'GET' },
  {
    file: 'clinica/enviar/route.ts',
    method: 'POST',
    body: json({ consent: true }),
  },
  { file: 'clinica/despublicar/route.ts', method: 'POST' },
  {
    file: 'clinica/convites/route.ts',
    method: 'POST',
    body: json({ email: 'x@example.com', billing: 'SELF' }),
  },
  { file: 'clinica/convites/[id]/reenviar/route.ts', method: 'POST' },
  {
    file: 'clinica/equipe/[memberId]/route.ts',
    method: 'PATCH',
    body: json({ billing: 'SELF' }),
  },
  { file: 'clinica/equipe/[memberId]/route.ts', method: 'DELETE' },
  { file: 'clinica/fotos/route.ts', method: 'POST', body: upload },
  {
    file: 'clinica/fotos/route.ts',
    method: 'PUT',
    body: json({ order: ['0b8f0c52-6f4e-4a0e-9a57-3f1f6c9d2b10'] }),
  },
  { file: 'clinica/fotos/[photoId]/route.ts', method: 'GET' },
  { file: 'clinica/fotos/[photoId]/route.ts', method: 'DELETE' },
  { file: 'clinica/capa/route.ts', method: 'GET' },
  { file: 'clinica/capa/route.ts', method: 'POST', body: upload },
  { file: 'clinica/capa/route.ts', method: 'DELETE' },
  { file: 'clinica/logo/route.ts', method: 'GET' },
  { file: 'clinica/logo/route.ts', method: 'POST', body: upload },
  { file: 'clinica/logo/route.ts', method: 'DELETE' },
  { file: 'clinica/cliques/route.ts', method: 'GET' },
  { file: 'clinica/historico/route.ts', method: 'GET' },
  {
    file: 'clinica/equipe/[memberId]/papel/route.ts',
    method: 'PATCH',
    body: json({ role: 'ADMIN' }),
  },
];

/** What an administrator must still be refused: money, identity, roles. */
const NOT_FOR_ADMIN: Case[] = [
  {
    file: 'clinica/enviar/route.ts',
    method: 'POST',
    body: json({ consent: true }),
  },
  { file: 'clinica/despublicar/route.ts', method: 'POST' },
  {
    file: 'clinica/convites/route.ts',
    method: 'POST',
    body: json({ email: 'x@example.com', billing: 'CLINIC' }),
  },
  {
    file: 'clinica/equipe/[memberId]/route.ts',
    method: 'PATCH',
    body: json({ billing: 'CLINIC' }),
  },
  {
    file: 'clinica/equipe/[memberId]/papel/route.ts',
    method: 'PATCH',
    body: json({ role: 'ADMIN' }),
  },
  {
    file: 'clinica/route.ts',
    method: 'PUT',
    body: json({ ...CLINIC_DATA, handle: 'clinica.tomada' }),
  },
];

/** A member's own actions: a stranger must get nothing. */
const MEMBER_ONLY: Case[] = [
  { file: 'clinicas/[id]/sair/route.ts', method: 'POST' },
  {
    file: 'clinicas/[id]/continuar/route.ts',
    method: 'POST',
    body: json({ choice: 'FREE_ACCOUNT' }),
  },
  { file: 'clinicas/[id]/manter-assinatura/route.ts', method: 'POST' },
];

// Anyone filling the form may ask if a clinic name is free; and creating a
// clinic (PUT) makes the caller responsible for her own, never someone else's.
const OPEN = ['clinica/usuario/route.ts GET', 'clinica/route.ts PUT'];

async function call(item: Case) {
  const route = require(path.join(API, item.file)) as Record<string, Handler>;
  const body = item.body?.();
  const request = new Request(`http://localhost/api${item.query ?? ''}`, {
    method: item.method,
    ...(body ? { body } : {}),
  });
  const params = Promise.resolve({
    id: item.file.startsWith('clinicas/') ? ids.clinic : ids.member,
    memberId: ids.member,
    photoId: 'abcdefgh12345678',
  });
  return route[item.method](request, { params });
}

const snapshot = async () => ({
  clinic: await prisma.clinic.findUniqueOrThrow({ where: { id: ids.clinic } }),
  members: await prisma.clinicMember.findMany({
    where: { clinicId: ids.clinic },
  }),
});

async function cleanup() {
  const users = await prisma.user.findMany({
    where: { clerkUserId: { startsWith: PREFIX } },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);
  await prisma.accountEvent.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.clinic.deleteMany({ where: { ownerId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

beforeAll(async () => {
  await cleanup();
  png = await sharp({
    create: { width: 800, height: 600, channels: 3, background: '#336699' },
  })
    .png()
    .toBuffer();
  const user = (name: string) =>
    prisma.user.create({
      data: {
        clerkUserId: `${PREFIX}${name}`,
        email: `${PREFIX}${name}@example.com`,
        fullName: name,
      },
    });
  ids.owner = (await user('owner')).id;
  ids.pro = (await user('pro')).id;
  ids.stranger = (await user('stranger')).id;
  ids.admin = (await user('admin')).id;
  const clinic = await prisma.clinic.create({
    data: {
      ...CLINIC_DATA,
      name: 'Clínica Segura',
      handle: 'clinica.segura',
      ownerId: ids.owner,
      status: 'APPROVED',
      published: true,
    },
  });
  ids.clinic = clinic.id;
  ids.adminMember = (
    await prisma.clinicMember.create({
      data: {
        clinicId: clinic.id,
        userId: ids.admin,
        status: 'ACTIVE',
        billing: 'SELF',
        role: 'ADMIN',
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    })
  ).id;
  ids.member = (
    await prisma.clinicMember.create({
      data: {
        clinicId: clinic.id,
        userId: ids.pro,
        status: 'ACTIVE',
        billing: 'SELF',
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    })
  ).id;
});
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('clinic routes by role', () => {
  it('should have every clinic route listed here', () => {
    const files = ['clinica', 'clinicas'].flatMap((dir) =>
      (readdirSync(path.join(API, dir), { recursive: true }) as string[])
        .filter((f) => f.endsWith('route.ts'))
        .map((f) => `${dir}/${f}`)
    );
    const listed = [...RESPONSIBLE, ...MEMBER_ONLY].map((c) => c.file);
    listed.push(...OPEN.map((o) => o.split(' ')[0]));
    expect([...new Set(listed)].sort()).toEqual(files.sort());
  });

  describe.each(['pro', 'stranger'] as const)('as %s', (role) => {
    it.each(RESPONSIBLE.map((c) => [`${c.method} ${c.file}`, c] as const))(
      'should get nothing from %s',
      async (_name, item) => {
        mockUserId = ids[role];
        const before = await snapshot();
        const response = await call(item);
        const text = await response.text();

        expect(await snapshot()).toEqual(before);
        expect(text).not.toContain('clinica.segura');
        expect(text).not.toContain(ids.clinic);
        // A refusal (403/404), not a rejected body: 400 would prove nothing.
        // Only "my clinic" answers 200, with nothing in it.
        if (item.file === 'clinica/route.ts') {
          expect(JSON.parse(text).data ?? null).toBeNull();
        } else {
          expect([403, 404]).toContain(response.status);
        }
      }
    );
  });

  it.each(MEMBER_ONLY.map((c) => [c.file, c] as const))(
    'should refuse a stranger on %s',
    async (_name, item) => {
      mockUserId = ids.stranger;
      const before = await snapshot();
      const response = await call(item);

      expect([403, 404, 409]).toContain(response.status);
      expect(await snapshot()).toEqual(before);
    }
  );

  it.each(NOT_FOR_ADMIN.map((c) => [`${c.method} ${c.file}`, c] as const))(
    'should refuse an administrator on %s',
    async (_name, item) => {
      mockUserId = ids.admin;
      const before = await snapshot();
      const response = await call(item);

      expect(response.status).toBe(403);
      expect(await snapshot()).toEqual(before);
    }
  );

  it('should let an administrator read the clinic, without payment details', async () => {
    mockUserId = ids.admin;
    const response = await call({ file: 'clinica/route.ts', method: 'GET' });
    const { data } = await response.json();

    expect(response.status).toBe(200);
    expect(data.role).toBe('admin');
    expect(data.clinic.handle).toBe('clinica.segura');
    for (const member of data.team.members) {
      expect(member.ownSubscriptionEndsAt).toBeNull();
    }
  });

  it('should end the role together with the membership', async () => {
    mockUserId = ids.admin;
    await call({ file: 'clinicas/[id]/sair/route.ts', method: 'POST' });
    const response = await call({ file: 'clinica/route.ts', method: 'GET' });

    expect((await response.json()).data ?? null).toBeNull();
  });
});
