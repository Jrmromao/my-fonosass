# Requisitos — Clínicas no perfil público

- Status: in progress (aprovada pelo dono em 2026-12-24)
- Dono: João
- Revisão clínica: Eliane (regras do CFFa para publicidade de clínicas e
  responsável técnico)
- Atualizado: 2026-12-24
- Spec: `docs/specs/clinicas/`
- Depende de: [`perfil-publico`](../perfil-publico/requirements.md)
- PR/issue: —

## Contexto

O perfil público (`/@usuario`) mostra uma fonoaudióloga autônoma. Muitas
profissionais atendem em clínicas com outras fonoaudiólogas. Para os pais, a
clínica com endereço passa confiança; para o Almanaque, uma clínica traz
várias profissionais de uma vez.

Esta feature cria a conta de clínica: a clínica se cadastra, ganha uma página
pública (`/@clinica`) com endereço, link para o Google Maps e a equipe, e
cria acessos (**vagas**) para as profissionais que atendem nela. Cada vaga dá
à profissional uma conta completa (biblioteca e perfil público), por conta da
clínica.

**Protótipo:** uma clínica real no UAT (por exemplo, a do próprio dono), com
assinaturas de teste, sem cobrança. A cobrança por vaga é uma spec separada,
depois do protótipo.

## Usuário-alvo

- **Responsável pela clínica** (assinante com `Subscription.status = ACTIVE`):
  cria e edita a clínica, envia para aprovação, convida e remove
  profissionais, dentro do limite de vagas.
- **Profissional da equipe**: recebe o convite por e-mail. Se ainda não tem
  conta, cria uma pelo convite; se já tem, aceita no painel. Usa a vaga da
  clínica enquanto estiver na equipe e pode sair a qualquer momento.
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

### R3 — Convidar profissionais por e-mail

**História:** Como responsável, quero dar acesso às fonoaudiólogas da minha
equipe, tenham elas conta no Almanaque ou não.

**Critérios (EARS):**

- QUANDO a responsável convidar um e-mail, o sistema DEVE criar um convite
  pendente que ocupa uma vaga e enviar um e-mail com o link do convite.
- QUANDO o e-mail ainda não tiver conta, o link DEVE levar ao cadastro; o
  vínculo DEVE ser criado só depois que a pessoa confirmar **esse mesmo
  e-mail** no cadastro.
- QUANDO o e-mail já tiver conta, o convite DEVE aparecer no painel dela para
  aceitar ou recusar.
- O sistema NÃO DEVE revelar à responsável se o e-mail já tem conta.
- A responsável PODE ocupar uma vaga ela mesma, para aparecer na equipe.
- Convites pendentes DEVEM expirar em 14 dias e liberar a vaga.
- O sistema DEVE limitar convites a 20 por hora por clínica.

### R4 — Aceitar, recusar e sair

**História:** Como profissional, quero decidir se meu perfil aparece ligado a
uma clínica.

**Critérios (EARS):**

- QUANDO a profissional aceitar, o vínculo DEVE ficar ativo e o aceite DEVE
  ser registrado (data e ação na auditoria).
- QUANDO recusar, o convite DEVE ser descartado, sem avisar o motivo.
- QUANDO sair, ou a responsável remover, o vínculo DEVE ser encerrado na hora
  e sair das duas páginas públicas.
- Uma profissional DEVE poder estar em no máximo 5 clínicas, mas usar a vaga
  (acesso pago pela clínica) de no máximo 1.
- QUANDO sair da clínica, a profissional DEVE manter a conta e o perfil, com a
  carência de R4c quando a clínica pagava o acesso dela.

### R4a — Vagas da clínica

**História:** Como responsável, quero saber quantas vagas tenho e quem está
em cada uma.

**Critérios (EARS):**

- Cada clínica DEVE ter um limite de vagas definido pelo admin (padrão do
  protótipo: 5). Vagas ocupadas = profissionais ativas e convites pendentes
  com "A clínica paga"; "Só vincular" não ocupa vaga.
- QUANDO as vagas acabarem, o sistema DEVE recusar novos convites (422) e
  mostrar "Vagas esgotadas".
- QUANDO a responsável remover uma profissional ou cancelar um convite, a
  vaga DEVE ser liberada na hora.
- O painel DEVE mostrar "X de Y vagas em uso".

### R4c — Quem paga: "a clínica paga" ou "só vincular"

