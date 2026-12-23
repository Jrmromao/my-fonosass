# Desenho — Perfil público da fonoaudióloga

- Status: parked (ver motivo em [`requirements.md`](./requirements.md#motivo-do-adiamento))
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

### D6 — Slug estável

- **Decisão:** slug gerado do nome de exibição na primeira publicação, com
  sufixo numérico em caso de colisão; não muda depois.
- **Motivo:** links compartilhados no Instagram não podem quebrar.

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

### D8 — Página "Para a família" como página extra do PDF

- **Decisão:** na hora do download, `pdf-lib` acrescenta uma página no fim do
  PDF já existente. As páginas da atividade não são reabertas nem
  redesenhadas.
- **Motivo:** QR code ou dados sobre a atividade podem atrapalhar o
  exercício; uma página separada também funciona como folha para entregar aos
  pais.
- **Alternativas:** QR code no canto da atividade (descartado: pode
  danificar a atividade); texto no rodapé existente (opcional, fora da v1).
- **Consequências:** o PDF deixa de ser igual para todas; gerar por
  assinante com cache (chave: atividade + versão do perfil). O rodapé e a
  marca d'água atuais do Almanaque continuam aplicados como hoje.

## Modelo de dados

```prisma
model PublicProfile {
  id                String              @id @default(cuid())
  userId            String              @unique
  slug              String              @unique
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
- `/fonoaudiologas/[uf]/[cidade]`: título "Fonoaudiólogas em <Cidade>/<UF>",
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

## Questões abertas

- Ver `requirements.md`: plano elegível, verificação do CRFa, regras do CFFa,
  mensagem do WhatsApp, lista final de especialidades.
