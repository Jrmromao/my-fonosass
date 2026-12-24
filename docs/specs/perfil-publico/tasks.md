# Tarefas — Perfil público da fonoaudióloga

- Status: in progress
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-24

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

## Fase 0 — preparação

- [~] T0 — Questões abertas: preço e plano decididos para a fase de fundadoras (D9); CRFa publicado direto; textos em `lib/public-profile/options.ts`. **Falta:** revisão da Eliane (regras do CFFa e lista de especialidades) — requisito: R1, R3, R4, R10
- [x] T1 — `lib/geo/municipios.json` (IBGE, 5.571 municípios) gerado por `scripts/build-municipios.mjs` e helpers — requisito: R1, R5 — evidência: `__tests__/unit/public-profile/municipios.test.ts`

## Fase 1 — dados

- [x] T2 — Modelo `PublicProfile`, enums e `ConsentType.PUBLIC_PROFILE`: migração `20261224095506_add_public_profile` (só adições) — requisito: R1, R2, R7 — evidência: `yarn test:db` (migrate deploy do zero + drift check)
- [x] T3 — Regra de visibilidade e consulta de cidade com filtros e paginação — requisito: R5, R6 — evidência: `__tests__/integration/public-profile.docker.test.ts`
- [x] T4 — Perfil na exclusão de conta e na exportação — requisito: R7 — evidência: `user-erasure.docker.test.ts`, `user-data-delete.test.ts`, `user-data-export.test.ts`

## Fase 2 — domínio e API

- [x] T5 — Schema Zod `.strict()`, CRFa, WhatsApp, nome de usuário estilo Instagram (D6 revisado) — requisito: R1, R4 — evidência: `__tests__/unit/public-profile/*.test.ts`
- [x] T5a — `/@usuario` (rewrite + redirect de `/fono/`), verificação do nome ao digitar — requisito: R1, R3 — evidência: `public-profile.test.ts` + teste manual (`/@ana.souza` 200, `/fono/ana.souza` 308, canonical e sitemap com `/@`)
- [x] T6 — Rotas do painel (GET, PUT, publicar, despublicar, folha-familia), `/api/painel` protegido no middleware — requisito: R1, R2, R10 — evidência: `__tests__/integration/api/public-profile.test.ts`, `middleware-auth.test.ts`
- [x] T7 — Rota de moderação admin com auditoria — requisito: R9 — evidência: `__tests__/integration/api/public-profile-admin.test.ts`
- [ ] T7a — Plano Profissional no Stripe (adiado, D7/D9)
- [x] T7b — Folha "Para a família" em PDF separado (D8 revisado) — requisito: R10 — evidência: `__tests__/unit/public-profile/familyPage.test.ts`
- [x] T7d — Foto de perfil (upload, WebP 512 sem EXIF, S3 privado, servida só com perfil visível, apagada na exclusão de conta) e redesenho visual (faixa da marca, etiquetas agrupadas, botão verde do WhatsApp fixo no celular, compartilhar perfil, chamada para fonoaudiólogas) — migração `20261224110640_public_profile_photo` — evidência: `photo.test.ts`, `public-profile-photo.test.ts`, `public-profile.docker.test.ts`, `user-erasure.docker.test.ts` + revisão visual local
- [ ] T7c — Tela de moderação no painel de administração (lista de perfis + bloquear/liberar) — requisito: R9

## Fase 3 — interface

- [x] T8 — `/painel/perfil-publico` (formulário, consentimento, publicar/despublicar, folha) e item no menu (desktop e "Mais" no celular) — requisito: R1, R2, R10 — evidência: `yarn build` + teste manual
- [x] T9 — `/fono/[slug]` — requisito: R3, R4 — evidência: `public-profile.docker.test.ts` + teste manual (`next dev`, banco descartável)
- [x] T10 — `/fonoaudiologia/[uf]/[cidade]` com filtros, paginação, estado vazio e `noindex` — requisito: R5 — evidência: idem
- [x] T11 — Sitemap e JSON-LD — requisito: R8 — evidência: `public-profile.docker.test.ts` + teste manual do `/sitemap.xml`

## Fase 4 — entrega

- [ ] T12 — Revisão da Eliane; aplicar a migração no UAT; ligar `NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED` no UAT, testar com uma conta real; E2E do fluxo completo — requisito: todos
- [ ] T13 — Ligar a flag em produção, status `shipped`, link do PR

## Definição de concluída

- [x] Todos os requisitos com evidência de teste (R3/R5 com parte manual)
- [x] `yarn test` passando (126 suítes, 1.149 testes)
- [x] `yarn build` compilando
- [x] `yarn test:db` passando para as suítes da feature (o comando sai com código 1 também em `main`, por log do Prisma depois do fim dos testes)
- [ ] Status atualizado para `shipped` e PR linkado
