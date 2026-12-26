# Desenho — Clínicas no perfil público

- Status: in progress (aprovada pelo dono em 2026-12-24)
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: 2026-12-24
- Autor: João (rascunho preparado com o agente)

## Contexto e restrições

- Reaproveita o que o perfil público já tem: regras de nome de usuário
  (`lib/public-profile/handle.ts`), IBGE (`lib/geo`), WhatsApp, Instagram e
  site (`social.ts`, `OUTBOUND_REL`), foto (`photo.ts`, S3 privado), guarda
  das rotas, auditoria e consentimento.
- Migrações só por `yarn prisma migrate dev`, todas aditivas (compatíveis com
  o código em produção).
- Sem cobrança na v1 (fase de fundadoras).

## Decisões

### D1 — Clínica como modelo próprio, com uma responsável

- **Decisão:** tabela `Clinic` com `ownerId` (1 clínica por responsável na
  v1) e tabela `ClinicMember` para a equipe.
- **Motivo:** a clínica tem dados que a profissional não tem (CNPJ,
  endereço, horário) e um ciclo de aprovação próprio.
- **Alternativas:** marcar um `PublicProfile` como "clínica" (mistura
  pessoa física e jurídica, regras diferentes de visibilidade).
- **Consequências:** mais um conjunto de rotas e telas; o modelo já aceita
  várias responsáveis no futuro trocando `ownerId` por papel em
  `ClinicMember`.

### D2 — Espaço de nomes `/@` compartilhado, garantido no banco

- **Decisão:** nova tabela `PublicHandle(handle PK, kind, profileId?,
  clinicId?)`. Todo `@` de perfil e de clínica tem uma linha nela; a chave
  primária garante que dois donos nunca tenham o mesmo nome. A migração
  copia os `slug` já existentes dos perfis.
- **Motivo:** checar duas tabelas no código deixaria uma corrida (dois
  cadastros ao mesmo tempo com o mesmo nome).
- **Alternativas:** clínicas em `/clinica/<nome>` (sem colisão, mas quebra o
  padrão Instagram que o dono pediu); checagem só no código (corrida).
- **Consequências:** salvar perfil e clínica passa a gravar `PublicHandle` na
  mesma transação. A rota `/@:handle` resolve o dono pela tabela e mostra a
  página de perfil ou de clínica.

### D3 — Aprovação manual com CNPJ

- **Decisão:** `status`: `DRAFT` → `PENDING_REVIEW` → `APPROVED` |
  `REJECTED`; `suspended` separado. Mudança de nome, CNPJ ou endereço numa
  clínica aprovada liga `needsReview` sem tirar do ar.
- **Motivo:** impedir que alguém publique a clínica de outra pessoa, sem
  travar correções simples (horário, apresentação).
- **Alternativas:** publicar direto e moderar depois (risco de marca falsa
  com o nome de uma clínica real); consulta automática na Receita (fora da
  v1).

### D4 — Convite por e-mail; vínculo só com o mesmo e-mail confirmado

- **Decisão:** `ClinicMember` guarda `invitedEmail` (minúsculas) e `userId`
  vazio até o vínculo. Um token aleatório (guardado só como hash SHA-256) vai
  no link do e-mail. Ao abrir o link logada, ou ao concluir o cadastro, o
  sistema liga o convite à conta **somente se** o e-mail primário confirmado
  no Clerk for igual a `invitedEmail`. Conta já existente: o convite aparece
  também no painel (busca por e-mail confirmado), sem precisar do link.
- **Motivo:** a clínica precisa dar acesso a quem ainda não tem conta; ligar
  por e-mail sem confirmação permitiria sequestrar vagas.
- **Alternativas:** convite só por `@usuario` (versão anterior; não cobre
  quem não tem conta); convites do próprio Clerk (Invitations API) — dá para
  usar no envio, mas o vínculo continua decidido no nosso servidor.
- **Consequências:** o servidor lê ao vivo no Clerk o e-mail primário e se
  ele está confirmado, ao listar os convites e ao aceitar (em vez de um
  passo em `getOrCreateDbUser`, que guarda o e-mail só na criação da conta).
  O vínculo nasce no aceite; o e-mail do convite é apagado nesse momento ou
  quando o convite expira (job diário).
