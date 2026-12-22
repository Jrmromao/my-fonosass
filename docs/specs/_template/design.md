# Desenho — <nome da feature>

- Status: draft
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: <AAAA-MM-DD>
- Autor: <nome>

## Contexto e restrições

<Resumo do que a solução precisa respeitar: regras do projeto, stack,
compatibilidade de migração, prazos.>

## Decisões

### D1 — <decisão>

- **Decisão:** <o que foi escolhido.>
- **Motivo:** <por que é a melhor opção agora.>
- **Alternativas:** <o que foi considerado e descartado.>
- **Consequências:** <custo, dívida, impacto em testes/operação.>

## Modelo de dados

<Modelos/tabelas, campos, índices, constraints, enums e relações. Mudanças
de schema só por migração Prisma.>

## API

| Método | Rota | Auth | Entrada | Resposta |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |

<Todas as rotas usam `apiOk`/`apiError` quando aplicável, validação Zod
`.strict()` e nunca logam dados pessoais.>

## Interface

<Telas, estados, filtros, paginação server-side, textos em pt-BR, estados
vazios/erro e regras de acessibilidade.>

## Segurança e LGPD

<Autorização no servidor, dados mínimos, o que não pode aparecer em log,
auditoria e retenção.>

## Migração e rollout

<Expand/contract, dados de seed, ordem de deploy, feature flag, como
reverter sem perda de dados.>

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário |  |
| Integração (rotas) |  |
| Banco real (`test:db`) |  |
| E2E |  |

## Alternativas consideradas

<Resumo das soluções descartadas e por quê.>

## Questões abertas

<Decisões que ainda bloqueiam a implementação.>
