# Requisitos — Curadoria do Banco de Palavras (v1)

- Status: review
- Dono: João (produto)
- Revisão clínica: Eliane (fonoaudióloga)
- Atualizado: 2026-12-22
- Spec: `docs/specs/word-bank-curation/`
- PR/issue: a definir na implementação

## Contexto

A qualidade clínica das atividades depende de um banco de palavras vetado por
uma fonoaudióloga: qual palavra carrega qual fonema, em que posição e com que
tema. Hoje esse banco está em código (`lib/activities/wordBank.ts`): cerca de
110 palavras, poucos fonemas e temas concentrados em R e S. A fono não
consegue editá-lo sem um desenvolvedor e um deploy.

**Objetivo da v1:** uma UI administrativa onde a fono (ADMIN) faz CRUD de
**palavras** e **fonemas**, com os dados na base em vez do código. A ligação
ao gerador de atividades fica para o fim da v1 e só acontece depois de o CRUD
estar estável.

## Usuário-alvo

A fonoaudióloga supervisora com `role = ADMIN` no banco. Não é técnica: a UI
precisa ser simples, em pt-BR e sem jargão. Nenhum dado pessoal dela (e-mail,
telefone, nome de paciente) deve ser armazenado na spec ou em logs.

## Requisitos

### R1 — Banco de palavras na base de dados

**História:** Como fono, quero que o banco de palavras viva na aplicação (não no
código) para o poder gerir sem depender de um desenvolvedor.

**Critérios (EARS):**

- QUANDO a funcionalidade é instalada, o sistema DEVE ter uma tabela
  `BankWord` com: `word`, `phoneme`, `position` (initial/medial/final),
  `syllables`, `themes` (lista), `vetted` (booleano), autor/revisor e
  timestamps.
- O sistema DEVE ter uma tabela `BankPhoneme` com chave única (`code`),
  descrição curta opcional e timestamps, para que o CRUD de fonemas de R3
  não dependa de uma lista fixa no código.
- O sistema DEVE semear as palavras já existentes em `wordBank.ts`, marcadas
  como NÃO vetadas (`vetted = false`), para a fono começar com conteúdo em
  vez de uma página vazia.
- O seed DEVE ser idempotente: rodar de novo não duplica palavras, fonemas
  nem altera o que a fono já editou.
- O sistema NÃO DEVE permitir duas palavras iguais para o mesmo
  fonema + posição.
- O sistema DEVE preservar acentos e caracteres pt-BR sem mojibake.

### R2 — CRUD de palavras

**História:** Como fono, quero adicionar, editar, aprovar e remover palavras,
para sanear o banco por fonema.

**Critérios:**

- QUANDO a fono abre a UI, o sistema DEVE listar as palavras com filtro por
  fonema, posição, tema e estado de vetagem, com paginação no servidor.
- QUANDO a fono cria ou edita uma palavra, o sistema DEVE validar com Zod:
  palavra não vazia, fonema existente, posição válida, sílabas ≥ 1, temas da
  lista permitida e sem campos desconhecidos (`.strict()`).
- QUANDO a fono marca uma palavra como "vetada", o sistema DEVE registrar
  quem vetou e quando; ao desmarcar, DEVE limpar esses campos.
- QUANDO a fono apaga uma palavra, o sistema DEVE pedir confirmação na UI.
- O sistema DEVE exibir estados de carregamento, lista vazia e erro em pt-BR.

### R3 — CRUD de fonemas

**História:** Como fono, quero gerir a lista de fonemas, para cobrir os sons que
trabalho na prática.

**Critérios:**

- QUANDO a fono cria um fonema, o sistema DEVE exigir uma chave única (ex.:
  `NH`) e aceitar uma descrição curta opcional.
- O sistema NÃO DEVE permitir apagar um fonema que ainda tenha palavras
  associadas (evita órfãos).
- O sistema DEVE mostrar, por fonema, quantas palavras existem e quantas estão
  vetadas.
- O sistema NÃO DEVE aceitar chave vazia, duplicada ou com formato inválido.

### R4 — Acesso restrito

**História:** Como dono do produto, quero que só a fono/admin aceda à curadoria.

