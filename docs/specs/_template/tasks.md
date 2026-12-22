# Tarefas — <nome da feature>

- Status: draft
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: <AAAA-MM-DD>

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

## Fase 0 — preparação

- [ ] T0 — <validar status do banco/migrações, dependências, decisões pendentes> — requisito: <R?> — evidência: <comando/saída>

## Fase 1 — dados

- [ ] T1 — <modelo Prisma + migração> — requisito: R1 — evidência: <teste DB / `yarn test:db`>
- [ ] T2 — <seed/backfill idempotente> — requisito: R1 — evidência: <teste>

## Fase 2 — domínio e API

- [ ] T3 — <schemas Zod + serviço> — requisito: R2 — evidência: <testes unitários>
- [ ] T4 — <rotas API + autorização> — requisito: R4 — evidência: <testes de integração: sucesso, 401, 403, 400, 409>

## Fase 3 — interface

- [ ] T5 — <painel/tela> — requisito: R2 — evidência: <teste de componente>
- [ ] T6 — <filtros/cobertura> — requisito: R5 — evidência: <teste>

## Fase 4 — entrega

- [ ] T7 — <documentação, status `shipped`, link do PR> — evidência: <PR>

## Definição de concluída

- [ ] Todos os requisitos com evidência de teste
- [ ] `yarn test` passando
- [ ] `yarn build` compilando
- [ ] `yarn test:db` passando se houver mudança de schema/constraints
- [ ] Status atualizado para `shipped` e PR linkado
