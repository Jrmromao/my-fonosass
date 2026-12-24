# Desenho — Perfil público da fonoaudióloga

- Status: in progress
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: 2026-12-23
- Autor: João (rascunho preparado com o agente)

## Contexto e restrições

- Next.js App Router, Prisma/Postgres 17, Clerk, `apiOk`/`apiError`, `logger`.
- Migração só por `yarn prisma migrate dev`; esta feature só **adiciona**
  tabela, enums e um valor de enum, então é compatível com o código em
  produção (expand/contract).
- Hoje não existe agenda nem modelo de paciente; a v1 não cria nenhum.

## Decisões

### D1 — Modelo próprio, 1:1 com `User`

- **Decisão:** nova tabela `PublicProfile` com `userId` único, em vez de
  colunas novas em `User`.
- **Motivo:** dados públicos ficam separados dos dados da conta; apagar ou
  despublicar não mexe em `User`.
- **Alternativas:** colunas em `User` (mistura público e privado).
- **Consequências:** um join a mais nas páginas públicas.

### D2 — Visibilidade calculada na consulta

- **Decisão:** visível = `published = true` e `moderationBlocked = false` e
  assinatura no plano Profissional com `status = ACTIVE`. Calculado em toda
  consulta pública.
- **Motivo:** cumpre R6 sem job agendado nem webhook novo.
- **Alternativas:** copiar o estado da assinatura para o perfil via webhook
  (duas fontes de verdade).
- **Consequências:** a consulta de cidade precisa de índice em
  `(uf, cityIbgeCode, published)`.

### D3 — Contato só por link do WhatsApp

- **Decisão:** botão `wa.me` com mensagem padrão; nenhum formulário.
- **Motivo:** é o canal que as fonoaudiólogas já usam e não exige guardar
  dados de visitantes (LGPD).
- **Alternativas:** formulário de contato (dados de terceiros, spam,
  moderação); agendamento (fora de âmbito).

### D4 — Cidades pela lista do IBGE

- **Decisão:** guardar `uf` e `cityIbgeCode`; nomes e slugs vêm de um JSON
  estático do IBGE em `lib/geo/municipios.json`.
- **Motivo:** evita duplicatas ("Florianopolis", "Florianópolis/SC") e gera
  URLs estáveis.
- **Alternativas:** texto livre (duplicatas), API do IBGE em tempo real
  (dependência externa).

### D5 — Listas fechadas para especialidades, faixa etária e modalidade

- **Decisão:** enums Prisma, rótulos em pt-BR no front.
- **Motivo:** permite filtros simples (R5) e evita termos não permitidos pelo
  CFFa nos campos estruturados.
- **Alternativas:** texto livre (sem filtro, sem controle).

### D6 — Nome de usuário escolhido pela assinante (revisado em 2026-12-24)

- **Decisão:** como no Instagram, a assinante escolhe um nome de usuário
  (`@ana.souza`) no formulário, guardado na coluna `slug`. Regras em
  `lib/public-profile/handle.ts`: 3 a 30 caracteres, letras sem acento,
  números, `.` e `_`, sem ponto no início/fim ou `..`, lista de nomes
  reservados. Sugestão automática a partir do nome; verificação ao digitar
  (`GET /api/painel/perfil-publico/usuario?nome=`); nome em uso = 409.
- **Motivo:** pedido do dono; o link fica fácil de divulgar no Instagram e
  no WhatsApp.
- **Alternativas:** slug gerado do nome e fixo (versão anterior).
- **Consequências:** a assinante pode trocar o nome de usuário; o link antigo
  deixa de funcionar (o formulário avisa) e o nome fica livre para outra
  pessoa. Sem migração: a coluna `slug` já era única e opcional.

### D7 — Dois planos pagos

- **Decisão:** novo valor `PROFISSIONAL` em `TierType`, com preço próprio no
  Stripe (proposta R$ 49/mês e plano anual). `PRO` continua sendo o plano
  Atividades (R$ 29/mês).
- **Motivo:** adicionar valor de enum é compatível com o código em produção;
  não renomeia nem migra assinaturas existentes.
- **Alternativas:** renomear `PRO` (quebra compatibilidade, exige dois
  deploys); flag booleana na assinatura (esconde o plano do Stripe).
- **Consequências:** checkout, webhook do Stripe e página de planos precisam
  conhecer o novo plano; decidir se as assinantes atuais mantêm R$ 29.

