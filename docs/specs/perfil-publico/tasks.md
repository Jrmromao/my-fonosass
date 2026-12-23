# Tarefas — Perfil público da fonoaudióloga

- Status: parked (ver motivo em [`requirements.md`](./requirements.md#motivo-do-adiamento))
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-23

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

Nenhuma tarefa deve começar enquanto a spec estiver `parked`. Ao retomar,
voltar o status para `review` e pedir aprovação do dono.

## Fase 0 — preparação

- [ ] T0 — Fechar as questões abertas (preço do plano Profissional, CRFa, regras do CFFa com a Eliane, lista de especialidades, mensagem do WhatsApp e orientação para os pais) — requisito: R1, R3, R4, R10 — evidência: questões removidas de `requirements.md`
- [ ] T1 — Adicionar `lib/geo/municipios.json` (IBGE) e helper de busca por UF/slug — requisito: R1, R5 — evidência: `__tests__/lib/geo/municipios.test.ts`

## Fase 1 — dados

- [ ] T2 — Modelo `PublicProfile`, enums, `TierType.PROFISSIONAL` e `ConsentType.PUBLIC_PROFILE` via `yarn prisma migrate dev --name add_public_profile` — requisito: R1, R2, R7 — evidência: `yarn test:db` (drift check)
- [ ] T3 — Consulta de visibilidade (publicado + plano Profissional ativo + não bloqueado) e consulta de cidade com filtros e paginação — requisito: R5, R6 — evidência: `__tests__/db/public-profile.db.test.ts`
- [ ] T4 — Incluir o perfil na exclusão de conta e na exportação de dados — requisito: R7 — evidência: `yarn test:db` + teste da exportação

## Fase 2 — domínio e API

- [ ] T5 — Schema Zod `.strict()`, slug estável, link do WhatsApp — requisito: R1, R4 — evidência: `__tests__/lib/public-profile/*.test.ts`
- [ ] T6 — Rotas do painel (GET, PUT, publicar, despublicar) com rate limit — requisito: R1, R2 — evidência: `__tests__/api/painel/perfil-publico.test.ts` (sucesso, 401, 403, 400)
- [ ] T7 — Rota de moderação admin — requisito: R9 — evidência: `__tests__/api/admin/perfil-publico.test.ts`
- [ ] T7a — Plano Profissional no Stripe: preço mensal e anual, checkout, webhook e página de planos — requisito: R6 — evidência: testes do webhook e do checkout
- [ ] T7b — Página "Para a família" acrescentada ao PDF no download, com cache por assinante — requisito: R10 — evidência: `__tests__/lib/activities/family-page.test.ts`

## Fase 3 — interface

- [ ] T8 — `/painel/perfil-publico` (formulário, pré-visualização, consentimento) — requisito: R1, R2 — evidência: teste de componente
- [ ] T9 — `/fono/[slug]` com 404 para não visível — requisito: R3, R4 — evidência: `__tests__/app/fono/page.test.tsx`
- [ ] T10 — `/fonoaudiologas/[uf]/[cidade]` com filtros, paginação, estado vazio e `noindex` abaixo de 3 perfis — requisito: R5 — evidência: `__tests__/app/fonoaudiologas/page.test.tsx`
- [ ] T11 — Sitemap e JSON-LD — requisito: R8 — evidência: `__tests__/app/sitemap.test.ts`

## Fase 4 — entrega

- [ ] T12 — Flag `PUBLIC_PROFILE_ENABLED`, teste no UAT, E2E do fluxo completo — requisito: todos — evidência: `yarn test:e2e`
- [ ] T13 — Atualizar `docs/specs/README.md`, status `shipped`, link do PR — evidência: PR

## Definição de concluída

- [ ] Todos os requisitos com evidência de teste
- [ ] `yarn test` passando
- [ ] `yarn build` compilando
- [ ] `yarn test:db` passando (há mudança de schema)
- [ ] Status atualizado para `shipped` e PR linkado
