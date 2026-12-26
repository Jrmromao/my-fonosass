#!/usr/bin/env node
// Dummy public profiles for UAT (perfil público), in every state, so the
// city pages and /@usuario have data to look at.
//
//   node scripts/seed-uat-profiles.mjs           # create or refresh
//   node scripts/seed-uat-profiles.mjs --remove  # delete them all
//
// Uses DATABASE_URL from .env (the preview database). Refuses to run against
// the production Supabase project. Every row is marked: users have
// clerkUserId "seed_uat_*" and example.com e-mails; usernames start with
// "teste."; WhatsApp numbers are 9 0000-00xx (not real lines). No photos
// (uploading would need the S3 bucket).
import { PrismaClient } from '@prisma/client';

const PROD_REF = 'yqpdyffgqqxanmyaclrd';
const url = process.env.DATABASE_URL ?? '';
if (!url || url.includes(PROD_REF)) {
  console.error('Recusado: DATABASE_URL vazio ou aponta para produção.');
  process.exit(1);
}

const prisma = new PrismaClient();
const PREFIX = 'seed_uat_';
const DF = 5300108;
const FLORIPA = 4205407;
const SAO_PAULO = 3550308;

const BIO_NOTE = '\n\nPerfil de demonstração do ambiente de testes.';

/** state: visible | unpublished | inactive | past_due | expired | blocked */
const PROFILES = [
  // Brasília/DF: visible ones (the city page lists these)
  { username: 'teste.ana.costa', name: 'Ana Costa', uf: 'DF', city: DF, nb: 'Asa Sul', sp: ['LINGUAGEM', 'FALA'], ag: ['BEBES', 'CRIANCAS'], mo: ['PRESENCIAL', 'ONLINE'], bio: 'Atendo crianças com atraso de fala e linguagem, com sessões lúdicas e orientação aos pais.' },
  { username: 'teste.beatriz.lima', name: 'Beatriz Lima', uf: 'DF', city: DF, nb: 'Águas Claras', sp: ['TEA', 'LINGUAGEM'], ag: ['CRIANCAS', 'ADOLESCENTES'], mo: ['PRESENCIAL'], bio: 'Trabalho com crianças e adolescentes no espectro autista, com comunicação alternativa quando necessário.' },
  { username: 'teste.carla.mendes', name: 'Carla Mendes', uf: 'DF', city: DF, nb: 'Lago Norte', sp: ['VOZ'], ag: ['ADULTOS'], mo: ['ONLINE'], bio: 'Atendimento de voz para professores, cantores e profissionais que usam muito a voz.' },
  { username: 'teste.daniela.rocha', name: 'Daniela Rocha', uf: 'DF', city: DF, sp: ['DISFAGIA', 'NEUROLOGIA'], ag: ['ADULTOS', 'IDOSOS'], mo: ['DOMICILIO'] },
  { username: 'teste.eduardo.alves', name: 'Eduardo Alves', uf: 'DF', city: DF, nb: 'Taguatinga', sp: ['AUDIOLOGIA', 'APRENDIZAGEM'], ag: ['CRIANCAS'], mo: ['PRESENCIAL', 'ONLINE'], bio: 'Avaliação e terapia do processamento auditivo e dificuldades de aprendizagem.' },
  { username: 'teste.fernanda.dias', name: 'Fernanda Dias', uf: 'DF', city: DF, nb: 'Sudoeste', sp: ['MOTRICIDADE_OROFACIAL', 'FLUENCIA'], ag: ['BEBES', 'CRIANCAS'], mo: ['PRESENCIAL'] },
  // Brasília/DF: hidden in different ways (must NOT appear on the city page)
  { username: 'teste.gabriela.nunes', name: 'Gabriela Nunes', uf: 'DF', city: DF, sp: ['FALA'], ag: ['CRIANCAS'], mo: ['ONLINE'], state: 'unpublished' },
  { username: 'teste.helena.prado', name: 'Helena Prado', uf: 'DF', city: DF, sp: ['LINGUAGEM'], ag: ['CRIANCAS'], mo: ['PRESENCIAL'], state: 'inactive' },
  { username: 'teste.isabela.reis', name: 'Isabela Reis', uf: 'DF', city: DF, sp: ['TEA'], ag: ['CRIANCAS'], mo: ['PRESENCIAL'], state: 'past_due' },
  { username: 'teste.julia.campos', name: 'Júlia Campos', uf: 'DF', city: DF, sp: ['VOZ'], ag: ['ADULTOS'], mo: ['ONLINE'], state: 'expired' },
  { username: 'teste.karina.souza', name: 'Karina Souza', uf: 'DF', city: DF, sp: ['FALA'], ag: ['CRIANCAS'], mo: ['PRESENCIAL'], state: 'blocked' },
  // Other cities
  { username: 'teste.luana.martins', name: 'Luana Martins', uf: 'SC', city: FLORIPA, nb: 'Trindade', sp: ['LINGUAGEM', 'TEA'], ag: ['CRIANCAS'], mo: ['PRESENCIAL', 'ONLINE'], bio: 'Fonoaudiologia infantil em Florianópolis, com foco em linguagem e autismo.' },
  { username: 'teste.mariana.silva', name: 'Mariana Silva', uf: 'SC', city: FLORIPA, sp: ['FALA'], ag: ['CRIANCAS'], mo: ['DOMICILIO'] },
  { username: 'teste.natalia.ferreira', name: 'Natália Ferreira', uf: 'SP', city: SAO_PAULO, nb: 'Vila Mariana', sp: ['DISFAGIA'], ag: ['BEBES'], mo: ['PRESENCIAL'], bio: 'Amamentação, introdução alimentar e disfagia infantil.' },
];

