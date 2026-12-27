# Desenho — Papéis na clínica

- Status: in progress
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: 2026-12-27
- Autor: Kiro

## Decisões

### D1 — Papel no vínculo, responsável continua em `Clinic.ownerId`

- **Decisão:** `ClinicMember.role` (`PROFESSIONAL` | `ADMIN`).
- **Motivo:** mudança mínima; a cobrança continua presa à responsável.
- **Alternativa:** tabela de papéis e permissões. Descartada com três papéis.

### D2 — Uma clínica administrada por conta, garantido no banco

- Índice único parcial em `clinic_members("userId")` onde `role = 'ADMIN'` e
  `status = 'ACTIVE'`, como o índice de vaga paga já existente. Promover quem já
  é responsável por uma clínica é recusado no serviço.
- **Motivo:** as rotas continuam descobrindo a clínica pela sessão, sem receber
  id da requisição.

### D3 — Permissões em `lib/clinics/permissions.ts`

- Ações: `view`, `history`, `edit`, `identity`, `publish`, `team`, `billing`,
  `roles`. `requireClinic(userId, ação)` resolve a clínica e o papel.
- Salvar o formulário com mudança em campo de identidade exige `identity`.
- O guard das rotas libera quem tem papel na clínica sem exigir assinatura ou
  cadastro aberto. Criar clínica nova continua como hoje.

## Modelo de dados

```prisma
enum ClinicRole {
  PROFESSIONAL
  ADMIN
}
// em ClinicMember
role ClinicRole @default(PROFESSIONAL)
```

Migração aditiva: enum, coluna com padrão e índice parcial.

## API

| Método | Rota | Ação exigida | Entrada |
| --- | --- | --- | --- |
| PATCH | `/api/painel/clinica/equipe/[memberId]/papel` | `roles` | `{ role }` estrito |

## Interface

Selo do papel na lista da equipe e o botão para a responsável. A administradora
vê "Minha clínica" no menu; os controles que não pode usar não aparecem.

## Segurança e LGPD

Autorização no servidor em todas as rotas; esconder botão não conta. Sair,
remover ou excluir a conta encerra o papel na mesma gravação.

## Migração e rollout

Sem flag: sem promoção, nada muda. Reverter: rebaixar todas; a coluna fica.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | tabela ação x papel |
| Integração | rota de papel: 200, 400, 401, 404 |
| Banco real | índice único, matriz rota x papel, fim do papel ao sair |
| Componente | botões visíveis por papel |
