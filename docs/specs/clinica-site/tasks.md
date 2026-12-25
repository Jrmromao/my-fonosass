# Tarefas — Site da clínica (personalização da página /@<handle>)

- Status: in progress (aprovada pelo dono em 2026-12-25)
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-25 (T1–T7 implementadas no `uat`)

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

## Fase 0 — preparação

- [x] T0 — Q1 (6 temas), Q2 (lista fechada) e Q3 (suspensão posterior)
  decididos pelo dono em 2026-12-25 — requisito: R1, R3 — evidência:
  requisitos atualizados
- [ ] T0b — Rótulos de "Atendimentos" revisados pela Eliane (CFFa) antes da
  produção — requisito: R3

## Fase 1 — dados e domínio

- [x] T1 — Enum `ClinicTheme` + `Clinic.theme`, `Clinic.services`,
  `Clinic.coverKey` + migração `add_clinic_site_customization` (defaults;
  só adições) — requisito: R1, R2, R3 — evidência: `yarn test:db` (migrate
  deploy do zero + drift; clínica existente com `PADRAO`/`[]`/`NULL`)
- [x] T2 — `lib/clinics/themes.ts` (client-safe): lista fechada, rótulos,
  tokens de cada tema e helper de contraste; testes de contraste AA (texto e
  foco) — requisito: R1, R5 — evidência:
  `__tests__/unit/clinics/themes.test.ts`

## Fase 2 — API

- [x] T3 — `lib/clinics/services.ts` (`CLINIC_SERVICES`, ids e rótulos) +
  `clinicInputSchema` com `theme` (enum, default `PADRAO`) e
  `services` (ids do catálogo, máx. 10, sem repetidos); `saveClinic` grava os dois;
  `toClinicOwnerView` e `PublicClinicView` expõem `theme`, `services` e
  `coverUrl` — requisito: R1, R3, R4 — evidência:
  `__tests__/unit/clinics/schema.test.ts` + `public-profile`/`clinics`
  integration
- [x] T4 — `processCover` (WebP 1600×600, EXIF rotacionado, sem metadados) +
  chave S3 `clinics/<id>/cover-<uuid>.webp` + rotas
  `app/api/painel/clinica/capa/route.ts` (`GET`/`POST`/`DELETE`) e
  `app/api/clinicas/capa/[handle]/route.ts` (`GET` público só para clínica
  visível) + `coverPath` com `?v=` — requisito: R2 — evidência:
  `__tests__/unit/clinics/cover.test.ts` +
  `__tests__/integration/api/clinics.test.ts` (capa: 401/403/400/404, flag
  off, clínica não visível)
- [x] T5 — Regras de moderação e cache: tema/serviços/capa/logo não ligam
  `needsReview` nem mudam `status`; nome/CNPJ/endereço continuam ligando;
  `revalidateClinicPages` após salvar tema/serviços e após capa — requisito:
  R4 — evidência: `__tests__/integration/clinics.docker.test.ts` (aparência) + `clinics.test.ts`

## Fase 3 — interface

- [x] T6 — `ClinicPublicPage`: wrapper com variáveis do tema, faixa de topo
  em `soft`, banner de capa (8:3, `alt=""`, sem espaço sem capa), seção
  "Atendimentos" (oculta se vazia), botões/links e anel de foco do tema;
  WhatsApp continua verde da marca; JSON-LD/título/canonical inalterados —
  requisito: R1, R2, R3, R5 — evidência:
  `__tests__/unit/clinics/ui.test.tsx`
- [x] T7 — `ClinicPanel`: seção "Aparência" (tema em cartões de rádio com
  amostra + nome, cartão de capa com enviar/trocar/remover, checkboxes de
  atendimentos, link "Ver página" quando visível), acessível por teclado —
  requisito: R4, R5 — evidência:
  `npx tsc` + `ui.test.tsx`; verificação manual no UAT

- [x] T7b — Aba "Sobre": história, ano, responsável técnica, estrutura e até
  4 fotos do espaço (rotas do painel, pública e da prévia; exclusão e
  exportação de conta) — requisito: R6 — evidência: ver R6 em requisitos

- [x] T7c — Página que vende a clínica: faixas etárias (migração
  `20261226120000_clinic_age_groups`), topo com público, horário e
  online/domiciliar, CNPJ no rodapé, descrição fixa por atendimento, equipe em
  popup com WhatsApp da clínica, capa como imagem de prévia, apresentação de
  até 280 caracteres — requisito: R7 — evidência: ver R7 em requisitos

## Fase 4 — entrega

- [ ] T8 — Smoke manual no UAT (tema, capa, atendimentos em `/@<handle>` e
  `almq.link/@<handle>`; despublicar clínica e conferir `404` da página e da
  capa) e depois produção; atualizar status para `shipped`, linkar o PR e
  atualizar `docs/specs/README.md` — requisito: todos — evidência: PR +
  checklist manual

## Definição de concluída

- [ ] Todos os requisitos com evidência de teste
- [ ] `yarn test` passando
- [ ] `yarn build` compilando
- [ ] `yarn test:db` passando (há mudança de schema)
- [ ] Status atualizado para `shipped` e PR linkado
