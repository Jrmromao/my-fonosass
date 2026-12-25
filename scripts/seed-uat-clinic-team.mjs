#!/usr/bin/env node
// Dummy team for a UAT clinic, so the clinic page has a populated "Equipe".
//
//   node --env-file=.env scripts/seed-uat-clinic-team.mjs [handle]           # create or refresh
//   node --env-file=.env scripts/seed-uat-clinic-team.mjs [handle] --remove  # delete them
//
// Default handle: talkfonoaudiologia. Uses DATABASE_URL from .env (the
// preview database) and refuses to run against the production Supabase
// project. Every row is marked: users have clerkUserId "seed_team_*" and
// example.com e-mails; usernames start with "teste."; WhatsApp numbers are
// 9 0000-00xx (not real lines). No photos (that would need the S3 bucket).
//
// Members are linked as "Só vincular" (billing SELF) with their own test
// subscription, so they use none of the clinic's paid seats and the daily
// clinic job has nothing to e-mail them about.
import { PrismaClient } from '@prisma/client';

const PROD_REF = 'yqpdyffgqqxanmyaclrd';
const url = process.env.DATABASE_URL ?? '';
if (!url || url.includes(PROD_REF)) {
  console.error('Recusado: DATABASE_URL vazio ou aponta para produção.');
  process.exit(1);
}

const args = process.argv.slice(2);
const handle = args.find((a) => !a.startsWith('--')) ?? 'talkfonoaudiologia';
const removeOnly = args.includes('--remove');

const prisma = new PrismaClient();
const PREFIX = 'seed_team_';
const BIO_NOTE = '\n\nPerfil de demonstração do ambiente de testes.';

const TEAM = [
  {
    username: 'teste.renata.vieira',
    name: 'Renata Vieira',
    sp: ['LINGUAGEM', 'FALA', 'TEA'],
    ag: ['BEBES', 'CRIANCAS'],
    mo: ['PRESENCIAL', 'ONLINE'],
    bio: 'Atendo crianças pequenas com atraso de fala e linguagem, com sessões lúdicas e orientação próxima aos pais.',
  },
  {
    username: 'teste.paula.moreira',
    name: 'Paula Moreira',
    sp: ['TEA', 'LINGUAGEM'],
    ag: ['CRIANCAS', 'ADOLESCENTES'],
    mo: ['PRESENCIAL'],
    bio: 'Trabalho com crianças e adolescentes no espectro autista, usando comunicação alternativa quando necessário.',
  },
  {
    username: 'teste.marcos.teixeira',
    name: 'Marcos Teixeira',
    sp: ['FLUENCIA', 'VOZ'],
    ag: ['ADOLESCENTES', 'ADULTOS'],
    mo: ['PRESENCIAL', 'ONLINE'],
    bio: 'Gagueira e voz: atendo adolescentes e adultos, inclusive professores e profissionais que usam muito a voz.',
  },
  {
    username: 'teste.camila.borges',
    name: 'Camila Borges',
    sp: ['APRENDIZAGEM', 'AUDIOLOGIA'],
    ag: ['CRIANCAS'],
    mo: ['PRESENCIAL'],
    bio: 'Avaliação e terapia de dificuldades de leitura, escrita e processamento auditivo.',
  },
  {
    username: 'teste.lucia.fontana',
    name: 'Lúcia Fontana',
    sp: ['DISFAGIA', 'MOTRICIDADE_OROFACIAL', 'NEUROLOGIA'],
    ag: ['ADULTOS', 'IDOSOS'],
    mo: ['PRESENCIAL', 'DOMICILIO'],
    bio: 'Deglutição e comunicação após AVC e em condições neurológicas, com atendimento domiciliar.',
  },
];

async function remove() {
  const users = await prisma.user.findMany({
    where: { clerkUserId: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  // Profiles cascade to public_handles; memberships cascade with the user.
  await prisma.$transaction([
    prisma.consentAuditLog.deleteMany({
      where: { consentRecord: { userId: { in: ids } } },
    }),
    prisma.consentRecord.deleteMany({ where: { userId: { in: ids } } }),
    prisma.clinicMember.deleteMany({ where: { userId: { in: ids } } }),
    prisma.subscription.deleteMany({ where: { userId: { in: ids } } }),
    prisma.publicProfile.deleteMany({ where: { userId: { in: ids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return ids.length;
}

async function seed() {
  const clinic = await prisma.clinic.findUnique({
    where: { handle },
    select: { id: true, uf: true, cityIbgeCode: true, neighborhood: true },
  });
  if (!clinic) throw new Error(`Clínica @${handle} não encontrada.`);

  const removed = await remove();
  const now = new Date();
  for (const [i, p] of TEAM.entries()) {
    const user = await prisma.user.create({
      data: {
        clerkUserId: `${PREFIX}${p.username}`,
        email: `${p.username}@example.com`,
        fullName: p.name,
      },
    });
    await prisma.subscription.create({
      data: {
        userId: user.id,
        tier: 'PRO',
        status: 'ACTIVE',
        currentPeriodEnd: new Date(now.getTime() + 365 * 86_400_000),
      },
    });
    const profile = await prisma.publicProfile.create({
      data: {
        userId: user.id,
        slug: p.username,
        displayName: p.name,
        crfa: `3-${80100 + i}`,
        uf: clinic.uf,
        cityIbgeCode: clinic.cityIbgeCode,
        neighborhood: clinic.neighborhood,
        specialties: p.sp,
        ageGroups: p.ag,
        modalities: p.mo,
        bio: p.bio + BIO_NOTE,
        whatsapp: `49900000${String(50 + i).padStart(3, '0')}`,
        published: true,
        publishedAt: new Date(now.getTime() - (i + 1) * 60_000),
      },
    });
    await prisma.publicHandle.create({
      data: { handle: p.username, kind: 'PROFILE', profileId: profile.id },
    });
    await prisma.clinicMember.create({
      data: {
        clinicId: clinic.id,
        userId: user.id,
        status: 'ACTIVE',
        billing: 'SELF',
        invitedAt: now,
        acceptedAt: now,
        expiresAt: now,
      },
    });
  }
  return { removed, created: TEAM.length };
}

try {
  if (removeOnly) {
    console.log(`Removidos: ${await remove()} membros de teste.`);
  } else {
    const { removed, created } = await seed();
    console.log(
      `Equipe de teste em @${handle}: ${removed} antigos removidos, ${created} criados.`
    );
  }
} finally {
  await prisma.$disconnect();
}
