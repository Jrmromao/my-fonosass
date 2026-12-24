# Requisitos — Clínicas no perfil público

- Status: review
- Dono: João
- Revisão clínica: Eliane (regras do CFFa para publicidade de clínicas e
  responsável técnico)
- Atualizado: 2026-12-24
- Spec: `docs/specs/clinicas/`
- Depende de: [`perfil-publico`](../perfil-publico/requirements.md)
- PR/issue: —

## Contexto

O perfil público (`/@usuario`) mostra uma fonoaudióloga autônoma. Muitas
profissionais atendem em clínicas com outras fonoaudiólogas (por exemplo, a
Talk Fonoaudiologia, em Concórdia/SC, com 3 profissionais). Para os pais, a
clínica com endereço passa confiança; para o Almanaque, uma clínica reúne
várias assinantes e é o caminho para um plano de clínica no futuro.

Esta feature cria a página pública da clínica (`/@clinica`), com endereço,
link para o Google Maps e a equipe, e liga cada profissional à clínica onde
atende, com o aceite dela.

**Protótipo:** a primeira clínica é a Talk Fonoaudiologia, no UAT, com suas
3 profissionais. A v1 é desenhada para esse teste; cobrança de clínica fica
para depois.

## Usuário-alvo

- **Responsável pela clínica** (assinante com `Subscription.status = ACTIVE`):
  cria e edita a clínica, envia para aprovação, convida e remove
  profissionais.
- **Profissional da equipe** (assinante com perfil público): aceita ou
  recusa convites e pode sair da clínica a qualquer momento.
- **Visitante** (pais e responsáveis, sem login): vê a clínica, a equipe e
  como chegar.
- **Admin** (`role = ADMIN`): aprova, recusa ou suspende clínicas.

## Requisitos

### R1 — Criar e editar a clínica

**História:** Como responsável, quero cadastrar minha clínica para que os pais
a encontrem.

**Critérios (EARS):**

- QUANDO uma assinante ativa abrir `/painel/clinica`, o sistema DEVE mostrar
  o formulário com: nome da clínica, nome de usuário (`@clinica`), CNPJ,
  endereço (CEP, rua, número, complemento, bairro, cidade, UF), WhatsApp,
  telefone fixo (opcional), horário de atendimento (texto curto), Instagram e
  site (opcionais), apresentação e logo (opcional).
- QUANDO salvar, o sistema DEVE validar no servidor: CNPJ com dígitos
  verificadores válidos, cidade existente na UF (IBGE), CEP com 8 dígitos,
  WhatsApp brasileiro, Instagram e site com as regras do perfil público,
  apresentação com até 600 caracteres e horário com até 120.
- O nome de usuário da clínica DEVE seguir as regras do perfil e ser único
  entre clínicas **e** profissionais (mesmo espaço de nomes `/@`).
- Uma assinante DEVE poder ser responsável por no máximo 1 clínica na v1.
- O sistema NÃO DEVE aceitar campos fora da lista (Zod `.strict()`).

### R2 — Aprovação antes de publicar

**História:** Como dono do Almanaque, quero conferir cada clínica antes de ela
ir ao ar, para ninguém publicar a clínica de outra pessoa.

**Critérios (EARS):**

- A clínica DEVE nascer em rascunho e só pode ser enviada para aprovação com
  o aceite explícito de publicação dos dados (consentimento registrado).
- QUANDO enviada, o status DEVE ser "aguardando aprovação" e o admin DEVE
  vê-la na fila de aprovação.
- QUANDO o admin aprovar, a clínica DEVE ficar pública; QUANDO recusar, DEVE
  voltar a rascunho com o motivo visível para a responsável.
- QUANDO a responsável mudar nome, CNPJ ou endereço de uma clínica aprovada,
  o sistema DEVE mantê-la no ar e marcar a alteração para revisão do admin.
- O admin DEVE poder suspender uma clínica; suspensa, ela sai do ar e não
  pode ser reenviada até o admin liberar.

### R3 — Convidar profissionais

**História:** Como responsável, quero adicionar as fonoaudiólogas da minha
equipe pelo `@usuario` delas.

**Critérios (EARS):**

