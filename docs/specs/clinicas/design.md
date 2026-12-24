# Desenho — Clínicas no perfil público

- Status: review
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

### D4 — Vínculo só com aceite da profissional

- **Decisão:** `ClinicMember.status`: `INVITED` → `ACTIVE`, ou removido
  (linha apagada). Convite pelo `@usuario` da profissional, expira em 14
  dias. O aceite fica registrado em `acceptedAt` e na auditoria.
- **Motivo:** LGPD (associar o nome dela a uma empresa é tratamento de dado
  pessoal que ela controla) e evitar equipes falsas.
- **Consequências:** convite gera e-mail pelo Resend (já usado no projeto).

### D5 — Visibilidade calculada na consulta

- **Decisão:** clínica visível = `APPROVED`, não `suspended`, `published`,
  responsável com assinatura ativa no período (mesma regra do perfil). Membro
  visível na clínica = vínculo `ACTIVE` e perfil visível
  (`visibleProfileWhere`).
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
  published       Boolean        @default(false) // false = responsável tirou do ar
  submittedAt     DateTime?
  approvedAt      DateTime?
  createdAt       DateTime       @default(now())
  updatedAt       DateTime       @updatedAt
  owner           User           @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  members         ClinicMember[]

  @@index([uf, cityIbgeCode, status])
  @@index([status, needsReview])
  @@map("clinics")
}

model ClinicMember {
  id          String             @id @default(cuid())
  clinicId    String
  userId      String
  status      ClinicMemberStatus @default(INVITED)
  invitedAt   DateTime           @default(now())
  expiresAt   DateTime
  acceptedAt  DateTime?
  clinic      Clinic             @relation(fields: [clinicId], references: [id], onDelete: Cascade)
  user        User               @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([clinicId, userId])
  @@index([userId, status])
  @@map("clinic_members")
}

model PublicHandle {
  handle    String     @id
  kind      HandleKind
  profileId String?    @unique
  clinicId  String?    @unique
  createdAt DateTime   @default(now())

  @@map("public_handles")
}

enum ClinicStatus { DRAFT PENDING_REVIEW APPROVED REJECTED }
enum ClinicMemberStatus { INVITED ACTIVE }
enum HandleKind { PROFILE CLINIC }
```

- `User` ganha `clinic Clinic?` e `clinicMemberships ClinicMember[]`.
- `ConsentType` ganha `CLINIC_PAGE` (aceite de publicar os dados da clínica).
- `AuditAction` ganha `admin.clinic.approve`, `.reject`, `.suspend`,
  `.unsuspend` e `clinic.member.accept`.
- `PublicHandle` é preenchida na migração a partir de
  `public_profiles.slug` (perfis existentes), na mesma migração aditiva.
- `CHECK` (na migração): exatamente um de `profileId`/`clinicId` preenchido.

## API

| Método | Rota | Auth | Entrada | Resposta |
| --- | --- | --- | --- | --- |
| GET | `/api/painel/clinica` | assinante | — | clínica da responsável, equipe e convites |
| PUT | `/api/painel/clinica` | assinante | campos (Zod `.strict()`) | clínica; 400; 409 nome em uso |
| POST | `/api/painel/clinica/enviar` | responsável | `{ consent: true }` | status `PENDING_REVIEW`; 400 sem consentimento; 403 suspensa |
| POST | `/api/painel/clinica/despublicar` | responsável | — | `published = false` |
| POST/DELETE | `/api/painel/clinica/logo` | responsável | multipart / — | como a foto do perfil |
| POST | `/api/painel/clinica/convites` | responsável | `{ usuario }` | convite; 404 genérico; 409 já convidada; 422 limite |
| DELETE | `/api/painel/clinica/equipe/[userId]` | responsável | — | remove vínculo ou convite |
| GET | `/api/painel/convites-clinica` | assinante | — | convites recebidos e clínicas atuais |
| POST | `/api/painel/convites-clinica/[id]/aceitar` | convidada | — | vínculo ativo; 410 expirado; 422 limite de 5 |
| POST | `/api/painel/convites-clinica/[id]/recusar` | convidada | — | convite apagado |
| POST | `/api/painel/clinicas/[id]/sair` | membro | — | vínculo apagado |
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
  motivo, suspensa); área "Equipe" com convite por `@usuario`, lista de
  pendentes e ativas, remover.
- **Painel da profissional:** aviso de convite pendente em
  `/painel/perfil-publico` com Aceitar/Recusar, e a lista "Clínicas onde
  atendo" com Sair.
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
- Convite não revela se um `@usuario` existe: resposta genérica "Convite
  enviado, se o usuário existir" quando não encontrado, com limite de 20 por
  hora.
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
4. **Protótipo:** cadastrar a Talk Fonoaudiologia, convidar as 3
   profissionais, aprovar como admin, conferir no celular.
5. Ajustes com o retorno da equipe da Talk e da Eliane.
6. Produção só com aprovação do dono.

Reverter: desligar a flag (páginas e rotas respondem 404). As tabelas ficam.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | CNPJ (dígitos verificadores), CEP, schema Zod, URL do Google Maps, `rel` dos links e JSON-LD |
| Integração (rotas) | todas as rotas: sucesso, 401, 403 (não dono, não admin), 400, 409, 410, 422 |
| Banco real (`test:db`) | `PublicHandle` único entre perfil e clínica (inclusive em paralelo), máquina de status, visibilidade, equipe visível, limites, expiração, exclusão em cascata, sitemap |
| E2E | protótipo Talk: cadastrar, enviar, aprovar, convidar, aceitar, ver `/@talkfono` |

## Alternativas consideradas

- **Endereço `/clinica/<nome>`:** mais simples, mas foge do padrão `/@`.
- **Clínica sem aprovação:** risco de marca falsa.
- **Mapa incorporado:** custo, cookies e consentimento para pouco ganho.
- **Cobrança já na v1:** adia o teste com clínicas reais; entra depois do
  protótipo.

## Questões abertas

- Ver `requirements.md`: responsável técnico (CFFa), exibição do CNPJ,
  equipe sem assinatura no futuro plano, dados da Talk.