- **Troca "Só vincular" para "A clínica paga" de quem já está na equipe:**
  `ClinicMember.pendingBilling = CLINIC` guarda o pedido e reserva a vaga até
  a profissional aceitar ou recusar.

### D4a — Vagas e acesso pela clínica

- **Decisão:** `Clinic.seatLimit` (inteiro, definido pelo admin, padrão 5 no
  protótipo). Vagas ocupadas = membros `ACTIVE` + convites `INVITED` não
  expirados, ambos com `billing = CLINIC`, contados em transação ao convidar
  ou ao trocar para "A clínica paga". `SELF` e `ENDED` não ocupam vaga.
  Uma profissional usa no máximo 1 vaga paga (índice parcial único).
- **Acesso:** `hasActiveSubscription(userId)` em `lib/access.ts` passa a
  retornar verdadeiro também quando a profissional tem acesso pela clínica
  (D4b): vínculo `ACTIVE` com `billing = CLINIC` numa clínica que está
  pagando, ou um vínculo dentro da carência (`accessUntil > agora`). A regra
  de visibilidade do perfil (`visibleProfileWhere`) ganha o mesmo `OR`.
- **Motivo:** um único ponto decide o acesso; downloads, biblioteca e perfil
  já passam por ele.
- **Consequências:** o acesso pela vaga não cria nada no Stripe. Quando o
  plano de clínica existir, `seatLimit` passa a vir da quantidade comprada.

### D4b — Quem paga: `billing` por profissional, carência de 14 dias

- **Decisão:** `ClinicMember.billing` com `CLINIC` ("A clínica paga", padrão)
  ou `SELF` ("Só vincular"), escolhido no convite e alterável depois pela
  responsável.
- **Assinatura própria ao aceitar `CLINIC`:** a tela de aceite consulta a
  assinatura da profissional. Se houver uma gerida pelo Stripe (`paymentId`
  preenchido) e ativa, mostra a data do fim do período e o aviso de que não
  haverá novas cobranças. Só depois do aceite explícito o servidor chama
  `stripe.subscriptions.update(id, { cancel_at_period_end: true })`, grava
  `ownCancelScheduled = true` e registra `clinic.member.accept` com
  `billing` e a data na auditoria. Assinaturas de teste (sem `paymentId`)
  não passam pelo Stripe. Sem reembolso; o acesso não é cortado porque o
  plano próprio vale até a data e a vaga cobre o resto.
- **Ordem no aceite:** primeiro o Stripe, depois a transação no banco. Se o
  Stripe falhar, o aceite volta com erro e nada muda; se o banco falhar
  depois do Stripe, o servidor desfaz o agendamento (`cancel_at_period_end:
  false`) e registra o erro.
- **Carência, quando a perda é do vínculo** (remoção ou troca para `SELF`):
  o vínculo removido vira `ENDED` (em vez de apagado) com
  `accessUntil = agora + 14 dias`; na troca para `SELF` o vínculo continua
  `ACTIVE` e ganha o mesmo `accessUntil`. Na hora, sai a pergunta de D4c.
- **Carência, quando a perda é da clínica** (cancelamento agendado pela
  responsável, assinatura dela encerrada ou clínica suspensa): `accessUntil`
  é gravado em todos os vínculos `CLINIC` no evento que causa a perda
  (webhook do Stripe ou ação de suspender no admin), com as datas de D4c.
  Enquanto a clínica "está pagando" (não suspensa e responsável ativa) o
  acesso vale pela vaga; depois, só até `accessUntil`. Como rede de
  segurança, se o webhook falhar, a regra de acesso também aceita
  `min(Clinic.suspendedAt, fim do período da responsável) + 14 dias`.
- **Manter minha assinatura:** se `ownCancelScheduled = true`, o vínculo
  pago acabou e o período próprio ainda não venceu, o painel e o e-mail
  mostram "Manter minha assinatura", que chama
  `cancel_at_period_end: false` e zera `ownCancelScheduled`.
- **Troca de `SELF` para `CLINIC`:** passa pelo mesmo aceite da
  profissional (convite de troca no painel); até ela aceitar, nada muda na
  cobrança dela.
- **Motivo:** a profissional não perde acesso de surpresa nem paga em dobro,
  e a cobrança dela só muda com o aceite dela.
- **Alternativas:** cancelar a assinatura própria na hora com reembolso
  proporcional (mais suporte e risco no Stripe); deixar as duas cobranças
  correndo (paga em dobro); cortar o acesso no mesmo dia em que a clínica
  deixa de pagar (atrito e reclamação).
