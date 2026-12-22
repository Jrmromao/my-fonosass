# Desenho — Curadoria do Banco de Palavras (v1)

- Status: draft
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: 2026-12-22
- Autor: João / agente

## Contexto e restrições

A v1 troca o banco estático `lib/activities/wordBank.ts` por dados
administráveis, mas **não** liga o gerador de atividades à base ainda. O
objetivo é permitir que a fono faça a curadoria com segurança e que a
classificação clínica (fonema, posição, tema) fique registrada.

Restrições que a solução respeita:

- Prisma + PostgreSQL; schema só por migração (`yarn prisma migrate dev`).
- Next.js App Router; cliente busca dados por API route, nunca por server
  action.
- Admin autenticado por Clerk e autorizado pelo `role = ADMIN` do banco.
- Respostas de API no formato `apiOk`/`apiError`; logs via `lib/logger`.
- Tailwind v3, pt-BR na interface, sem emojis.
- Nenhum dado pessoal em spec, seed, log ou erro.

## Decisões

### D1 — Duas tabelas, com ID estável para o fonema

- **Decisão:** `BankPhoneme` tem `id` (cuid) e `code` único; `BankWord`
  referencia `phonemeId`, não o texto do código.
- **Motivo:** renomear um código (ex.: corrigir um código digitado errado)
  não quebra as palavras; o `code` continua sendo a chave clínica exibida e
  validada.
- **Alternativas:** usar `code` como chave primária (simples, mas renomear
  exige cascata); guardar o fonema como string em `BankWord` (sem integridade).
- **Consequências:** uma junção a mais nas listagens; seed precisa criar os
  fonemas antes das palavras.

### D2 — Uma linha por posição

- **Decisão:** `position` é um enum (`INITIAL`, `MEDIAL`, `FINAL`) e a
  unicidade é `(word, phonemeId, position)`. Uma palavra que ocorre em duas
  posições gera duas linhas.
- **Motivo:** filtros, cobertura e constraint ficam simples; o banco atual
  guarda `positions: Position[]`, que é convertido no seed.
- **Alternativas:** coluna `positions[]` com unicidade por palavra + fonema
  (não impede duplicar a mesma posição; filtro mais caro).
- **Consequências:** editar uma palavra em duas posições exige editar duas
  linhas; a UI pode agrupar por palavra para facilitar.

### D3 — Palavra canônica em maiúsculas, com acentos preservados

- **Decisão:** armazenar `word` com `trim()`, normalização NFC e maiúsculas
  (`RATO`, `AÇÃO`); a UI pode exibir como está.
- **Motivo:** o banco atual é maiúsculo e a unicidade do PostgreSQL é
  case-sensitive; padronizar evita `Rato`/`RATO` duplicados.
- **Alternativas:** `citext` (extensão e migração extra); unicidade por
  expressão `lower(word)` (não suportada diretamente pelo Prisma).
- **Consequências:** a API normaliza antes de gravar; a validação rejeita
  palavras vazias depois do trim.

### D4 — Temas como lista validada em código na v1

- **Decisão:** `themes String[]` com valores da constante `THEMES` exportada
  de `lib/activities/wordBank.ts` (ou movida para `lib/wordBank/themes.ts`).
- **Motivo:** a lista é pequena e clínica; um CRUD de temas seria escopo extra
  sem pedido da fono.
- **Alternativas:** tabela `BankTheme` + relação N:N (mais flexível, mais
  telas e migrações); JSON livre (sem validação).
- **Consequências:** incluir um tema novo exige deploy; documentar isso na UI
  como “temas atuais”. Se a fono pedir, v2 troca por tabela.

### D5 — Vetagem explícita e auditável

- **Decisão:** `vetted Boolean @default(false)`, `vettedById String?` e
  `vettedAt DateTime?`; ao marcar, o serviço grava o admin atual e o instante;
  ao desmarcar, limpa os dois campos.
- **Motivo:** atende R2 sem depender de logs para saber quem validou.
- **Alternativas:** derivar `vetted` de `vettedById != null` (menos explícito,
  mas menos redundante).
- **Consequências:** a consistência é responsabilidade do serviço e testada;
  o seed deixa os três campos vazios/false.

### D6 — Seed por migração de dados idempotente

- **Decisão:** depois da migração de schema, uma migração de dados cria os
  fonemas de `PHONEMES` e as palavras de `WORD_BANK`, com
  `ON CONFLICT DO NOTHING`, todas `vetted = false`.
- **Motivo:** todos os ambientes (dev, UAT, produção) nascem com o mesmo
  conteúdo, sem depender de um script manual no deploy.