**História:** Como responsável, quero decidir, para cada profissional, se a
clínica paga o acesso dela ou se ela só aparece na equipe; como profissional
que já assina, quero saber o que muda na minha cobrança antes de aceitar.

**Critérios (EARS):**

- Ao convidar, a responsável DEVE escolher entre **"A clínica paga"** (ocupa
  uma vaga, R4a/R4b) e **"Só vincular"** (não ocupa vaga; a profissional
  aparece na equipe e paga a própria assinatura).
- QUANDO a profissional convidada com "A clínica paga" já tiver assinatura
  própria, a tela de aceite DEVE dizer, antes do aceite, que a assinatura
  dela será cancelada no fim do período já pago, com a data, e que não haverá
  novas cobranças.
- QUANDO ela aceitar, o sistema DEVE agendar no Stripe o cancelamento da
  assinatura própria no fim do período (`cancel_at_period_end`), sem
  reembolso e sem corte de acesso: ela usa o próprio plano até a data e
  depois a vaga.
- O sistema NÃO DEVE mudar a cobrança da profissional sem o aceite explícito
  dela (o aceite fica registrado na auditoria).
- QUANDO a profissional convidada com "A clínica paga" já tiver assinatura
  própria, ela DEVE poder escolher "Entrar e manter a minha assinatura": entra
  na equipe como "Só vincular", sem ocupar vaga e sem mudança no Stripe.
- QUANDO a profissional aceitar, a responsável DEVE ser avisada por e-mail e
  ver na equipe como ficou a cobrança (a clínica paga; assinatura própria até
  a data e depois a vaga; ou "Só vincular"). Essa informação só aparece depois
  do aceite, para não revelar antes se o e-mail já tinha conta (R3).
- QUANDO a responsável trocar uma profissional ativa de um tipo para o outro,
  o sistema DEVE avisar a profissional por e-mail; de "Só vincular" para "A
  clínica paga" vale a mesma regra de aceite acima.
- QUANDO a clínica deixar de pagar por uma profissional (remoção, troca para
  "Só vincular", clínica suspensa ou assinatura da responsável inativa), ela
  DEVE manter o acesso por **14 dias de carência** e receber a pergunta de
  R4d.
- QUANDO a profissional que teve o cancelamento agendado sair da clínica antes
  do fim do próprio período, o sistema DEVE oferecer manter a assinatura dela
  (desfazer o cancelamento agendado no Stripe).
- A conta, o perfil e o `@usuario` DEVEM continuar sendo da profissional em
  todos os casos; a clínica NÃO DEVE editar o perfil dela.

### R4b — Acesso dado pela vaga

- Uma profissional ativa numa clínica visível DEVE ter o mesmo acesso de uma
  assinante: biblioteca completa e perfil público.
- Esse acesso DEVE depender da clínica: QUANDO a assinatura da responsável
  deixar de estar ativa, ou a clínica for suspensa, o acesso pela vaga DEVE
  acabar depois da carência de 14 dias (R4c); quem tem assinatura própria
  continua com ela.
- O acesso pela vaga NÃO DEVE criar assinatura no Stripe para a
  profissional.

### R4d — A clínica deixou de pagar: perguntar se a profissional quer continuar

**História:** Como profissional que tinha o acesso pago pela clínica, quero
ser avisada com antecedência e decidir o que acontece com a minha conta,
sem perder nada por falta de resposta.

**Critérios (EARS):**

- QUANDO a clínica deixar de pagar por uma profissional (a responsável
  agendar o cancelamento ou a assinatura dela terminar, a clínica for
  suspensa, a profissional for removida ou trocada para "Só vincular"), o
  sistema DEVE perguntar a ela, por e-mail e por uma faixa fixa no painel,
  se quer continuar, mostrando a data em que o acesso pela clínica termina.
- QUANDO a responsável agendar o cancelamento, a pergunta DEVE sair no
  mesmo dia, e o acesso pela clínica DEVE durar até o fim do período já pago
  pela responsável mais os 14 dias de carência (R4c).