- **Consequências:** o webhook de assinatura passa a avisar as profissionais
  da clínica quando a responsável perde a assinatura. Reconvidar uma
  profissional `ENDED` reaproveita a mesma linha (por causa do único
  `clinicId + userId`) e zera `accessUntil` e a pergunta.

### D4b (revisão de 25/12/2026) — Segurança da troca de cobrança

- Vaga paga só é aceita se a assinatura da responsável estiver ativa e sem
  cancelamento agendado; se o Stripe não responder, recusa.
- Assinatura própria em atraso ou com cobrança pendente: com confirmação, é
  cancelada na hora e a fatura aberta é anulada (ela não teve acesso no período).
  O cancelamento acontece antes da gravação no banco, porque não tem volta.
- Convidar de novo quem ainda está na carência mantém a carência e a opção de
  manter a assinatura; recusar, cancelar ou expirar o convite volta a `ENDED`.
- Quem passa a "Só vincular" e é removida mantém o registro até o fim da carência.

### D4c — Pergunta "quer continuar?" quando a clínica deixa de pagar

- **Decisão:** um único serviço, `askToContinue(memberIds, accessUntil,
  reason)`, chamado em todo evento que encerra o acesso pago (D4b): webhook
  `customer.subscription.updated` quando a responsável agenda o
  cancelamento (o mesmo ponto que hoje manda "Subscription cancelled"),
  `customer.subscription.deleted` sem agendamento (falha de pagamento ou
  cancelamento imediato), suspensão no admin, remoção e troca para `SELF`.
  Grava `continuationAskedAt` e `accessUntil` no vínculo e manda o e-mail.
  O webhook é idempotente: se `continuationAskedAt` já existe para o mesmo
  `accessUntil`, não manda de novo.
- **Data do fim:** cancelamento agendado = fim do período da responsável +
  14 dias; perda imediata = agora + 14 dias. A mesma data alimenta
  `hasActiveSubscription` (D4b), a faixa e os e-mails.
- **"Assinar por conta própria":** a rota de checkout existente
  (`/api/stripe/create-checkout`) aceita a origem `clinic` e calcula no
  servidor `subscription_data.trial_end = accessUntil` (o Stripe exige pelo
  menos 48 horas no futuro; abaixo disso, cobra na hora e o fim da
  carência perde efeito). O webhook `checkout.session.completed` com essa
  origem troca o vínculo para `SELF`, libera a vaga e grava
  `continuationChoice = OWN_SUBSCRIPTION`.
- **"Continuar com a conta gratuita":** só grava a escolha (some a faixa e
  os lembretes). Na data, o acesso acaba pela regra de sempre: uso gratuito,
  perfil fora do ar pela `visibleProfileWhere`, nada apagado.
- **"Excluir minha conta":** link para o fluxo atual
  (`/api/user-data/delete`) com login e confirmação; não há exclusão por
  link de e-mail.
- **Sem resposta:** equivale a conta gratuita; nenhuma ação no Stripe.
- **Lembrete e aviso final:** Vercel Cron diário em
  `/api/cron/clinic-access` (protegido por `CRON_SECRET`) manda o lembrete
  a quem tem `accessUntil` em até 3 dias e `continuationChoice` vazio, e o
  aviso "seu acesso pela clínica terminou" a quem passou da data. Marca
  `reminderSentAt` / `endNoticeSentAt` para não repetir. Aprovado pelo
  dono (2026-12-24). O Vercel só roda crons em produção: no UAT a rota é
  chamada à mão por `scripts/run-clinic-cron.mjs` (envia o
  `Authorization: Bearer $CRON_SECRET`).
- **Responsável desfaz o cancelamento:** o webhook detecta a volta de
  `cancel_at_period_end` para falso, limpa `accessUntil`,
  `continuationAskedAt` e a escolha dos vínculos ainda `CLINIC`, e avisa as
  profissionais. Quem já assinou por conta própria já está em `SELF` e não
  muda.
- **Motivo:** a profissional decide com antecedência; a conta nunca é
  apagada nem cobrada por omissão (LGPD e CDC).
- **Alternativas:** cobrar a assinatura própria na hora (paga em dobro até
  a data); excluir a conta de quem não responde (perde dados sem
  consentimento); só avisar sem perguntar (ela descobre quando o acesso
  some).