- **Alternativas:** `prisma db seed` (não roda no build da Vercel); seed no
  primeiro acesso do admin (esconde efeito colateral e complica testes).
- **Consequências:** a migração cresce com o banco atual; para mudar o seed
  depois, usar nova migração/script, nunca editar a migração aplicada.

### D7 — Gerador continua no arquivo estático na v1

- **Decisão:** `getBankWords`/`getDistractors` continuam lendo
  `lib/activities/wordBank.ts` até o CRUD estar estável; a troca para o banco
  é a última tarefa da v1 (ou v2).
- **Motivo:** reduz o risco de uma curadoria incompleta piorar atividades em
  produção.
- **Alternativas:** trocar tudo de uma vez (mais risco clínico).
- **Consequências:** durante a v1 existem duas fontes de verdade temporárias;
  a UI deve avisar que a edição ainda não altera a geração.

### D8 — API administrativa dedicada

- **Decisão:** rotas em `app/api/admin/word-bank/**`, todas com
  `requireAdmin()` e `apiOk`/`apiError`; entrada validada com Zod `.strict()`;
  filtros e paginação no servidor.
- **Motivo:** segue o padrão das rotas admin existentes
  (`app/api/admin/library-topics`), mantém autorização no servidor e evita
  carregar coleções no cliente.
- **Alternativas:** server actions (proibido pelo projeto para dados no
  cliente); uma rota monolítica (difícil de testar).
- **Consequências:** mais arquivos de rota, cada um com testes de 401/403/400.

### D9 — UI em uma aba nova da Administração

- **Decisão:** adicionar a aba `palavras` em `app/painel/administracao` e o
  componente `components/dashboard/WordBankPanel.tsx`, com sub-abas
  Palavras, Fonemas e Cobertura.
- **Motivo:** a administração já concentra as ferramentas internas; a fono
  encontra tudo no mesmo lugar.
- **Alternativas:** página separada `/painel/palavras` (mais um item de menu);
  modal dentro da biblioteca (mistura curadoria com conteúdo do assinante).
- **Consequências:** o painel cresce; dividir em componentes menores se
  passar de ~400 linhas.

## Modelo de dados

```prisma
enum BankWordPosition {
  INITIAL
  MEDIAL
  FINAL
}

model BankPhoneme {
  id          String     @id @default(cuid())
  code        String     @unique
  description String?
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
  words       BankWord[]
}

model BankWord {
  id          String           @id @default(cuid())
  word        String
  phonemeId   String
  position    BankWordPosition
  syllables   Int
  themes      String[]         @default([])
  vetted      Boolean          @default(false)
  createdById String?
  vettedById  String?
  vettedAt    DateTime?
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt
  phoneme     BankPhoneme      @relation(fields: [phonemeId], references: [id])
  createdBy   User?            @relation("BankWordCreator", fields: [createdById], references: [id])
  vettedBy    User?            @relation("BankWordReviewer", fields: [vettedById], references: [id])

  @@unique([word, phonemeId, position])
  @@index([phonemeId, position, vetted])
  @@index([createdById])
  @@index([vettedById])
}
```

No `User`, adicionar as relações inversas:

```prisma
createdBankWords BankWord[] @relation("BankWordCreator")
vettedBankWords  BankWord[] @relation("BankWordReviewer")
```

Notas:

- `createdById` é nullable para o seed (não há usuário autor no momento da
  migração). A UI mostra “sistema” quando for nulo.
- `vetted` e `vettedById`/`vettedAt` são mantidos juntos pelo serviço; um
  teste de banco cobre a invariante.
- `themes` usa `String[]`; se a filtragem por tema ficar cara, adicionar um
  índice GIN em migração própria (`CREATE INDEX ... USING GIN ("themes")`).
- `syllables` é `Int` com validação `>= 1` no Zod e no serviço.

## API

Todas as rotas são `dynamic = 'force-dynamic'`, usam `requireAdmin()` e
respondem com `apiOk`/`apiError` (`noStore: true`).

