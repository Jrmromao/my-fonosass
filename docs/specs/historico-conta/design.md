# Desenho — Histórico da conta

- Status: in progress
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: 2026-12-26
- Autor: Kiro

## Decisões

### D1 — Tabela própria, separada de `audit_events`

- **Decisão:** nova tabela `account_events`, cujo dono é a conta afetada.
- **Motivo:** prazo, leitor e conteúdo são diferentes da trilha de segurança.
- **Alternativa:** acrescentar `subjectUserId` em `audit_events`. Descartada:
  misturaria IP e ações de administrador com o que a usuária lê, e prenderia a
  cobrança ao prazo de 6 meses.
- **Consequência:** algumas ações gravam nas duas.

### D2 — O e-mail faz parte do evento

- **Decisão:** o evento nasce com `emailStatus = PENDING`; o envio acontece
  depois da gravação; o cron reenvia o que ficou pendente ou falhou.
- **Motivo:** um envio perdido fica visível e é refeito, sem fila externa.
- **Consequência:** os envios usam `throwOnError`; pode haver e-mail repetido
  se o processo cair entre o envio e a marcação (aceito).

### D3 — Idempotência por `dedupeKey`

- Eventos do Stripe: `<id do evento Stripe>:<tipo>`. Job diário:
  `<id do vínculo>:<tipo>:<data>`. Coluna única; repetição é ignorada.

### D4 — Permissões em um só lugar

- **Decisão:** `lib/clinics/permissions.ts` com a tabela ação x papel e uma
  função que devolve a clínica permitida para a sessão. Todas as rotas e
  serviços da clínica passam por ela.
- **Motivo:** hoje cada serviço busca a clínica pelo `ownerId`; funciona, mas a
  regra está espalhada e nada prova que uma rota nova a aplica.
- **Alternativa:** tabela de papéis (RBAC genérico). Descartada enquanto só
  existem dois papéis.
- **Consequência:** um papel novo é uma coluna na tabela e nos testes.

## Modelo de dados

```prisma
model AccountEvent {
  id            String       @id @default(cuid())
  userId        String       // conta afetada
  clinicId      String?      // preenchido nos eventos da clínica
  createdAt     DateTime     @default(now())
  type          String       // lista fechada em lib/account/events.ts
  metadata      Json?        // datas, valores e ids; nada pessoal
  dedupeKey     String?      @unique
  emailStatus   EmailStatus? // PENDING | SENT | FAILED; null = sem e-mail
  emailAttempts Int          @default(0)
  emailSentAt   DateTime?

  @@index([clinicId, createdAt])
  @@index([userId, createdAt])
  @@index([emailStatus, createdAt])
  @@map("account_events")
}
```

Sem relação com `User`: os eventos de cobrança precisam sobreviver à exclusão
da conta, então a exclusão apaga os demais explicitamente. Um evento sobre uma
profissional que a responsável pode ver é gravado à parte, com `userId` da
responsável e `clinicId`, sem dados de assinatura. Migração só aditiva.

## API

| Método | Rota | Auth | Entrada | Resposta |
| --- | --- | --- | --- | --- |
| GET | `/api/painel/historico` | sessão | `page` (Zod `.strict()`) | `apiOk` com `pagination`, `noStore` |

| GET | `/api/painel/clinica/historico` | responsável | `page` | idem |

A conta e a clínica vêm sempre da sessão; as rotas não aceitam ids.

## Interface

Aba "Histórico" no grupo "Conta". No painel da clínica, a responsável tem o
histórico da clínica. Lista com data, frase (ex.: "Pagamento de
R$ 29,00 confirmado") e "E-mail enviado" ou "E-mail não enviado". Estado
vazio: "Ainda não há nada no seu histórico."

## Segurança e LGPD

- Autorização no servidor; teste para outra conta.
- `type` e `metadata` validados por tipo; sem texto vindo da requisição.
- Entra na exportação, na exclusão e na política de privacidade.
- Limpeza dos eventos vencidos no job diário.

## Migração e rollout

Flag `NEXT_PUBLIC_ACCOUNT_HISTORY_ENABLED` para a aba. O registro começa antes
de a aba aparecer. Reverter: desligar a flag; a tabela pode ficar.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | textos por tipo, reenvio, deduplicação |
| Integração (rotas) | autorização, paginação, exportação, exclusão |
| Banco real | cascata, `dedupeKey` único, um evento por transição |
| E2E | abrir a aba e ver o estado vazio |