**Critérios:**

- QUANDO um utilizador sem `role = ADMIN` tenta aceder, o sistema DEVE negar
  (redirecionar/404) tanto na UI como nas rotas de API.
- As rotas de API de leitura e escrita DEVEM validar sempre a autorização no
  servidor (não confiar só na UI).
- O sistema NÃO DEVE revelar a existência da área administrativa para quem
  não é admin.

### R5 — Visão de profundidade (ajuda a priorizar curadoria)

**História:** Como fono, quero ver onde faltam palavras, para saber o que curar
primeiro.

**Critérios:**

- O sistema DEVE mostrar, por combinação fonema × posição (e tema quando
  aplicável), quantas palavras vetadas existem, destacando células rasas
  abaixo de um mínimo configurável.
- QUANDO o mínimo muda na UI, o sistema DEVE recalcular os destaques sem
  alterar os dados.

## Requisitos não funcionais

- **Desempenho:** a lista administrativa responde em até 300 ms no servidor
  com 2.000 palavras e filtros comuns; paginação e índices cobrem os filtros.
- **Acessibilidade:** teclado, foco visível, contraste e rótulos em todos os
  controles; diálogos fecham com Esc.
- **LGPD e segurança:** a spec, os logs e os erros não contêm e-mail, nome de
  paciente, token ou ID de produção. A autoria/revisão usa IDs internos do
  `User`; a UI mostra apenas o necessário.
- **Qualidade:** sem `any`; entradas validadas com Zod; respostas de API no
  formato `apiOk`/`apiError`.
- **Idioma:** toda a interface em pt-BR, sem emojis.

## Fora de âmbito (v1 — fica para v2)

- Configuração de parâmetros por tipo de atividade (nº de palavras, etc.).
- UI de aprovação por fonema × tipo de atividade para libertar geração.
- Importação por CSV (descartada — a fono prefere UI).
- Migração do gerador (`getBankWords`/`getDistractors`) para ler da BD —
  entra como fase final, depois do CRUD estável, para não arriscar a geração
  enquanto a UI é construída.
- Imagens, áudio e pares mínimos dos jogos; ver `docs/games-plan.md` (v2).

## Riscos e dependências

- **Migração:** o histórico atual começa em `0_init` (squash de 2026-11-19) e
  tem a migração `library_topic_public_content`. Antes de criar a migração da
  `BankWord`, rodar `./scripts/db.sh status` e confirmar que não há pendência
  ou drift. Nunca usar `db push`, `db execute` ou reset.
- **Taxonomia:** `lib/activities/wordBank.ts` usa chaves antigas (`R`, `r`)
  enquanto `lib/phonemes.ts` usa `R_FORTE`/`R_FRACO`. O seed precisa do
  mapeamento explícito e a Eliane precisa confirmar a classificação.
- **Adoção:** a funcionalidade só gera valor se a fono investir tempo a curar
  centenas de palavras. É um risco de processo, não de código.
- **Qualidade clínica:** palavras semeadas entram como `vetted = false`; o
  gerador não deve consumir a tabela até a fase final e a revisão da Eliane.

## Questões abertas

- Qual o mínimo inicial de palavras vetadas por célula (fonema × posição) para
  destacar como "rasa"? Proposta: 5, ajustável na UI.
- A lista de temas continua fixa em código na v1 ou passa a ser administrável?
  Proposta: fixa na v1; administrável só se a fono pedir.
- Desmarcar uma palavra vetada deve ser permitido para ADMIN? Proposta: sim,
  com registro de quem desmarcou e quando.

## Verificação

| Requisito | Evidência (teste/comando) |
| --- | --- |
| R1 | Teste de banco para constraints/seed idempotente + `yarn test:db` |
| R2 | Testes unitários dos schemas/serviço + integração das rotas de palavras |
| R3 | Integração de fonemas, incluindo 409 ao apagar fonema com palavras |
| R4 | Integração 401/403 nas rotas + teste da página admin |
| R5 | Teste unitário do cálculo de cobertura + integração do endpoint |
| NFR | `yarn test`, `yarn build` e revisão de acessibilidade |
