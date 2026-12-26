#!/usr/bin/env node
// Test subscriptions on UAT (no Stripe, no charge), for prototypes.
//
//   node --env-file=.env scripts/uat-test-subscription.mjs pessoa@exemplo.com [outra@...] [--days=90]
//   node --env-file=.env scripts/uat-test-subscription.mjs --remove pessoa@exemplo.com
//   node --env-file=.env scripts/uat-test-subscription.mjs --list
//
// The account must already exist (the person signed up on UAT). Refuses to
// run against the production Supabase project. A test subscription has no
// paymentId (no Stripe subscription), which the app already treats as "not
// managed in Stripe": no portal, no Stripe calls. --remove and --list only
// touch subscriptions without paymentId; a real Stripe one is never changed.
import { PrismaClient } from '@prisma/client';

const PROD_REF = 'yqpdyffgqqxanmyaclrd';
const url = process.env.DATABASE_URL ?? '';
if (!url || url.includes(PROD_REF)) {
  console.error('Recusado: DATABASE_URL vazio ou aponta para produção.');
  process.exit(1);
}

const args = process.argv.slice(2);
const remove = args.includes('--remove');
const list = args.includes('--list');
const days = Number(args.find((a) => a.startsWith('--days='))?.split('=')[1] ?? 90);
const emails = args.filter((a) => !a.startsWith('--')).map((e) => e.trim().toLowerCase());

if (!Number.isInteger(days) || days < 1 || days > 365) {
  console.error('--days deve ser um número inteiro de 1 a 365.');
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  if (list) {
    const rows = await prisma.subscription.findMany({
      where: { paymentId: null },
      select: { status: true, currentPeriodEnd: true, user: { select: { email: true } } },
    });
    for (const r of rows) {
      console.log(`${r.user.email}  ${r.status}  até ${r.currentPeriodEnd?.toISOString().slice(0, 10)}`);
    }
    if (rows.length === 0) console.log('Nenhuma assinatura de teste.');
  } else {
    if (emails.length === 0) {
      console.error('Informe ao menos um e-mail.');
      process.exit(1);
    }
    for (const email of emails) {
      const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, subscriptions: { select: { paymentId: true, status: true } } },
      });
      if (!user) {
        console.log(`${email}: conta não encontrada no UAT (a pessoa precisa se cadastrar antes).`);
        continue;
      }
      const current = user.subscriptions;
      if (current?.paymentId) {
        console.log(`${email}: tem assinatura real do Stripe; não alterada.`);
        continue;
      }
      if (remove) {
        if (current) {
          await prisma.subscription.delete({ where: { userId: user.id } });
          console.log(`${email}: assinatura de teste removida.`);
        } else {
          console.log(`${email}: sem assinatura de teste.`);
        }
        continue;
      }
      const end = new Date(Date.now() + days * 86_400_000);
      await prisma.subscription.upsert({
        where: { userId: user.id },
        create: { userId: user.id, tier: 'PRO', status: 'ACTIVE', currentPeriodEnd: end },
        update: { tier: 'PRO', status: 'ACTIVE', currentPeriodEnd: end },
      });
      console.log(`${email}: assinatura de teste ativa até ${end.toISOString().slice(0, 10)}.`);
    }
  }
} finally {
  await prisma.$disconnect();
}