const SUBSCRIPTION = {
  visible: { status: 'ACTIVE', days: 30 },
  unpublished: { status: 'ACTIVE', days: 30 },
  blocked: { status: 'ACTIVE', days: 30 },
  inactive: { status: 'INACTIVE', days: 30 },
  past_due: { status: 'PAST_DUE', days: 30 },
  expired: { status: 'ACTIVE', days: -1 },
};

async function remove() {
  const users = await prisma.user.findMany({
    where: { clerkUserId: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  await prisma.$transaction([
    prisma.consentAuditLog.deleteMany({ where: { consentRecord: { userId: { in: ids } } } }),
    prisma.consentRecord.deleteMany({ where: { userId: { in: ids } } }),
    prisma.subscription.deleteMany({ where: { userId: { in: ids } } }),
    prisma.publicProfile.deleteMany({ where: { userId: { in: ids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return ids.length;
}

async function seed() {
  const removed = await remove();
  let n = 0;
  for (const [i, p] of PROFILES.entries()) {
    n += 1;
    const state = p.state ?? 'visible';
    const sub = SUBSCRIPTION[state];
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
        status: sub.status,
        currentPeriodEnd: new Date(Date.now() + sub.days * 86_400_000),
      },
    });
    const profile = await prisma.publicProfile.create({
      data: {
        userId: user.id,
        slug: p.username,
        displayName: p.name,
        crfa: `5-${90000 + n}`,
        uf: p.uf,
        cityIbgeCode: p.city,
        neighborhood: p.nb ?? null,
        specialties: p.sp,
        ageGroups: p.ag,
        modalities: p.mo,
        bio: p.bio ? p.bio + BIO_NOTE : null,
        whatsapp: `61900000${String(10 + i).padStart(3, '0')}`,
        published: state !== 'unpublished',
        publishedAt: state !== 'unpublished' ? new Date(Date.now() - n * 60_000) : null,
        moderationBlocked: state === 'blocked',
      },
    });
    // Shared /@ namespace (docs/specs/clinicas, D2).
    await prisma.publicHandle.create({
      data: { handle: p.username, kind: 'PROFILE', profileId: profile.id },
    });
  }
  return { removed, created: n };
}

try {
  if (process.argv.includes('--remove')) {
    console.log(`Removidos: ${await remove()} perfis de teste.`);
  } else {
    const { removed, created } = await seed();
    console.log(`Perfis de teste: ${removed} antigos removidos, ${created} criados.`);
  }
} finally {
  await prisma.$disconnect();
}
