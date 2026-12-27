# Tarefas — Histórico da conta

- Status: in progress
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-26

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

## Fase 0 — preparação

- [x] T0 — (o código agora lê os dois formatos; `lib` do webhook) verificar a versão da API do endpoint Stripe e corrigir a leitura de
  `invoice.subscription` se for `basil` — requisito: R1 — evidência: teste do webhook
- [ ] T1 — confirmar prazos com o jurídico; verificar a retenção de registros
  de acesso no Clerk e no Vercel — requisito: R4

## Fase 0b — permissões (pode entrar sozinha, sem migração)

- [x] T9 — `lib/clinics/permissions.ts`, rotas e serviços usando a mesma
  verificação, e a matriz de testes — requisito: R5

## Fase 1 — dados

- [x] T2 — modelo e migração `account_events` — requisito: R1 — evidência: `yarn test:db`

## Fase 2 — registro e e-mails

- [x] T3 — `lib/account/events.ts`: tipos, gravação, deduplicação — requisito: R1
- [x] T4 — registrar nos webhooks, clínicas e cron — requisito: R1
- [x] T5 — situação do e-mail, reenvio e os dois e-mails novos — requisito: R3
- [x] T6 — exportação, exclusão, limpeza e política de privacidade — requisito: R4

## Fase 3 — interface

- [x] T7 — rota e aba "Histórico" atrás da flag — requisito: R2
- [x] T10 — histórico da clínica para a responsável — requisito: R6

## Fase 4 — entrega

- [ ] T8 — status `shipped` e link do PR

## Definição de concluída

- [ ] Todos os requisitos com evidência de teste
- [ ] `yarn test`, `yarn test:db` e `yarn build` passando

Mudanças nas páginas legais: [`legal.md`](./legal.md). Convites por e-mail para
quem ainda não tem conta não entram no histórico nem são reenviados.