- QUANDO a responsável convidar um `@usuario` existente, o sistema DEVE criar
  um convite pendente e avisar a profissional no painel e por e-mail.
- O sistema NÃO DEVE revelar se um `@usuario` existe para quem não é
  assinante (a busca de convite só funciona logada, com limite de tentativas).
- A responsável PODE se incluir como profissional da própria clínica.
- Uma clínica DEVE ter no máximo 30 profissionais na v1.
- Convites pendentes DEVEM expirar em 14 dias.

### R4 — Aceitar, recusar e sair

**História:** Como profissional, quero decidir se meu perfil aparece ligado a
uma clínica.

**Critérios (EARS):**

- QUANDO a profissional aceitar, o vínculo DEVE ficar ativo e o aceite DEVE
  ser registrado (data e ação na auditoria).
- QUANDO recusar, o convite DEVE ser descartado, sem avisar o motivo.
- QUANDO sair, ou a responsável remover, o vínculo DEVE ser encerrado na hora
  e sair das duas páginas públicas.
- Uma profissional DEVE poder estar em no máximo 5 clínicas.

### R5 — Página pública da clínica

**História:** Como pai ou mãe, quero ver onde fica a clínica, quem atende lá e
como falar com ela.

**Critérios (EARS):**

- QUANDO alguém abrir `/@clinica` de uma clínica visível, o sistema DEVE
  mostrar: logo, nome, endereço completo, horário, botão "Falar no WhatsApp",
  telefone (se houver), Instagram e site, apresentação e a equipe.
- A equipe DEVE listar só profissionais com vínculo ativo **e** perfil
  público visível, com foto, nome, `@usuario`, áreas e link para o perfil.
- QUANDO a clínica não estiver visível, o sistema DEVE responder "não
  encontrado".
- Visível = aprovada, não suspensa e a responsável com assinatura ativa.

### R6 — Como chegar (Google Maps)

**História:** Como pai ou mãe, quero abrir o caminho até a clínica no celular.

**Critérios (EARS):**

- A página DEVE ter o botão "Como chegar", que abre
  `https://www.google.com/maps/search/?api=1&query=<endereço>` em nova aba.
- O sistema NÃO DEVE incorporar mapa do Google na v1 (exigiria chave paga e
  cookies de terceiros, com consentimento).

### R7 — Clínica no perfil da profissional

- O perfil (`/@usuario`) de uma profissional com vínculo ativo DEVE mostrar
  "Atende em <Clínica>" com link para a clínica visível.

### R8 — Clínicas na busca

- A página da cidade (`/fonoaudiologia/<uf>/<cidade>`) DEVE mostrar, antes
  das profissionais, as clínicas visíveis da cidade (até 6, com "ver todas").
- A lista "Cidades com profissionais" DEVE contar também as clínicas.

### R9 — SEO controlado

- A página da clínica DEVE ter título, descrição e JSON-LD `MedicalClinic`
  (nome, endereço, telefone, horário), via `safeJsonLd`.
- Links externos (Instagram, site, WhatsApp, Google Maps) DEVEM usar
  `rel="nofollow ugc noopener noreferrer"` e NÃO DEVEM entrar no JSON-LD.
- O sitemap DEVE incluir só clínicas visíveis.

### R10 — LGPD

- O CNPJ DEVE ficar visível na página (dado de pessoa jurídica) apenas se a
  responsável marcar a opção; ele sempre fica guardado para a aprovação.
- QUANDO a responsável excluir a conta, a clínica DEVE ser apagada e os
  vínculos encerrados; as profissionais DEVEM ser avisadas por e-mail.
- QUANDO uma profissional excluir a conta, os vínculos dela DEVEM ser
  apagados.
- A exportação de dados DEVE incluir a clínica (da responsável) e os vínculos
  (de cada profissional).
- O sistema NÃO DEVE registrar em log nome, endereço, CNPJ ou telefone.

### R11 — Moderação e auditoria

- Toda aprovação, recusa, suspensão e liberação DEVE gerar evento de
  auditoria com o id do admin.
- O admin DEVE ver a fila de clínicas aguardando aprovação e as alterações
  pendentes de revisão em `/painel/administracao`.

### R12 — Recurso atrás de flag

