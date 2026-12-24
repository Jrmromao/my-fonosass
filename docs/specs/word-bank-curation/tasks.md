# Tarefas — Curadoria do Banco de Palavras (v1)

- Status: draft
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-22

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

## Fase 0 — preparação

- [ ] T0 — Confirmar estado do banco com `./scripts/db.sh status`; resolver
  pendência/drift antes de criar a migração (sem `db push`, sem reset) —
  requisito: R1 — evidência: saída do comando sem pendências
- [ ] T1 — Revisar com a Eliane o mapeamento de fonemas do seed
  (`R` → `R_FORTE`, `r` → `R_FRACO`, etc.) e a lista de temas — requisito: R1
  — evidência: decisão registrada neste arquivo/PR
- [ ] T2 — Aprovar requisitos e desenho (João; Eliane no que for clínico) —
  evidência: status `approved` no cabeçalho

## Fase 1 — dados

- [ ] T3 — Adicionar `BankPhoneme`, `BankWord`, enum `BankWordPosition`,
  relações no `User` e índices; gerar migração Prisma — requisito: R1 —
  evidência: migração revisada + `yarn test:db`
- [ ] T4 — Criar migração de dados idempotente a partir de `PHONEMES` e
  `WORD_BANK`, com `vetted = false` e mapeamento de chaves antigas —
  requisito: R1 — evidência: teste de seed rodando duas vezes sem duplicar
- [ ] T5 — Testar constraints no banco real: duplicata
  `(word, phonemeId, position)`, FK de fonema e seed — requisito: R1 —
  evidência: `yarn test:db`

## Fase 2 — domínio e API

- [ ] T6 — Criar schemas Zod (`.strict()`) para palavra, fonema, filtros e
  cobertura; normalização de palavra (trim/NFC/maiúsculas) — requisito: R2 —
  evidência: testes unitários
- [ ] T7 — Implementar serviço de palavras/fonemas (criar, editar, vetar,
  excluir, listar com paginação e filtros) — requisito: R2 — evidência:
  testes unitários
- [ ] T8 — Rotas `GET/POST /api/admin/word-bank/words` e
  `PATCH/DELETE /api/admin/word-bank/words/[id]` com `requireAdmin`,
  `apiOk`/`apiError` e `noStore` — requisito: R4 — evidência: integração
  (sucesso, 401, 403, 400, 404, 409)
- [ ] T9 — Rotas de fonemas com contagens e bloqueio de exclusão com
  palavras (`409`) — requisito: R3 — evidência: integração
- [ ] T10 — Endpoint de cobertura (`phoneme × position`, mínimo configurável)
  e cálculo no serviço — requisito: R5 — evidência: unitário + integração

## Fase 3 — interface

- [ ] T11 — Adicionar aba `palavras` em `app/painel/administracao` e o
  `WordBankPanel` com sub-abas Palavras/Fonemas/Cobertura — requisito: R2 —
  evidência: teste de componente
- [ ] T12 — Formulários com `react-hook-form` + `zodResolver`, confirmação de
  exclusão, estados de carregamento/vazio/erro e acessibilidade — requisito:
  R2 — evidência: teste de componente
- [ ] T13 — Filtros com estado na URL e paginação server-side — requisito:
  R2 — evidência: teste de componente/integração
- [ ] T14 — Matriz de cobertura com destaque de células rasas e campo de
  mínimo (default 5) — requisito: R5 — evidência: teste de componente

## Fase 4 — entrega

- [ ] T15 — Rodar `yarn test`, `yarn build` e `yarn test:db`; corrigir o que
  falhar — evidência: saídas verdes
- [ ] T16 — Atualizar `docs/games-plan.md` se o modelo de jogos mudar;
  atualizar status para `shipped` e linkar o PR — evidência: PR
- [ ] T17 — Validar a curadoria com a Eliane antes de ligar o gerador à base
  (fase final, fora do CRUD) — requisito: R1/R5 — evidência: sessão de
  validação registrada

## Definição de concluída

- [ ] R1–R5 com evidência de teste na tabela de verificação
- [ ] `yarn test` passando
- [ ] `yarn build` compilando
- [ ] `yarn test:db` passando (schema/constraints/seed)
- [ ] Nenhum dado pessoal em spec, seed, log ou erro
- [ ] Status `shipped`, PR linkado e `docs/games-plan.md` atualizado