| Método | Rota | Entrada | Resposta |
| --- | --- | --- | --- |
| GET | `/api/admin/word-bank/words` | `phoneme`, `position`, `theme`, `vetted`, `q`, `page`, `limit` | Lista paginada |
| POST | `/api/admin/word-bank/words` | `word`, `phonemeId` (ou `code`), `position`, `syllables`, `themes` | Palavra criada |
| PATCH | `/api/admin/word-bank/words/[id]` | Campos editáveis + `vetted` | Palavra atualizada |
| DELETE | `/api/admin/word-bank/words/[id]` | — | `204`/`200` |
| GET | `/api/admin/word-bank/phonemes` | — | Fonemas com contagens |
| POST | `/api/admin/word-bank/phonemes` | `code`, `description?` | Fonema criado |
| PATCH | `/api/admin/word-bank/phonemes/[id]` | `code?`, `description?` | Fonema atualizado |
| DELETE | `/api/admin/word-bank/phonemes/[id]` | — | `409` se houver palavras |
| GET | `/api/admin/word-bank/coverage` | `min` (opcional) | Células fonema × posição com totais |

Regras de erro:

- `400` para Zod inválido ou `phonemeId` inexistente;
- `401` sem sessão; `403` sem `role = ADMIN`;
- `404` para ID inexistente (não revelar dados de outro usuário);
- `409` ao apagar fonema com palavras ou criar duplicata
  (`word + phoneme + position`).

## Interface

- Aba **Palavras** em `/painel/administracao?tab=palavras`.
- Sub-abas:
  - **Palavras:** tabela com filtros (fonema, posição, tema, vetada), busca,
    paginação, botão “Nova palavra”, edição em diálogo e confirmação de
    exclusão.
  - **Fonemas:** lista com contagem de palavras/vetadas, criação/edição e
    exclusão bloqueada com mensagem clara.
  - **Cobertura:** matriz fonema × posição, células rasas destacadas e campo
    de mínimo (default 5).
- Estados: carregando, vazio (“Nenhuma palavra neste filtro”), erro com
  mensagem pt-BR e ação de tentar de novo.
- Formulário: `react-hook-form` + `zodResolver`; erros por campo; botão
  desabilitado durante o envio.
- Acessibilidade: labels associados, foco no primeiro campo ao abrir,
  navegação por teclado, `aria-live` para o resultado da ação.

## Segurança e LGPD

- `requireAdmin()` em todas as rotas; a UI também bloqueia, mas a API é a
  autoridade.
- Zod `.strict()` em todos os corpos; nada de `any`.
- Não logar e-mail, nome de paciente, token ou corpo completo; `logger` só
  com IDs internos e códigos.
- `vettedById`/`createdById` guardam IDs internos, não e-mail.
- Exclusão de palavra é definitiva na v1; a UI confirma e o teste cobre o
  caminho. Se auditoria de conteúdo for necessária, v2 adiciona soft delete.

## Migração e rollout

1. Confirmar o estado do banco: `./scripts/db.sh status` (sem pendências/drift).
2. Migração de schema: `BankPhoneme`, `BankWord`, enum e índices (expand-only).
3. Migração de dados: fonemas de `PHONEMES` + palavras de `WORD_BANK`, com
   `ON CONFLICT DO NOTHING` e `vetted = false`.
4. Deploy: a Vercel roda `prisma migrate deploy` no build de produção; UAT
   roda no preview com `PREVIEW_RUN_MIGRATIONS=true`.
5. Rollback: como são tabelas novas, o código anterior continua funcionando;
   não dropar as tabelas enquanto houver curadoria em andamento.
6. A troca do gerador para a base fica para a última tarefa e exige a
   validação da Eliane.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | Normalização de palavra, schemas Zod, cálculo de cobertura, mapeamento de fonemas do seed |
| Integração (rotas) | CRUD de palavras/fonemas, filtros, paginação, 401, 403, 400, 404, 409 |
| Banco real (`yarn test:db`) | Unique `(word, phonemeId, position)`, FK de fonema, seed idempotente |
| Componente | Painel: filtros, formulário, estado vazio, confirmação de exclusão |
| E2E | Opcional na v1; o fluxo admin é coberto por integração + componente |

## Alternativas consideradas

- **Editar o arquivo `wordBank.ts` pela UI:** exigiria escrita no repositório
  ou deploy a cada edição; rejeitado.
- **Usar `ActivityCategory` para temas:** categorias são de atividades, não
  uma taxonomia clínica; misturar confundiria filtros e relatórios.
- **Uma tabela `Word` com imagem/áudio desde já:** aumenta o escopo da v1 e
  antecipa decisões dos jogos; `BankWord` fica focado na curadoria e a v2
  estende com mídia/pares mínimos.
- **Seed manual via script:** não garante conteúdo em produção e depende de
  alguém lembrar de rodar; a migração de dados é determinística.

## Questões abertas

- Mínimo inicial de palavras vetadas por célula (proposta: 5).
- Temas fixos na v1 (proposta) ou administráveis.
- Permitir desmarcar vetagem (proposta: sim, com registro).