- A pergunta DEVE oferecer:
  - **"Assinar por conta própria":** checkout normal; a primeira cobrança
    só acontece quando o acesso pela clínica terminar (sem pagar em dobro).
    Ao assinar, o vínculo passa para "Só vincular" e ela continua na equipe.
  - **"Manter minha assinatura"** no lugar da anterior, quando ela tiver o
    cancelamento agendado por R4c e o período próprio ainda não tiver
    vencido.
  - **"Continuar com a conta gratuita":** a conta, as atividades salvas, o
    perfil e o `@usuario` ficam guardados; depois da data ela passa ao uso
    gratuito e o perfil público sai do ar até voltar a ter acesso.
  - **"Excluir minha conta":** leva ao fluxo de exclusão que já existe, com
    login e confirmação.
- QUANDO a profissional não responder, o sistema DEVE aplicar "Continuar com
  a conta gratuita". O sistema NÃO DEVE excluir a conta nem cobrar nada sem
  ação explícita dela.
- O sistema DEVE mandar um lembrete 3 dias antes da data para quem ainda
  não respondeu, e um aviso quando o acesso terminar.
- QUANDO a responsável desfizer o cancelamento antes da data, o sistema DEVE
  avisar as profissionais que nada muda e retirar a pergunta, exceto para
  quem já assinou por conta própria (ela continua com a própria assinatura e
  o vínculo "Só vincular").
- A resposta DEVE ficar registrada (escolha e data) na auditoria.

### R5 — Página pública da clínica

**História:** Como pai ou mãe, quero ver onde fica a clínica, quem atende lá e
como falar com ela.

**Critérios (EARS):**

- QUANDO alguém abrir `/@clinica` de uma clínica visível, o sistema DEVE
  mostrar: logo, nome, endereço completo, horário, botão "Falar no WhatsApp",
  telefone (se houver), Instagram e site, apresentação e a equipe.
- A equipe DEVE listar só profissionais com vínculo ativo **e** perfil
  público publicado, com foto, nome, `@usuario`, áreas e link para o perfil.
  O perfil conta como visível com assinatura própria **ou** com a vaga da
  clínica (R4b).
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

### R13 — Cadastro fechado no lançamento (2026-12-25)

- QUANDO `NEXT_PUBLIC_CLINICS_OPEN` não for `true`, o sistema DEVE permitir
  cadastrar e manter clínica somente a admin, e NÃO DEVE mostrar "Minha
  clínica" no menu das demais pessoas.
- A clínica cuja responsável é admin DEVE aparecer e cobrir suas vagas sem
  assinatura, e NÃO DEVE gerar carência nem e-mails quando ela cancelar uma
  assinatura própria.
- Convites, aceite e saída da equipe continuam para qualquer profissional.
- Evidência: `clinics.test.ts`, `clinics.docker.test.ts`.

## Requisitos não funcionais

- Desempenho: páginas públicas renderizadas no servidor com cache de até 5
  minutos e revalidação ao publicar, editar, aprovar ou mudar a equipe.
- Acessibilidade: botões e links acessíveis por teclado; endereço como
  texto, não só no link do mapa.
- Segurança: toda escrita exige login, CSRF e verificação de dono no
  servidor; convites com limite de tentativas.
- Idioma: pt-BR, sem emojis, sem menção a IA.

## Fora de âmbito (v1)

- **Cobrança por vaga** (plano de clínica no Stripe). No protótipo as vagas
  são gratuitas e o limite é definido pelo admin; preço e cobrança ficam para
  uma spec própria.
- Reembolso proporcional ao trocar a assinatura própria pela vaga.
- Mapa incorporado do Google, avaliações e fotos do espaço.
- Agendamento online pela clínica.
- Mais de uma responsável por clínica (papel de administradora).
- Verificação automática do CNPJ na Receita Federal (o admin confere à mão).
- Várias unidades (endereços) por clínica.
- Profissionais que não são fonoaudiólogas (psicologia, TO).

## Riscos e dependências

- **Clínica falsa ou de outra pessoa:** aprovação manual (R2) com CNPJ.
- **Profissional ligada sem querer:** só com aceite (R4).
- **Acesso gratuito sem cobrança:** cada vaga dá biblioteca completa sem
  pagamento enquanto não existir o plano de clínica. Mitigação: vagas só em
  clínicas aprovadas, limite definido pelo admin e a flag ligada só no UAT
  até a cobrança existir.
- **Convite para o e-mail errado:** o vínculo só nasce com o e-mail
  confirmado no cadastro; a vaga volta em 14 dias.
- **E-mail de terceiros:** a clínica informa o e-mail da profissional; o uso
  é limitado ao convite (base legal e texto na política de privacidade).