- Com `NEXT_PUBLIC_CLINICS_ENABLED` diferente de `true`, painel, rotas,
  páginas e trechos novos das políticas DEVEM ficar ocultos (404).

## Requisitos não funcionais

- Desempenho: páginas públicas renderizadas no servidor com cache de até 5
  minutos e revalidação ao publicar, editar, aprovar ou mudar a equipe.
- Acessibilidade: botões e links acessíveis por teclado; endereço como
  texto, não só no link do mapa.
- Segurança: toda escrita exige login, CSRF e verificação de dono no
  servidor; convites com limite de tentativas.
- Idioma: pt-BR, sem emojis, sem menção a IA.

## Fora de âmbito (v1)

- **Cobrança de clínica** (plano com várias vagas no Stripe). Na fase de
  fundadoras a clínica é gratuita e cada profissional mantém a própria
  assinatura.
- Mapa incorporado do Google, avaliações e fotos do espaço.
- Agendamento online pela clínica.
- Mais de uma responsável por clínica (papel de administradora).
- Verificação automática do CNPJ na Receita Federal (o admin confere à mão).
- Várias unidades (endereços) por clínica.
- Profissionais que não são fonoaudiólogas (psicologia, TO).

## Riscos e dependências

- **Clínica falsa ou de outra pessoa:** aprovação manual (R2) com CNPJ.
- **Profissional ligada sem querer:** só com aceite (R4).
- **Equipe vazia na página:** só aparecem profissionais com perfil visível;
  para o protótipo, as 3 profissionais da Talk precisam de assinatura ativa
  no UAT (pode ser assinatura de teste).
- **CFFa:** clínicas de fonoaudiologia têm responsável técnico; a regra de
  publicidade pode exigir mostrar nome e CRFa do responsável técnico (questão
  aberta).
- **Espaço de nomes compartilhado:** clínica e profissional não podem ter o
  mesmo `@`; resolvido com tabela de nomes única (design D2).

## Questões abertas

- Eliane: a página da clínica precisa mostrar o responsável técnico (nome e
  CRFa)? Há termos que a clínica não pode usar?
- O CNPJ deve aparecer por padrão na página ou só se a responsável quiser?
  (proposta: só se quiser)
- Profissionais sem assinatura podem aparecer na equipe se a clínica pagar,
  no futuro plano de clínica? (fora da v1, mas afeta a regra de R5)
- Dados da Talk Fonoaudiologia para o protótipo: CNPJ, endereço completo,
  horário e os `@usuario` das 3 profissionais.

## Verificação

| Requisito | Evidência (teste/comando) |
| --- | --- |
| R1 | `__tests__/unit/clinics/schema.test.ts` (CNPJ, CEP, limites, `.strict()`) + `__tests__/integration/api/clinic.test.ts` (sucesso, 401, 403, 400, 409 nome em uso) + `clinics.docker.test.ts` (nome único entre clínica e perfil) |
| R2 | `clinics.docker.test.ts` (rascunho → aguardando → aprovada/recusada; edição sensível marca revisão; suspensa não reenvia) + `__tests__/integration/api/admin-clinics.test.ts` |
| R3 | `__tests__/integration/api/clinic-invites.test.ts` (convite, limite, expiração, sem revelar usuários) + e-mail mockado |
| R4 | `clinics.docker.test.ts` (aceitar, recusar, sair, remover, limite de 5) |
| R5 | `clinics.docker.test.ts` (regra de visibilidade; equipe só com perfil visível) + teste manual no UAT |
| R6 | `__tests__/unit/clinics/maps.test.ts` (URL e codificação do endereço) |
| R7 | `clinics.docker.test.ts` (clínica no perfil só com vínculo ativo e clínica visível) |
| R8 | `clinics.docker.test.ts` (clínicas da cidade, contagem) + teste manual |
| R9 | `__tests__/unit/clinics/seo.test.tsx` (`rel` dos links, JSON-LD sem links externos) + sitemap no `clinics.docker.test.ts` |
| R10 | `user-erasure.docker.test.ts` (responsável e profissional) + teste da exportação |
| R11 | `admin-clinics.test.ts` (auditoria) |
| R12 | `__tests__/unit/clinics/flag.test.tsx` + `middleware-auth.test.ts` |