### D5 — Visibilidade calculada na consulta

- **Decisão:** clínica visível = `APPROVED`, não `suspended`, `published`,
  responsável com assinatura ativa no período (mesma regra do perfil). Membro
  visível na clínica = vínculo `ACTIVE` e perfil publicado com acesso
  (assinatura própria, vaga ou carência, D4a/D4b). Vínculo `ENDED` não
  aparece na clínica, mesmo dentro da carência.
- **Motivo:** sem job agendado; a mesma fonte de verdade do perfil.

### D6 — Google Maps por link, sem incorporação

- **Decisão:** botão "Como chegar" com
  `https://www.google.com/maps/search/?api=1&query=<rua, número, bairro,
  cidade - UF, CEP>`, `OUTBOUND_REL`, nova aba.
- **Motivo:** gratuito, sem chave de API, sem cookies de terceiros; no
  celular abre o app de mapas.
- **Alternativas:** Maps Embed API (chave com faturamento, cookies do Google,
  exigiria consentimento e mudança na política de cookies).

### D7 — SEO

- **Decisão:** JSON-LD `MedicalClinic` com nome, endereço postal, telefone e
  `openingHours` apenas se o texto do horário for estruturado no futuro (v1
  manda só nome, endereço e telefone). Sem `sameAs`. Links externos com
  `OUTBOUND_REL`. Sitemap com clínicas visíveis.
- **Motivo:** o dono quer que o site não repasse ranking para fora.

### D8 — Logo reaproveita o fluxo da foto do perfil

- **Decisão:** mesmo processamento (`processPhoto`: 512x512 WebP, sem EXIF),
  chave `clinics/<clinicId>/<uuid>.webp`, servida por
  `/api/clinicas/logo/[handle]` só com a clínica visível.

## Modelo de dados

```prisma
model Clinic {
  id              String         @id @default(cuid())
  ownerId         String         @unique // 1 clínica por responsável (v1)
  handle          String         @unique // espelha PublicHandle
  name            String         // até 80
  cnpj            String         // só dígitos, validado
  showCnpj        Boolean        @default(false)
  cep             String         // 8 dígitos
  street          String         // até 120
  number          String         // até 10 ("s/n" permitido)
  complement      String?        // até 60
  neighborhood    String         // até 60
  uf              String
  cityIbgeCode    Int
  whatsapp        String         // só dígitos, mesma regra do perfil
  phone           String?        // fixo, só dígitos
  hours           String?        // até 120, texto livre
  instagram       String?
  website         String?
  bio             String?        // até 600
  logoKey         String?
  status          ClinicStatus   @default(DRAFT)
  rejectionReason String?        // até 300, visível para a responsável
  needsReview     Boolean        @default(false)
  suspended       Boolean        @default(false)
  suspendedAt     DateTime?      // início da carência por suspensão (D4b)
  published       Boolean        @default(false) // false = responsável tirou do ar
  submittedAt     DateTime?
  approvedAt      DateTime?
  seatLimit       Int            @default(5) // definido pelo admin
  createdAt       DateTime       @default(now())
  updatedAt       DateTime       @updatedAt
  owner           User           @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  members         ClinicMember[]

  @@index([uf, cityIbgeCode, status])
  @@index([status, needsReview])
  @@map("clinics")
}

model ClinicMember {
  id           String             @id @default(cuid())
  clinicId     String
  userId       String?            // vazio até o vínculo (D4)
  invitedEmail String?            // minúsculas; apagado ao vincular/expirar
  tokenHash    String?            @unique // SHA-256 do token do link
  status       ClinicMemberStatus @default(INVITED)
  billing      ClinicBilling      @default(CLINIC) // quem paga (D4b)
  pendingBilling ClinicBilling?   // troca para CLINIC aguardando aceite
  ownCancelScheduled Boolean      @default(false) // agendamos cancel_at_period_end
  invitedAt    DateTime           @default(now())
  expiresAt    DateTime
  acceptedAt   DateTime?
  endedAt      DateTime?
  accessUntil         DateTime?   // fim do acesso pago pela clínica, com a carência (D4b/D4c)
  continuationAskedAt DateTime?
  continuationChoice  ContinuationChoice?
  reminderSentAt      DateTime?
  endNoticeSentAt     DateTime?
  clinic       Clinic             @relation(fields: [clinicId], references: [id], onDelete: Cascade)
  user         User?              @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([clinicId, userId])
  @@unique([clinicId, invitedEmail])
  @@index([userId, status])
  @@index([invitedEmail])
  @@map("clinic_members")
}
// Na migração: índice parcial único em (userId) WHERE status = 'ACTIVE' AND
// billing = 'CLINIC' (uma vaga paga por profissional).

model PublicHandle {
  handle    String     @id
  kind      HandleKind
  profileId String?    @unique
  clinicId  String?    @unique
  createdAt DateTime   @default(now())

  @@map("public_handles")
}

enum ClinicStatus { DRAFT PENDING_REVIEW APPROVED REJECTED }
enum ClinicMemberStatus { INVITED ACTIVE ENDED }
enum ClinicBilling { CLINIC SELF }
enum ContinuationChoice { OWN_SUBSCRIPTION FREE_ACCOUNT }
enum HandleKind { PROFILE CLINIC }
```