- **Mudança na cobrança de quem já assina:** só com aceite explícito,
  cancelamento no fim do período (nunca imediato) e carência de 14 dias ao
  perder a vaga.
- **Clínica cancela e a profissional some:** quem não responde fica com a
  conta gratuita (R4d); nada é apagado nem cobrado sem ação dela.
- **Protótipo:** a responsável da clínica de teste precisa de assinatura
  ativa no UAT; criamos assinatura de teste (sem Stripe) por script.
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
- Quantas vagas por clínica e a que preço? (protótipo: limite definido pelo
  admin, padrão 5, sem cobrança)
- Na v1 não há reembolso proporcional do período já pago pela profissional
  que passa a usar a vaga. Confirmar com o dono (e o jurídico, CDC).
- Dados da clínica de teste: CNPJ, endereço, horário e e-mails das
  profissionais.
- ~~R4d: job diário para o lembrete~~ Decidido (2026-12-24): job diário
  aprovado (D4c).

## Verificação

| Requisito | Evidência (teste/comando) |
| --- | --- |
| R1 | `__tests__/unit/clinics/schema.test.ts` e `cnpj-address.test.ts` (CNPJ numérico e alfanumérico, CEP, limites, `.strict()`) + `__tests__/integration/api/clinics.test.ts` (sucesso, 401, 403, 400, 409 nome em uso) + `clinics.docker.test.ts` (nome único entre clínica e perfil) |
| R2 | `clinics.docker.test.ts` (rascunho → aguardando → aprovada/recusada; edição sensível marca revisão; suspensa não reenvia) + `__tests__/integration/api/clinics.test.ts` (admin) |
| R3 | `__tests__/integration/api/clinics.test.ts` (rotas, e-mail confirmado ao vivo) + `__tests__/unit/clinics/ui.test.tsx` (equipe não revela contas) + `clinics.docker.test.ts` (vínculo só com o mesmo e-mail confirmado) + e-mail mockado |
| R4a | `clinics.docker.test.ts` (vagas ocupadas, esgotadas = 422, liberar ao remover/cancelar/expirar) |
| R4c | `clinics.docker.test.ts` (tipos de vínculo, vaga só para "A clínica paga", carência de 14 dias, troca de tipo) (Stripe mockado: aceite chama `cancel_at_period_end` só com aceite; falha do Stripe não cria vínculo; falha do banco desfaz; sair e "Manter minha assinatura"; assinatura de teste não chama o Stripe) + `ui.test.tsx` (confirmação obrigatória) |
| R4b | `clinics.docker.test.ts` + `__tests__/unit/access/*.test.ts` (acesso pela vaga, perde ao vencer a assinatura da responsável ou suspender; assinatura própria continua) |
| R4d | `__tests__/unit/api/stripe-webhook-clinics.test.ts` (pergunta nos eventos do Stripe; desfazer retira) + `__tests__/integration/api/subscription.test.ts` (checkout com `trial_end`) + `clinics.test.ts` (cron e escolha) + `clinics.docker.test.ts` (sem resposta = conta gratuita, perfil sai do ar e volta ao assinar; nada é apagado) + job no `clinics.docker.test.ts` |
| R4 | `clinics.docker.test.ts` (aceitar, recusar, sair, remover, limite de 5) |
| R5 | `clinics.docker.test.ts` (regra de visibilidade; equipe só com perfil visível) + teste manual no UAT |
| R6 | `__tests__/unit/clinics/cnpj-address.test.ts` (URL e codificação do endereço) + `ui.test.tsx` (`rel` do link) |
| R7 | `clinics.docker.test.ts` (clínica no perfil só com vínculo ativo e clínica visível) |
| R8 | `clinics.docker.test.ts` (clínicas da cidade, contagem) + teste manual |
| R9 | `__tests__/unit/clinics/ui.test.tsx` (`rel` dos links, JSON-LD sem links externos) + sitemap no `clinics.docker.test.ts` |
| R10 | `user-erasure.docker.test.ts` (responsável e profissional) + `__tests__/integration/api/user-data-export.test.ts` |
| R11 | `__tests__/integration/api/clinics.test.ts` (auditoria) |
| R12 | `__tests__/integration/api/clinics.test.ts` (404 com a flag desligada) + `__tests__/unit/clinics/legal.test.tsx` |
