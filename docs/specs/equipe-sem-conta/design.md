# Desenho — Equipe da clínica sem conta (confirmação por e-mail)

- Status: review
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: 2026-12-26
- Autor: Kiro (rascunho para revisão do João)

## Contexto e restrições

- Base: `docs/specs/clinicas` (convites com token SHA-256, `ClinicMember`,
  limite de 20 convites por hora em `audit_events`, job diário
  `/api/cron/clinic-access`, `needsReview`) e `docs/specs/clinica-site`
  (equipe em popup, R7/D9).
- Migrações só por `prisma migrate`, só adições (expand/contract).
- Rotas com `apiOk`/`apiError`, Zod `.strict()`, `guardClinicRoute`,
  `logger` sem dados pessoais.

## Decisões

### D1 — Tabela própria, separada de `ClinicMember`

- **Decisão:** `ClinicListing` guarda a profissional sem conta. Não reaproveita
  `ClinicMember`.
- **Motivo:** `ClinicMember` dá acesso pago e entra em `seatAccessWhere`,
  cobrança, carência e job de continuidade. Uma linha sem conta ali poderia,
  por erro, contar vaga ou liberar acesso. Tabela separada não toca nenhuma
  regra de acesso.
- **Alternativas:** `ClinicMember` com `userId` nulo e campos extras (mistura
  acesso e exibição); JSON na `Clinic` (sem únicos, sem tokens por pessoa).
- **Consequências:** a equipe pública junta duas fontes; o tipo
  `ClinicTeamMember` ganha `kind: 'PROFILE' | 'LISTING'`.

### D2 — Verificação pela própria profissional, por e-mail

- **Decisão:** a entrada nasce `PENDING` e só vira `CONFIRMED` pelo POST da
  página do token. Sem fila do admin.
- **Motivo:** quem confirma é dona do e-mail e confere os próprios dados
  (inclusive o CRFa). Custo operacional zero por entrada; o admin só vê
  exceções (D5).
- **Alternativas:** aprovação do admin (não escala); publicar com declaração
  da clínica (dado de terceiro sem consentimento); consulta automática ao
  CRFa (sem API comum entre os conselhos).
- **Consequências:** sem e-mail funcionando não há entrada pública; o UAT
  precisa da chave do Resend.

### D3 — Ações só por POST; dois tokens

- **Decisão:** `confirmTokenHash` (expira em 14 dias, apagado ao usar) para
  confirmar/recusar/criar conta, e `removeTokenHash` (permanente enquanto a
  entrada existir) para "Remover meu nome". Abrir o link (GET) só mostra a
  página; a ação é um formulário POST com o token no corpo.
- **Motivo:** filtros de e-mail (Safe Links etc.) abrem links e
  confirmariam ou removeriam sozinhos.
- **Alternativas:** um token só (remover dependeria da validade); ação no GET
  (descartado pelo motivo acima).
- **Consequências:** a página do token é server-rendered, `noindex`,
  `no-referrer`; respostas iguais para token inválido, expirado ou usado.

### D4 — "Criar conta e confirmar" usa o convite existente

- **Decisão:** a escolha cria um convite `ClinicMember` para o mesmo e-mail
  (cobrança escolhida pela clínica ao adicionar: "Só vincular" por padrão) e
  leva ao cadastro; quando o vínculo fica `ACTIVE`, `acceptInvite` apaga a
  `ClinicListing` do mesmo e-mail na mesma clínica.
- **Motivo:** uma única porta para contas e vínculos, já testada.
- **Consequências:** até ela terminar o cadastro, a entrada fica `PENDING`
  (não pública).

### D5 — Exceções: 3 recusas em 30 dias marcam a clínica

- **Decisão:** cada recusa grava `clinic.listing.declined` em
  `audit_events`; na terceira em 30 dias, `needsReview = true` com motivo.
  Admin vê o número de recusas e pode excluir entradas.
- **Motivo:** sinal automático de lista inventada, sem fila.

## Modelo de dados