- `User` ganha `clinic Clinic?` e `clinicMemberships ClinicMember[]`.
- `ConsentType` ganha `CLINIC_PAGE` (aceite de publicar os dados da clínica).
- `AuditAction` ganha `admin.clinic.approve`, `.reject`, `.suspend`,
  `.unsuspend`, `clinic.member.accept`, `clinic.member.billing_change`,
  `clinic.member.end`, `clinic.member.keep_own_subscription` e
  `clinic.member.continuation` (escolha e data).
- `PublicHandle` é preenchida na migração a partir de
  `public_profiles.slug` (perfis existentes), na mesma migração aditiva.
- `CHECK` (na migração): exatamente um de `profileId`/`clinicId` preenchido.

## API

| Método | Rota | Auth | Entrada | Resposta |
| --- | --- | --- | --- | --- |
| GET | `/api/painel/clinica` | assinante | — | clínica da responsável, equipe e convites |
| PUT | `/api/painel/clinica` | assinante | campos (Zod `.strict()`) | clínica; 400; 409 nome em uso |
| POST | `/api/admin/clinicas/[id]/vagas` | `role = ADMIN` | `{ seatLimit }` (1 a 100) | limite novo; 422 se menor que as ocupadas |
| POST | `/api/painel/clinica/enviar` | responsável | `{ consent: true }` | status `PENDING_REVIEW`; 400 sem consentimento; 403 suspensa |
| POST | `/api/painel/clinica/despublicar` | responsável | — | `published = false` |
| POST/DELETE | `/api/painel/clinica/logo` | responsável | multipart / — | como a foto do perfil |
| POST | `/api/painel/clinica/convites` | responsável | `{ email, billing }` | convite (resposta igual exista ou não a conta); 409 já convidada; 422 vagas esgotadas (só `CLINIC`); 429 |
| POST | `/api/painel/clinica/convites/[id]/reenviar` | responsável | — | novo token e e-mail; limite por hora |
| GET | `/convite-clinica/[token]` | público | — | página: entra/cadastra e aceita; 410 expirado |
| PATCH | `/api/painel/clinica/equipe/[memberId]` | responsável | `{ billing }` | `CLINIC`→`SELF`: carência de 14 dias e e-mail; `SELF`→`CLINIC`: pedido de aceite à profissional; 422 vagas esgotadas |
| DELETE | `/api/painel/clinica/equipe/[memberId]` | responsável | — | convite apagado; vínculo vira `ENDED` (carência se era `CLINIC`) |
| GET | `/api/painel/convites-clinica` | logada | — | convites recebidos (com `billing` e, se houver, data do fim da assinatura própria) e clínicas atuais |
| POST | `/api/painel/convites-clinica/[id]/aceitar` | convidada | `{ confirmOwnCancel?: true }` | vínculo ativo; 400 se `CLINIC` com assinatura própria e sem `confirmOwnCancel`; 410 expirado; 422 limite de 5 ou vaga paga já em uso; 502 Stripe |
| POST | `/api/painel/clinicas/[id]/manter-assinatura` | ex-membro | — | desfaz `cancel_at_period_end`; 409 se não há agendamento ou o período já venceu |
| POST | `/api/painel/clinicas/[id]/continuar` | membro com `accessUntil` | `{ choice: 'FREE_ACCOUNT' }` | escolha gravada; 409 sem pergunta aberta |
| POST | `/api/stripe/create-checkout` | logada | `{ origin: 'clinic' }` (novo) | sessão com `trial_end = accessUntil` calculado no servidor |
| GET | `/api/cron/clinic-access` | `CRON_SECRET` | — | lembretes e avisos finais enviados |
| POST | `/api/painel/convites-clinica/[id]/recusar` | convidada | — | convite apagado |
| POST | `/api/painel/clinicas/[id]/sair` | membro | — | vínculo `ENDED` (carência se era `CLINIC`) |
| GET | `/api/admin/clinicas` | `role = ADMIN` | `?status=` | fila com paginação |
| POST | `/api/admin/clinicas/[id]/moderar` | `role = ADMIN` | `{ action, reason? }` | aprova, recusa, suspende, libera ou marca revisada |
| GET | `/api/clinicas/logo/[handle]` | público | — | WebP, cache curto, só clínica visível |

