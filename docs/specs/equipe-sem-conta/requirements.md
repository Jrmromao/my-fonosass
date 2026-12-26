# Requisitos — Equipe da clínica sem conta (confirmação por e-mail)

- Status: review
- Dono: João
- Revisão clínica: não se aplica (sem conteúdo clínico; CRFa só exibido)
- Atualizado: 2026-12-26
- Spec: `docs/specs/equipe-sem-conta/`
- PR/issue: —

## Contexto

A aba "Equipe" da página da clínica (`docs/specs/clinicas`, R5;
`docs/specs/clinica-site`, R7) só mostra profissionais com conta no
Almanaque da Fala, perfil público visível e vínculo ativo com a clínica. Na
prática, a maior parte da equipe de uma clínica não tem conta no primeiro
dia, e a página fica vazia ou incompleta, o que enfraquece a venda para
clínicas.

A clínica quer listar essas profissionais sem obrigá-las a criar conta. O
risco é publicar nome e CRFa de uma pessoa que nunca concordou (LGPD) ou que
nem trabalha na clínica (confiança). Decisão do dono (2026-12-26): nada de
fila de verificação manual, que não escala. A verificação é feita pela
própria profissional, por e-mail, e o admin só trata exceções.

## Usuário-alvo

- Responsável pela clínica (dona da clínica, assinante), no painel
  `/painel/clinica`.
- Profissional listada (sem conta), que recebe um e-mail e decide sem login.
- Visitante da página da clínica.
- Admin (`role = ADMIN`), só em exceções.

## Requisitos

### R1 — Adicionar profissional sem conta

**História:** como responsável pela clínica, quero adicionar uma
profissional da equipe que não tem conta, para a página mostrar a equipe
completa.

**Critérios (EARS):**

- O painel DEVE permitir adicionar uma profissional com nome, CRFa
  (obrigatório, formato região-número), e-mail (obrigatório), até 3 áreas da
  lista fechada, faixas etárias da lista fechada e uma apresentação curta
  opcional (até 280 caracteres).
- O painel DEVE exigir a declaração "Declaro que esta profissional trabalha
  na clínica e autorizou o envio deste convite." antes de salvar; o sistema
  DEVE guardar quem declarou e quando.
- O sistema DEVE recusar duas entradas com o mesmo e-mail ou o mesmo CRFa na
  mesma clínica, e uma entrada cujo e-mail já seja de um membro ativo ou
  convidado da clínica.
- O sistema DEVE limitar a 30 entradas por clínica (aguardando + confirmadas)
  e contar o envio no mesmo limite de convites por hora da clínica
  (`clinicas`, R3: 20 por hora, contado em `audit_events`).
- O sistema NÃO DEVE aceitar foto nem WhatsApp da profissional nesta versão
  (direito de imagem e contato sempre pela clínica).
- O sistema NÃO DEVE revelar à clínica se o e-mail já tem conta no Almanaque
  da Fala (mesma regra de privacidade dos convites).

### R2 — Confirmação pela profissional, sem conta

**História:** como profissional listada, quero ver exatamente o que a clínica
publicou sobre mim e decidir com um clique, sem criar conta.

**Critérios (EARS):**

- QUANDO a entrada for salva, o sistema DEVE enviar um e-mail para a
  profissional com os dados digitados pela clínica (nome, CRFa, áreas,
  faixas, apresentação) e o nome da clínica.
- O e-mail DEVE levar a uma página com três escolhas: "Confirmar", "Criar
  conta e confirmar" e "Não trabalho nesta clínica".
- O sistema NÃO DEVE executar nenhuma escolha ao abrir o link (leitores de
  e-mail e antivírus abrem links sozinhos): só um envio explícito do
  formulário da página (POST) confirma, recusa ou remove.
- QUANDO ela confirmar, a entrada DEVE ficar pública na aba "Equipe" da
  clínica na próxima requisição.
- QUANDO ela escolher "Criar conta e confirmar", o sistema DEVE seguir o
  fluxo de convite existente (`clinicas`, R3/R4c) e, quando o vínculo ficar
  ativo, DEVE apagar a entrada sem conta: a partir daí o card vem do perfil
  dela, que ela controla.
- QUANDO ela escolher "Não trabalho nesta clínica", o sistema DEVE apagar a
  entrada e os dados dela (nome, CRFa, e-mail, apresentação).
- O link DEVE expirar em 14 dias; a entrada aguardando DEVE ser apagada
  quando expirar (job diário existente).

### R3 — Nada público antes da confirmação

**Critérios (EARS):**

- O sistema NÃO DEVE mostrar a entrada na página pública, na prévia
  pública, no JSON-LD, na busca por cidade nem no sitemap antes da
  confirmação.
- A prévia do dono e do admin (`/previa/clinica/[id]`) PODE mostrar as
  aguardando, marcadas como "Aguardando confirmação".

### R4 — Na página, igual às demais, contato sempre pela clínica

**Critérios (EARS):**

- Uma entrada confirmada DEVE aparecer na aba "Equipe" com o mesmo card e o
  mesmo popup das profissionais com conta (`clinica-site`, R7), com as
  iniciais no lugar da foto.
- O botão do popup DEVE ser "Agendar com <nome> pela clínica", com o
  WhatsApp DA CLÍNICA.