### D8 — Folha "Para a família" como PDF separado (revisado em 2026-12-24)

- **Decisão:** a folha é um PDF de uma página gerado no download pelo painel
  (`GET /api/painel/perfil-publico/folha-familia`, `pdf-lib` + `qrcode`). As
  atividades não são tocadas.
- **Motivo:** o download de atividade hoje é um link pré-assinado do S3 (uma
  página) ou um zip (várias), e as páginas podem ser PNG/JPG. Acrescentar
  uma página exigiria passar todos os bytes pelo servidor, mudar o hook do
  cliente e a rota antiga `/api/files/[fileId]/download`. A folha separada
  dá o mesmo resultado para a família sem esse risco.
- **Alternativas:** página extra no fim de cada PDF (versão anterior desta
  decisão); QR code sobre a atividade (descartado: pode danificar a
  atividade).
- **Consequências:** a assinante imprime a folha uma vez e entrega junto com
  as atividades. O texto usa as fontes padrão do PDF (WinAnsi); caracteres
  fora dela são trocados ou removidos em vez de falhar.

### D9 — Fase de fundadoras: elegibilidade pelo plano atual

- **Decisão:** `PROFILE_TIERS = ['PRO']` em
  `lib/public-profile/visibility.ts`; as rotas exigem assinatura ativa (ou
  admin) via `getEffectiveAccess`. D7 (plano Profissional) fica adiado.
- **Motivo:** o dono quer o perfil como recurso para as primeiras assinantes,
  sem mexer em Stripe, checkout e webhook agora.
- **Consequências:** quando o plano Profissional existir, muda só a lista de
  tiers e o guard das rotas.

### D10 — Endereço das páginas por cidade

- **Decisão:** `/fonoaudiologia/<uf>/<cidade>` com UF em minúsculas e slug
  da cidade do IBGE; perfis em `/@<usuario>`. A página fica em
  `app/fono/[slug]` (pastas com `@` são slots de rotas paralelas no App
  Router); `next.config.js` reescreve `/@:handle` para ela e redireciona
  `/fono/:handle` para `/@:handle` (308).
- **Motivo:** neutro em gênero e igual ao termo buscado pelos pais.
- **Consequências:** UF em maiúsculas ou cidade inexistente cai em "não
  encontrado" (com `noindex`).

## Modelo de dados

```prisma
model PublicProfile {
  id                String              @id @default(cuid())
  userId            String              @unique
  slug              String?             @unique  // definido na primeira publicação
  displayName       String              // até 80
  crfa              String              // ex.: "3-11387"
  uf                String              // "SC"
  cityIbgeCode      String              // "4205407"
  neighborhood      String?             // até 60
  specialties       ProfileSpecialty[]
  ageGroups         ProfileAgeGroup[]
  modalities        ProfileModality[]
  bio               String?             // até 600
  whatsapp          String              // só dígitos, com DDD, sem 55
  published         Boolean             @default(false)
  publishedAt       DateTime?
  includeFamilyPage Boolean             @default(true)
  moderationBlocked Boolean             @default(false)
  createdAt         DateTime            @default(now())
  updatedAt         DateTime            @updatedAt
  user              User                @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([uf, cityIbgeCode, published])
}

enum ProfileSpecialty {
  LINGUAGEM
  FALA
  MOTRICIDADE_OROFACIAL
  VOZ
  AUDIOLOGIA
  DISFAGIA
  FLUENCIA
  APRENDIZAGEM
  TEA
  NEUROLOGIA
}

enum ProfileAgeGroup {
  BEBES
  CRIANCAS
  ADOLESCENTES
  ADULTOS
  IDOSOS
}

enum ProfileModality {
  PRESENCIAL
  ONLINE
  DOMICILIO
}
```

- `User` ganha a relação `publicProfile PublicProfile?`.
- `TierType` ganha o valor `PROFISSIONAL` (D7).
- `ConsentType` ganha o valor `PUBLIC_PROFILE` (adicionar valor de enum é
  permitido no mesmo release).
- A lista de especialidades precisa da revisão da Eliane antes da migração.

## API