Todas com `apiOk`/`apiError`, CSRF nas escritas, limite de tentativas
(`general`; convites com limite próprio de 20 por hora), `noStore` no painel e
logs só com ids.

## Interface

- **`/painel/clinica`** (assinante): estado vazio "Cadastrar minha clínica";
  formulário em seções (Dados da clínica, Endereço, Contato, Sobre); logo;
  faixa de status (rascunho, aguardando aprovação, aprovada, recusada com
  motivo, suspensa); área "Equipe" com convite por e-mail e a escolha "A
  clínica paga" / "Só vincular" (com uma linha explicando cada uma), lista
  de pendentes e ativas com o tipo de cada uma, trocar tipo, remover,
  reenviar e cancelar convites. Contador "X de Y vagas em uso" (só "A
  clínica paga"); aviso "Vagas esgotadas" desabilita apenas "A clínica
  paga".
- **`/convite-clinica/[token]`:** "Você foi convidada para a equipe da
  <Clínica>". Sem login: botões Criar conta e Entrar (com o e-mail do
  convite pré-preenchido). Com login no e-mail certo: Aceitar/Recusar. Com
  login em outro e-mail: explica que o convite é para outro e-mail.
  Mostra quem paga. Com "A clínica paga" e assinatura própria ativa: caixa
  de aviso "Sua assinatura será cancelada em <data>, no fim do período já
  pago. Não haverá novas cobranças nem reembolso. Depois disso, seu acesso
  continua pela clínica." e uma caixa de confirmação obrigatória antes de
  Aceitar.
- **Painel da profissional:** aviso de convite pendente em
  `/painel/perfil-publico` com Aceitar/Recusar, e a lista "Clínicas onde
  atendo" com quem paga e Sair. Quando a clínica deixa de pagar (D4c):
  faixa fixa em todo o painel "A <Clínica> deixou de pagar seu acesso. Ele
  continua até <data>. Quer continuar?" com "Assinar por conta própria"
  (ou "Manter minha assinatura"), "Continuar com a conta gratuita" e o link
  "Excluir minha conta". O texto explica o que a conta gratuita guarda e
  que o perfil sai do ar até ela voltar a ter acesso.
- **`/@clinica`:** faixa da marca com logo, nome e endereço; botões "Falar no
  WhatsApp" (principal) e "Como chegar"; horário, telefone, Instagram, site;
  "Sobre"; grade "Equipe" com cartões das profissionais; chamada "É
  fonoaudióloga?" igual ao perfil. No celular, barra fixa com WhatsApp.
- **`/@usuario`:** linha "Atende em <Clínica>" com link, abaixo da cidade.
- **Página da cidade:** seção "Clínicas" acima das profissionais.
- **Admin:** aba "Clínicas" em `/painel/administracao` com a fila, os dados
  (incluindo CNPJ para conferência) e as ações.

## Segurança e LGPD

- Dono verificado no servidor em toda escrita (`ownerId = usuário logado`);
  convidada verificada no aceite (`userId = usuário logado`).
- Convite não revela se o e-mail já tem conta: a resposta e o e-mail enviado
  são iguais nos dois casos; limite de 20 convites por hora por clínica.
- Token do link: 32 bytes aleatórios, guardado só como hash; expira em 14
  dias; um uso.