- A entrada NÃO DEVE ter página própria (`/@...`) nem link para perfil.

### R5 — Controle da profissional e da clínica

**Critérios (EARS):**

- Todo e-mail enviado à profissional DEVE ter o link "Remover meu nome",
  que funciona sem login, a qualquer momento, inclusive depois de confirmar;
  remover apaga a entrada e os dados dela.
- O painel DEVE mostrar cada entrada com o estado ("Aguardando
  confirmação", "Confirmada") e permitir "Reenviar" (nova validade de 14
  dias, conta no limite por hora), "Editar" e "Excluir".
- QUANDO a clínica editar nome, CRFa, áreas ou e-mail de uma entrada
  confirmada, a entrada DEVE voltar para "Aguardando confirmação" (sai da
  página) e um novo e-mail DEVE ser enviado; editar só faixas ou
  apresentação NÃO DEVE pedir nova confirmação.
- QUANDO a clínica for excluída (ou a conta da dona), as entradas DEVEM ser
  excluídas em cascata.

### R6 — Exceções para o admin, sem fila

**Critérios (EARS):**

- QUANDO uma clínica acumular 3 recusas ("Não trabalho nesta clínica") em
  30 dias, o sistema DEVE marcar a clínica para revisão (`needsReview`, o
  mesmo sinal que já existe) e registrar o motivo; a página continua no ar.
- O painel admin de clínicas DEVE mostrar, na clínica marcada, o número de
  recusas e permitir excluir entradas.
- O sistema NÃO DEVE exigir aprovação do admin para nenhuma entrada.

## Requisitos não funcionais

- LGPD: e-mail e dados da profissional guardados só para a finalidade do
  convite e da exibição; apagados ao recusar, remover, expirar ou ao excluir a
  clínica; nunca em logs (só ids); entram na exportação de dados da dona da
  clínica (o que ela publicou) e não criam conta.
- Segurança: tokens aleatórios guardados como hash SHA-256 (como os
  convites); páginas do token com `noindex` e `referrer: no-referrer`;
  respostas iguais para token inválido, expirado ou usado.
- Acessibilidade: formulário com rótulos, erros por campo e foco no primeiro
  erro; página do token operável por teclado.
- Idioma: pt-BR, sem emojis.
- Custo: um e-mail por entrada e por reenvio; nenhum trabalho manual por
  entrada.

## Fora de âmbito

- Foto e WhatsApp da profissional sem conta.
- Verificação automática do CRFa nos conselhos regionais (cada CRFa tem a
  sua consulta, sem API comum).
- Página própria da profissional sem conta.
- Profissional listada em mais de uma clínica com os mesmos dados
  compartilhados (cada clínica tem a sua entrada).
- Aprovação automática de clínicas pelo CNPJ (ver Questões abertas).

## Riscos e dependências

- **E-mail no UAT:** sem `RESEND_API_KEY` no Preview os e-mails não saem; o
  smoke de UAT precisa da chave ou de um modo de teste que mostre o link no
  painel do admin.
- **E-mail falso criado pela clínica** (ex.: um gmail com o nome da
  profissional): reduzido pelo limite de 30, pelo limite por hora, pela
  remoção sem login e pelo sinal de recusas. Risco residual aceito.
- **Leitores de e-mail que abrem links:** mitigado por ações só via POST
  (R2).
- **Base existente:** fluxo de convite, tokens, job diário e `needsReview`
  de `docs/specs/clinicas`.

## Questões abertas

- Q1 — A apresentação curta é escrita pela clínica e confirmada pela
  profissional no e-mail. Basta, ou a apresentação deve ficar de fora até
  ela criar conta? Proposta: basta (ela vê o texto antes de confirmar).
- Q2 — Aprovação automática de clínicas (fora desta spec): consultar o CNPJ
  em uma base pública (por exemplo BrasilAPI), aprovar sozinho quando o CNPJ
  estiver ativo e a cidade bater, e deixar para o admin só divergências e
  denúncias. Vale uma spec própria, pela mesma razão desta: a fila manual
  não escala.

## Verificação

| Requisito | Evidência (teste/comando) |
| --- | --- |
| R1 | `__tests__/unit/clinics/schema.test.ts` (entrada: CRFa, e-mail, declaração, listas); `__tests__/integration/api/clinics.test.ts` (rotas: 201, 400, 401, 403, 409 duplicada, 422 limite, 429 por hora); `clinics.docker.test.ts` (únicos e limite de 30 em paralelo) |
| R2 | `__tests__/integration/api/clinic-listing-token.test.ts` (GET não muda nada; POST confirma/recusa; token inválido/expirado/usado igual); `clinics.docker.test.ts` (aceite do convite apaga a entrada; expiração pelo job) |
| R3 | `clinics.docker.test.ts` (aguardando fora da página, do JSON-LD e da prévia pública); `__tests__/unit/clinics/ui.test.tsx` (prévia do dono marca "Aguardando") |
| R4 | `__tests__/unit/clinics/ui.test.tsx` (card e popup iguais, WhatsApp da clínica, sem link) |
| R5 | `clinic-listing-token.test.ts` (remover sem login); `clinics.docker.test.ts` (edição sensível volta para aguardando; cascata) |
| R6 | `clinics.docker.test.ts` (3 recusas em 30 dias marcam `needsReview`) |