| Método | Rota | Auth | Entrada | Resposta |
| --- | --- | --- | --- | --- |
| GET | `/api/painel/perfil-publico` | assinante | — | `apiOk(profile \| null)`, `noStore` |
| PUT | `/api/painel/perfil-publico` | plano Profissional ativo | campos do perfil (Zod `.strict()`) | `apiOk(profile)`; 400 campos inválidos |
| POST | `/api/painel/perfil-publico/publicar` | plano Profissional ativo | `{ consent: true }` | `apiOk({ slug })`; 400 sem consentimento; 403 bloqueado por moderação |
| POST | `/api/painel/perfil-publico/despublicar` | assinante | — | `apiOk()` |
| POST | `/api/admin/perfil-publico/[id]/moderar` | `role = ADMIN` | `{ blocked: boolean }` | `apiOk()` |

- Sem plano Profissional ativo: 403 nas rotas de escrita.
- Rate limit no PUT (ex.: 20 por hora por usuária).
- Páginas públicas leem pelo Prisma no servidor; não há API pública.
- Logs só com `userId`/`profileId`.

## Interface

- `/painel/perfil-publico`: formulário, pré-visualização, botão "Publicar
  perfil" com caixa de consentimento, botão "Despublicar", link do perfil
  publicado. Texto de orientação sobre as regras do CFFa acima da
  apresentação.
- `/fono/[slug]`: cartão com iniciais, nome, CRFa, cidade/UF, chips de
  especialidade, faixas etárias e modalidades, apresentação, botão "Falar no
  WhatsApp". Rodapé "Perfil no Almanaque da Fala".
- `/fonoaudiologia/[uf]/[cidade]`: título "Fonoaudiologia em <Cidade>/<UF>",
  filtros por especialidade e modalidade (parâmetros na URL), lista paginada
  no servidor, estado vazio.
- Seguir `DESIGN_SYSTEM.md`; sem emojis; sem menção a IA.

## Segurança e LGPD

- Autorização no servidor em todas as rotas; a usuária só edita o próprio
  perfil.
- Consentimento registrado em `ConsentRecord` (`PUBLIC_PROFILE`) ao publicar.
- `onDelete: Cascade` garante a exclusão junto com a conta; o fluxo de
  `AccountDeletion` e a exportação de dados passam a incluir o perfil.
- Saída escapada: `safeJsonLd` no JSON-LD; o texto da apresentação é
  renderizado como texto, nunca HTML.
- O número do WhatsApp é público por escolha da assinante, mas não vai para
  logs.

## Migração e rollout

1. Migração aditiva (`add_public_profile`): tabela, enums, valor
   `PUBLIC_PROFILE`. Compatível com o código em produção.
2. Deploy do painel e das páginas atrás de flag `PUBLIC_PROFILE_ENABLED`.
3. Testar no UAT (AdF_preview) com perfis de teste.
4. Ligar a flag em produção; convidar as assinantes atuais.
5. Reverter: desligar a flag (páginas retornam 404); a tabela fica.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | schema Zod (CRFa, WhatsApp, limites), geração de slug, link do WhatsApp, busca de cidade no IBGE, página "Para a família" (acrescentada no fim, atividade inalterada) |
| Integração (rotas) | GET/PUT/publicar/despublicar/moderar: sucesso, 401, 403, 400 |
| Banco real (`test:db`) | visibilidade (publicado + plano Profissional ativo + não bloqueado), cascata na exclusão, query de cidade com filtros e paginação |
| E2E | assinante preenche, publica, abre a página pública e o botão de WhatsApp |

## Alternativas consideradas

- **Diretório aberto a qualquer fonoaudióloga** (como o BoaConsulta): mais
  perfis, mas sem ligação com a assinatura e com dados não consentidos.
- **Agendamento na v1:** valor maior, mas exige construir agenda e lidar com
  dados de pacientes; meses de trabalho.

## Limitações conhecidas

- **"Não encontrado" responde 200:** o `app/loading.tsx` da raiz faz o Next
  começar o streaming antes de `notFound()`, então perfis ocultos e cidades
  inexistentes respondem 200 com `<meta name="robots" content="noindex">`
  (mesmo comportamento de outras páginas dinâmicas do site). O Google não
  indexa essas páginas.
- **Moderação sem tela:** a rota admin existe, mas não há lista de perfis no
  painel de administração ainda (tarefa aberta).

## Questões abertas

- Ver `requirements.md`: plano elegível, verificação do CRFa, regras do CFFa,
  mensagem do WhatsApp, lista final de especialidades.