```prisma
enum ClinicListingStatus {
  PENDING
  CONFIRMED
}

/// Profissional da equipe sem conta (docs/specs/equipe-sem-conta). Pública
/// só depois de confirmada por ela mesma pelo link do e-mail.
model ClinicListing {
  id               String              @id @default(cuid())
  clinicId         String
  displayName      String
  crfa             String
  email            String              /// minúsculas
  specialties      String[]            @default([])
  ageGroups        String[]            @default([])
  bio              String?
  status           ClinicListingStatus @default(PENDING)
  confirmTokenHash String?             @unique
  removeTokenHash  String              @unique
  expiresAt        DateTime
  confirmedAt      DateTime?
  declaredById     String              /// usuário que declarou
  declaredAt       DateTime
  createdAt        DateTime            @default(now())
  updatedAt        DateTime            @updatedAt
  clinic           Clinic              @relation(fields: [clinicId], references: [id], onDelete: Cascade)

  @@unique([clinicId, email])
  @@unique([clinicId, crfa])
  @@index([clinicId, status])
  @@map("clinic_listings")
}
```

Migração `clinic_listings`: só cria tabela, enum, índices e FK.

## API

| Método | Rota | Auth | Resposta |
| --- | --- | --- | --- |
| `GET` | `/api/painel/clinica/profissionais` | dona (`guardClinicRoute`) | lista com estado |
| `POST` | `/api/painel/clinica/profissionais` | dona, CSRF, limite | `201`; `400` campos; `409` duplicada; `422` limite de 30; `429` por hora |
| `PUT`/`DELETE` | `/api/painel/clinica/profissionais/[id]` | dona, CSRF | `200`; `404` de outra clínica |
| `POST` | `/api/painel/clinica/profissionais/[id]/reenviar` | dona, CSRF, limite | `200`; `429` |
| `POST` | `/api/equipe/[token]` | pública (token no caminho, ação no corpo: `confirmar`, `criar-conta`, `recusar`, `remover`) | `200` com o próximo passo; `404` uniforme |

## Interface

- Painel da clínica, quadro "Equipe": botão "Adicionar profissional sem
  conta" ao lado de "Convidar"; formulário em popup com a declaração; lista
  com estado, "Reenviar", "Editar", "Excluir".
- Página `/equipe/[token]`: cabeçalho com o nome da clínica, os dados
  digitados por ela, três botões e, separado, "Remover meu nome".
- Página pública: mesma `ClinicTeamGrid` (iniciais, popup, WhatsApp da
  clínica).

## Segurança e LGPD

- Base legal: convite (legítimo interesse da clínica, dado mínimo e por 14
  dias) e, depois, consentimento da própria profissional (confirmação
  registrada em `confirmedAt`).
- Apagamento: recusar, remover, expirar, excluir a clínica ou a conta da
  dona. Nada fica guardado para "reativar".
- Logs só com ids; e-mails nunca no log.
- Exportação de dados da dona: lista do que ela publicou (sem e-mails de
  terceiros além do que ela mesma digitou).

## Migração e rollout

- Migração aditiva; atrás de `isClinicsEnabled()`; o botão do painel só
  aparece com a flag.
- Ordem: migração → domínio/API → página do token → painel → smoke no UAT
  com Resend → produção.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | Schema da entrada; textos do e-mail; componentes do painel e da página do token |
| Integração (rotas) | 201/400/401/403/404/409/422/429 do painel; GET do token não muda nada; POST confirma/recusa/remove; respostas iguais para tokens ruins |
| Banco real | únicos, limite de 30 em paralelo, aguardando fora da página, aceite apaga a entrada, edição sensível volta para aguardando, 3 recusas marcam `needsReview`, cascatas, expiração no job |

## Alternativas consideradas

Ver D1–D3. Também descartados: lista livre sem confirmação (risco LGPD) e
exigir conta para aparecer na equipe (é o problema atual).

## Questões abertas

Ver `requirements.md` (Q1, Q2).
