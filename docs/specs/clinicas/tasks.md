# Tarefas — Clínicas no perfil público

- Status: review
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-24

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

Nenhuma tarefa começa antes da aprovação do dono (status `approved`).

## Fase 0 — preparação

- [ ] T0 — Fechar questões abertas: responsável técnico e termos (Eliane), exibição do CNPJ, dados da Talk (CNPJ, endereço, horário, `@` das 3 profissionais) — requisito: R1, R5, R10
- [ ] T1 — Assinaturas de teste no UAT para as 3 profissionais da Talk (sem cobrança) — requisito: R5

## Fase 1 — dados

- [ ] T2 — Migração `add_clinics` (Clinic, ClinicMember, PublicHandle com CHECK, enums, `ConsentType.CLINIC_PAGE`, cópia dos `slug` existentes) — requisito: R1, R3, R4 — evidência: `yarn test:db` (migrate deploy do zero + drift)
- [ ] T3 — Perfil grava `PublicHandle` na mesma transação; nome em uso = 409 também contra clínicas — requisito: R1 — evidência: `clinics.docker.test.ts` (corrida em paralelo)
- [ ] T4 — Exclusão de conta e exportação com clínica e vínculos — requisito: R10 — evidência: `user-erasure.docker.test.ts`, teste da exportação

## Fase 2 — domínio e API

- [ ] T5 — `lib/clinics/`: CNPJ, CEP, schema Zod, URL do Maps, visibilidade, serviço (salvar, enviar, despublicar, logo) — requisito: R1, R2, R5, R6 — evidência: `__tests__/unit/clinics/*.test.ts`
- [ ] T6 — Convites e equipe (convidar, aceitar, recusar, sair, remover, limites, expiração, e-mail) — requisito: R3, R4 — evidência: `clinic-invites.test.ts`, `clinics.docker.test.ts`
- [ ] T7 — Admin: fila e moderação com auditoria — requisito: R2, R11 — evidência: `admin-clinics.test.ts`
- [ ] T8 — `/@:handle` resolve perfil ou clínica pela `PublicHandle` — requisito: R5 — evidência: teste da página + manual

## Fase 3 — interface

- [ ] T9 — `/painel/clinica` (formulário, logo, status, equipe) e item no menu — requisito: R1, R2, R3
- [ ] T10 — Convites e "Clínicas onde atendo" no painel da profissional — requisito: R4
- [ ] T11 — Página pública da clínica com equipe, WhatsApp e "Como chegar" — requisito: R5, R6, R9
- [ ] T12 — "Atende em" no perfil e seção "Clínicas" na página da cidade e na busca — requisito: R7, R8
- [ ] T13 — Aba "Clínicas" no admin — requisito: R11
- [ ] T14 — Sitemap, JSON-LD e `rel` dos links — requisito: R9 — evidência: `seo.test.tsx`
- [ ] T15 — Políticas (privacidade, termos, LGPD) atrás da flag — requisito: R10, R12

## Fase 4 — protótipo e entrega

- [ ] T16 — UAT com `NEXT_PUBLIC_CLINICS_ENABLED=true`; cadastrar a Talk, convidar e aceitar as 3 profissionais, aprovar; conferir no celular — requisito: todos — evidência: E2E + lista de ajustes
- [ ] T17 — Ajustes do protótipo; revisão da Eliane e jurídica das políticas
- [ ] T18 — Decisão sobre plano de clínica (spec separada) e produção com aprovação do dono

## Definição de concluída

- [ ] Todos os requisitos com evidência de teste
- [ ] `yarn test` passando
- [ ] `yarn build` compilando
- [ ] `yarn test:db` passando (há mudança de schema)
- [ ] Protótipo da Talk validado no UAT
- [ ] Status `shipped` e PR linkado
