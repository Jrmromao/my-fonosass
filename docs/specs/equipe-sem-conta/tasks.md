# Tarefas — Equipe da clínica sem conta (confirmação por e-mail)

- Status: review
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-26

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

## Fase 0 — preparação

- [ ] T0 — Aprovação do dono (requisitos e desenho) e decisão de Q1;
  `RESEND_API_KEY` no Preview (uat) para o smoke — requisito: todos —
  evidência: status `approved`

## Fase 1 — dados

- [ ] T1 — Modelo `ClinicListing` + enum `ClinicListingStatus` + migração
  `clinic_listings` (só adição) — requisito: R1, R5 — evidência: `yarn test:db`
  (migrate deploy do zero + drift)

## Fase 2 — domínio e API

- [ ] T2 — Schema Zod da entrada (CRFa, e-mail, áreas, faixas, apresentação,
  declaração) — requisito: R1 — evidência: `schema.test.ts`
- [ ] T3 — `lib/clinics/listings.ts`: criar (únicos, limite 30 sob lock,
  limite por hora), editar (sensível volta para aguardando), reenviar,
  excluir, confirmar, recusar (sinal de 3 recusas), remover, expirar no job —
  requisito: R1, R2, R5, R6 — evidência: `clinics.docker.test.ts`
- [ ] T4 — Rotas do painel `/api/painel/clinica/profissionais` (+ `[id]`,
  `[id]/reenviar`) e da página do token `/api/equipe/[token]` (POST) —
  requisito: R1, R2, R5 — evidência: `clinics.test.ts`,
  `clinic-listing-token.test.ts`
- [ ] T5 — Aceite de convite apaga a entrada do mesmo e-mail; "Criar conta e
  confirmar" cria o convite — requisito: R2 — evidência:
  `clinics.docker.test.ts`
- [ ] T6 — E-mails `sendClinicListingRequest` (dados + três escolhas +
  "Remover meu nome") — requisito: R2, R5 — evidência: teste do serviço de
  e-mail
- [ ] T7 — Equipe da página: confirmadas junto com as do perfil (mesmo tipo
  com `kind`), aguardando só na prévia do dono/admin — requisito: R3, R4 —
  evidência: `clinics.docker.test.ts`, `ui.test.tsx`

## Fase 3 — interface

- [ ] T8 — Painel: "Adicionar profissional" (formulário com declaração),
  lista com estado, reenviar, editar, excluir — requisito: R1, R5 —
  evidência: testes do componente
- [ ] T9 — Página `/equipe/[token]`: dados, três escolhas e remover —
  requisito: R2, R5 — evidência: `clinic-listing-token.test.ts` + teste da
  página
- [ ] T10 — Admin: recusas e excluir entradas na clínica marcada — requisito:
  R6 — evidência: teste do painel admin

## Fase 4 — entrega

- [ ] T11 — Smoke no UAT (adicionar, e-mail, confirmar, recusar, remover,
  editar, criar conta e confirmar, expirar) e depois produção; status
  `shipped`, PR e `docs/specs/README.md` — requisito: todos — evidência: PR +
  checklist manual

## Definição de concluída

- [ ] Todos os requisitos com evidência de teste
- [ ] `yarn test` passando
- [ ] `yarn build` compilando
- [ ] `yarn test:db` passando (há mudança de schema)
- [ ] Status atualizado para `shipped` e PR linkado
