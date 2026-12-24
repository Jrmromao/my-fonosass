# Tarefas — Clínicas no perfil público

- Status: in progress (aprovada pelo dono em 2026-12-24)
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-24

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

Nenhuma tarefa começa antes da aprovação do dono (status `approved`).

## Fase 0 — preparação

- [ ] T0 — Fechar questões abertas: responsável técnico e termos (Eliane), exibição do CNPJ, vagas do protótipo, dados da clínica de teste — requisito: R1, R4a, R5, R10
- [x] T1 — Script de assinatura de teste no UAT (`scripts/uat-test-subscription.mjs`, recusa produção, sem Stripe) — requisito: protótipo

## Fase 1 — dados

- [ ] T2 — Migração `add_clinics` (Clinic, ClinicMember com `billing`/`accessUntil`/`ownCancelScheduled`/campos da pergunta, PublicHandle com CHECK, enums `ClinicBilling`, `ContinuationChoice` e `ClinicMemberStatus` com `ENDED`, índices parciais, `ConsentType.CLINIC_PAGE`, cópia dos `slug` existentes) — requisito: R1, R3, R4, R4c — evidência: `yarn test:db` (migrate deploy do zero + drift)
- [ ] T3 — Perfil grava `PublicHandle` na mesma transação; nome em uso = 409 também contra clínicas — requisito: R1 — evidência: `clinics.docker.test.ts` (corrida em paralelo)
- [ ] T4 — Exclusão de conta e exportação com clínica e vínculos — requisito: R10 — evidência: `user-erasure.docker.test.ts`, teste da exportação

## Fase 2 — domínio e API

- [ ] T5 — `lib/clinics/`: CNPJ, CEP, schema Zod, URL do Maps, visibilidade, serviço (salvar, enviar, despublicar, logo) — requisito: R1, R2, R5, R6 — evidência: `__tests__/unit/clinics/*.test.ts`
- [ ] T6 — Convites por e-mail com token e vínculo pelo e-mail confirmado (inclui passo em `getOrCreateDbUser`), aceitar, recusar, sair, remover, reenviar, expiração, e-mail — requisito: R3, R4 — evidência: `clinic-invites.test.ts`, `clinics.docker.test.ts`
- [ ] T6a — Vagas: `seatLimit`, contagem em transação (só `billing = CLINIC`), índice parcial de uma vaga paga por profissional, rota admin de vagas — requisito: R4a — evidência: `clinics.docker.test.ts`
- [ ] T6b — Acesso pela vaga em `hasActiveSubscription` e `visibleProfileWhere` — requisito: R4b — evidência: testes de acesso + `clinics.docker.test.ts`
- [ ] T6c — Quem paga (D4b): `billing` no convite e na troca, aceite com aviso e `confirmOwnCancel`, `cancel_at_period_end` no Stripe (com desfazer em falha), `ENDED` e carência de 14 dias (vínculo e clínica, incluindo `suspendedAt` e o webhook da responsável), e-mails, "Manter minha assinatura", auditoria — requisito: R4, R4a, R4b, R4c — evidência: `clinic-billing.test.ts` (Stripe mockado), `clinics.docker.test.ts`
- [ ] T6d — "Quer continuar?" (D4c): `askToContinue` nos webhooks, suspensão, remoção e troca; faixa no painel; checkout com `trial_end`; escolha da conta gratuita; link para exclusão; desfazer o cancelamento; job diário de lembrete e aviso final — requisito: R4d — evidência: `clinic-continuation.test.ts`, `clinics.docker.test.ts`
- [ ] T7 — Admin: fila e moderação com auditoria — requisito: R2, R11 — evidência: `admin-clinics.test.ts`
- [ ] T8 — `/@:handle` resolve perfil ou clínica pela `PublicHandle` — requisito: R5 — evidência: teste da página + manual

## Fase 3 — interface

- [ ] T9 — `/painel/clinica` (formulário, logo, status, equipe) e item no menu — requisito: R1, R2, R3
- [ ] T10 — Página `/convite-clinica/[token]`, convites e "Clínicas onde atendo" no painel da profissional — requisito: R3, R4
- [ ] T11 — Página pública da clínica com equipe, WhatsApp e "Como chegar" — requisito: R5, R6, R9
- [ ] T12 — "Atende em" no perfil e seção "Clínicas" na página da cidade e na busca — requisito: R7, R8
- [ ] T13 — Aba "Clínicas" no admin — requisito: R11
- [ ] T14 — Sitemap, JSON-LD e `rel` dos links — requisito: R9 — evidência: `seo.test.tsx`
- [ ] T15 — Políticas (privacidade, termos, LGPD) atrás da flag — requisito: R10, R12

## Fase 4 — protótipo e entrega

- [ ] T16 — UAT com `NEXT_PUBLIC_CLINICS_ENABLED=true`; assinatura de teste para a responsável; cadastrar uma clínica real, aprovar, convidar por e-mail (uma profissional sem conta e uma com conta), testar "A clínica paga" e "Só vincular", remover uma e conferir a carência, conferir acesso pela vaga e a página no celular — requisito: todos — evidência: E2E + lista de ajustes
- [ ] T17 — Ajustes do protótipo; revisão da Eliane e jurídica das políticas
- [ ] T18 — Spec de cobrança por vaga (preço, Stripe com quantidade, assinatura própria vs. vaga) antes de produção

## Definição de concluída

- [ ] Todos os requisitos com evidência de teste
- [ ] `yarn test` passando
- [ ] `yarn build` compilando
- [ ] `yarn test:db` passando (há mudança de schema)
- [ ] Protótipo com uma clínica real validado no UAT
- [ ] Status `shipped` e PR linkado