- Vínculo só com o e-mail primário confirmado igual ao do convite (D4).
- Cobrança da profissional só muda no aceite dela, verificado no servidor
  (`confirmOwnCancel` e `userId = usuário logado`); a responsável nunca
  chama o Stripe da profissional. A carência conta como acesso ativo em
  `hasActiveSubscription` até `accessUntil`.
- E-mail da profissional informado pela clínica: usado só para o convite e
  apagado quando o convite vira vínculo ou expira.
- CNPJ guardado para aprovação; mostrado na página só com `showCnpj`.
- Aceite de publicação da clínica em `ConsentRecord` (`CLINIC_PAGE`); aceite
  do vínculo em `ClinicMember.acceptedAt` e na auditoria.
- Exclusão de conta: `Clinic` e `ClinicMember` com `onDelete: Cascade`, mais
  apagar a logo no S3 e avisar as profissionais da clínica apagada.
  `user-erasure.docker.test.ts` ganha as duas tabelas.
- Exportação: clínica da responsável e vínculos da profissional.
- Políticas: privacidade (dados da clínica, base legal, aceite da equipe),
  termos (responsabilidade pela clínica, CNPJ verdadeiro, aprovação,
  suspensão) e LGPD (exclusão), atrás de `NEXT_PUBLIC_CLINICS_ENABLED`.

## Migração e rollout

1. Migração `add_clinics`: tabelas, enums, valores novos de enum e cópia dos
   `slug` de perfis para `public_handles`. Só adições.
2. Perfil passa a gravar `PublicHandle` (código compatível com e sem
   clínicas).
3. Deploy no UAT com `NEXT_PUBLIC_CLINICS_ENABLED=true`.
4. **Protótipo:** dar assinatura de teste à responsável
   (`scripts/uat-test-subscription.mjs`), cadastrar uma clínica real,
   aprovar como admin, convidar as profissionais por e-mail (com e sem conta),
   conferir acesso à biblioteca pela vaga e a página no celular.
5. Ajustes com o retorno da clínica e da Eliane.
6. Spec de cobrança por vaga antes de qualquer uso em produção.
7. Produção só com aprovação do dono e com a cobrança definida.

Reverter: desligar a flag (páginas e rotas respondem 404). As tabelas ficam.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | CNPJ (dígitos verificadores), CEP, schema Zod, URL do Google Maps, `rel` dos links e JSON-LD |
| Integração (rotas) | todas as rotas: sucesso, 401, 403 (não dono, não admin), 400, 409, 410, 422 |
| Banco real (`test:db`) | `PublicHandle` único entre perfil e clínica (inclusive em paralelo), máquina de status, visibilidade, equipe visível, vagas (contagem em paralelo, esgotadas, liberar), vínculo só com e-mail confirmado, uma vaga por profissional, `SELF` sem vaga, acesso pela vaga, carência de 14 dias (remoção, troca, suspensão, responsável vencida) e fim dela, expiração, exclusão em cascata, sitemap |
| Integração (Stripe mockado) | aceite com assinatura própria agenda `cancel_at_period_end` só com `confirmOwnCancel`; falha do Stripe não cria vínculo; falha do banco desfaz o agendamento; "Manter minha assinatura"; assinatura de teste sem `paymentId` não chama o Stripe; pergunta "quer continuar?" em cada evento (sem repetir no reenvio do webhook), checkout com `trial_end`, troca para `SELF` ao assinar, desfazer o cancelamento da responsável |
| Job (`clinic-access`) | lembrete de 3 dias e aviso final uma vez só; ignora quem já escolheu; recusa sem `CRON_SECRET` |
| E2E | protótipo: cadastrar, enviar, aprovar, convidar por e-mail (conta nova e existente), aceitar, baixar atividade pela vaga, ver `/@clinica` |

## Alternativas consideradas

- **Endereço `/clinica/<nome>`:** mais simples, mas foge do padrão `/@`.
- **Clínica sem aprovação:** risco de marca falsa.
- **Mapa incorporado:** custo, cookies e consentimento para pouco ganho.
- **Cobrança já na v1:** adia o teste com clínicas reais; entra depois do
  protótipo, numa spec própria.
- **Convite só por `@usuario`:** não cobre profissionais sem conta.

## Questões abertas

- Ver `requirements.md`: responsável técnico (CFFa), exibição do CNPJ,
  número de vagas e preço, sem reembolso no aceite (conferir com o jurídico
  à luz do CDC), dados da clínica de teste.
