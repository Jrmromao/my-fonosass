# Requisitos — Perfil público da fonoaudióloga

- Status: in progress
- Dono: João (aprovou a implementação em 2026-12-24, como recurso para
  assinantes fundadoras)
- Revisão clínica: Eliane (regras do CFFa sobre publicidade profissional),
  pendente antes de ligar a flag em produção
- Atualizado: 2026-12-24
- Spec: `docs/specs/perfil-publico/`
- PR/issue: branch `feat/perfil-publico`

## Decisões de 2026-12-24 (substituem o texto abaixo onde houver conflito)

A spec foi adiada em 2026-12-23 (retorno baixo na escala atual, alternativas
gratuitas, não resolve aquisição) e retomada no dia seguinte pelo dono com
outro objetivo: um recurso para as primeiras assinantes ("fundadoras").

- **Fase de fundadoras:** toda assinante ativa do plano atual (R$ 29) pode
  criar e publicar o perfil e baixar a folha "Para a família". O plano
  Profissional (R$ 49) fica para depois (design D7, adiado; D9).
- **Folha "Para a família":** PDF separado, baixado no painel, não uma página
  acrescentada a cada atividade (design D8, revisado). As atividades não são
  alteradas.
- **Páginas por cidade:** `/fonoaudiologia/<uf>/<cidade>` (neutro em gênero e
  igual ao termo que os pais buscam), em vez de `/fonoaudiologas/...`.
- **Respostas às questões abertas:** CRFa publicado direto e moderado depois;
  mensagem do WhatsApp e orientação para os pais conforme
  `lib/public-profile/options.ts`; lista de especialidades provisória até a
  revisão da Eliane.
- **Flag:** `NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED=true` liga painel, páginas
  públicas, sitemap e rotas. Desligada, tudo responde 404.

### Histórico: adiamento de 2026-12-23

Adiada em 2026-12-23, antes de qualquer implementação.

- **Retorno baixo na escala atual:** com o plano a R$ 29, se 30% de 50
  assinantes migrarem para R$ 49, a receita extra é de cerca de R$ 300/mês,
  para 1 a 2 semanas de desenvolvimento e manutenção contínua.
- **Alternativas gratuitas:** Perfil da Empresa no Google, Instagram,
  Linktree e o cadastro gratuito da Doctoralia já fazem os pais encontrarem
  fonoaudiólogas, com muito mais tráfego.
- **Não resolve o gargalo atual:** o problema é aquisição (fonoaudiólogas
  conhecerem e testarem o Almanaque), não o valor por assinante.

**Prioridade no lugar desta spec:** teste de preço no Stripe para novas
assinantes, parcerias com fonoaudiólogas criadoras de conteúdo (comissão por
assinatura), prospecção direta e captação de e-mails em
`/recursos-gratuitos`.

**Critérios para retomar:**

- 100 ou mais assinantes pagantes; e
- pedidos de assinantes por perfil público ou material personalizado; ou
- o teste em uma cidade (5 a 10 perfis feitos à mão, 60 dias) mostrar
  cliques no WhatsApp vindos de pais.

## Proposta revisada (para quando for retomada)

Decidido nas conversas de 2026-12-23, substitui a versão anterior onde
houver conflito:

- **Dois planos pagos:**
  - **Atividades (R$ 29/mês):** a biblioteca, como hoje.
  - **Profissional (R$ 49/mês):** a biblioteca + página "Para a família" +
    perfil público. Oferecer também plano anual.
- **Página "Para a família":** uma página extra **no fim do PDF** com nome,
  CRFa, WhatsApp, QR code para o perfil público e uma orientação curta para
  os pais. A assinante escolhe nas configurações se a página entra.
- **As páginas da atividade NÃO DEVEM ser alteradas:** nada de QR code ou
  dados da assinante sobre a atividade. O rodapé e a marca d'água atuais do
  Almanaque (`lib/images/watermark.ts`, `lib/activities/pdfRenderer.ts`)
  continuam como estão.
- **Agendamento online:** continua fora da v1. O produto não tem agenda nem
  modelo de paciente; construir isso é um projeto à parte.
- **Elegibilidade:** perfil e página "Para a família" só no plano
  Profissional.

## Contexto

O Almanaque da Fala vende uma biblioteca de atividades por assinatura. Na
prospecção, a maior parte das fonoaudiólogas autônomas agenda pelo WhatsApp e
depende de Instagram, Linktree ou Doctoralia para ser encontrada por pais.

Esta feature dá a cada assinante um perfil público gratuito, com botão de
WhatsApp, e páginas por cidade para pais encontrarem fonoaudiólogas. Serve
como argumento de venda ("materiais prontos + seu perfil para pais te
encontrarem") e como canal de aquisição de longo prazo.

A v1 é deliberadamente pequena: sem agendamento, sem avaliações, sem foto.

## Usuário-alvo

- **Assinante do plano Profissional** (`Subscription.tier = PROFISSIONAL`,
  `status = ACTIVE`): cria, edita,
  publica e despublica o próprio perfil no painel.
- **Visitante** (pais, responsáveis, outros profissionais), sem login: vê
  perfis publicados e páginas por cidade, e abre o WhatsApp da profissional.
- **Admin** (`role = ADMIN`): pode despublicar um perfil que viole as regras.

## Requisitos

### R1 — Criar e editar o perfil

**História:** Como assinante, quero preencher meu perfil profissional no
painel para ter uma página pública.

**Critérios (EARS):**

- QUANDO a assinante abrir `/painel/perfil-publico`, o sistema DEVE mostrar o
  formulário com nome de exibição, CRFa, UF, cidade, bairro (opcional),
  especialidades, faixas etárias, modalidades de atendimento, apresentação e
  WhatsApp.
- QUANDO a assinante salvar, o sistema DEVE validar no servidor: CRFa no
  formato do conselho, cidade existente na UF escolhida, WhatsApp brasileiro
  válido, apresentação com no máximo 600 caracteres.
- A assinante DEVE escolher um nome de usuário único (`@ana.souza`); o perfil
  fica em `/@<usuario>`. O sistema DEVE sugerir um a partir do nome, avisar
  ao digitar se está disponível e recusar nomes inválidos, reservados ou em
  uso (409).
- O sistema NÃO DEVE aceitar campos fora da lista (Zod `.strict()`).

### R2 — Publicar e despublicar com consentimento

**História:** Como assinante, quero decidir quando meu perfil fica visível.

**Critérios (EARS):**

- O perfil DEVE nascer despublicado.
- QUANDO a assinante publicar, o sistema DEVE exigir o aceite explícito de que
  os dados do perfil ficarão públicos e registrar o consentimento.
- QUANDO a assinante despublicar, o perfil DEVE sair do ar imediatamente
  (página retorna 404 e some das listas e do sitemap).

### R3 — Página pública do perfil

**História:** Como visitante, quero ver quem é a profissional e como falar
com ela.

**Critérios (EARS):**

- QUANDO alguém abrir `/@<usuario>` de um perfil publicado e com assinatura
  ativa, o sistema DEVE mostrar nome, CRFa, cidade/UF, bairro, especialidades,
  faixas etárias, modalidades e apresentação.
- O sistema DEVE sempre exibir o nome e o CRFa juntos.
- QUANDO o perfil não existir, estiver despublicado ou sem assinatura ativa, o
  sistema DEVE responder 404.

### R4 — Contato pelo WhatsApp

**História:** Como visitante, quero falar com a profissional pelo canal que
ela já usa.

**Critérios (EARS):**

- A página DEVE ter um botão "Falar no WhatsApp" que abre
  `https://wa.me/55<número>` com uma mensagem inicial padrão.
- O sistema NÃO DEVE coletar nem armazenar dados do visitante (sem formulário).

### R5 — Página por cidade

**História:** Como pai ou mãe, quero ver fonoaudiólogas da minha cidade.

**Critérios (EARS):**

- QUANDO alguém abrir `/fonoaudiologia/<uf>/<cidade>`, o sistema DEVE listar
  os perfis publicados e ativos dessa cidade, com paginação no servidor.
- QUANDO a URL tiver `?especialidade=` ou `?modalidade=`, a lista DEVE ser
  filtrada no servidor.
- QUANDO a cidade tiver menos de 3 perfis publicados, a página DEVE ter
  `noindex`.
- QUANDO a cidade não tiver perfis, a página DEVE mostrar um estado vazio em
  pt-BR, sem erro.

### R6 — Visibilidade ligada à assinatura

- QUANDO a assinatura deixar de estar ativa, o perfil DEVE deixar de aparecer
  publicamente, sem apagar os dados.
- QUANDO a assinatura voltar a estar ativa, o perfil publicado DEVE voltar a
  aparecer, sem nova ação da assinante.

### R7 — LGPD

- QUANDO a conta for excluída, o perfil DEVE ser apagado junto.
- A exportação de dados da usuária DEVE incluir o perfil.
- O sistema NÃO DEVE registrar em log nome, CRFa, WhatsApp ou texto do perfil.

### R8 — SEO

- O sitemap DEVE incluir apenas perfis publicados e ativos e cidades com 3 ou
  mais perfis.
- As páginas DEVEM ter título e descrição em pt-BR e dados estruturados
  (`safeJsonLd`).

### R9 — Moderação

- QUANDO um admin despublicar um perfil, o sistema DEVE tirá-lo do ar e
  impedir que a assinante o republique até o admin liberar.

### R10 — Página "Para a família" no PDF

**História:** Como assinante do plano Profissional, quero entregar aos pais
uma folha com meus dados junto com a atividade.

**Critérios (EARS):**

- QUANDO a assinante com a opção ligada pedir a folha no painel, o sistema
  DEVE gerar um PDF de uma página com nome, CRFa, cidade, WhatsApp, uma
  orientação curta para os pais e, se o perfil estiver no ar, um QR code
  para o perfil público.
- O sistema NÃO DEVE alterar os PDFs das atividades.
- QUANDO a opção estiver desligada ou o perfil não tiver sido salvo, a rota
  DEVE responder 404.

## Requisitos não funcionais

- Desempenho: páginas públicas renderizadas no servidor, com cache de até
  5 minutos; despublicar invalida o cache do perfil e da cidade.
- Acessibilidade: botão de WhatsApp acessível por teclado, contraste conforme
  `DESIGN_SYSTEM.md`.
- LGPD/segurança: só dados profissionais; nenhum dado de paciente ou visitante.
- Idioma: pt-BR na interface, sem emojis; não mencionar IA.

## Fora de âmbito

- Agendamento online (exige agenda, disponibilidade e dados de pacientes).
- Avaliações e depoimentos (ver questões abertas sobre o CFFa).
- Foto de perfil (v1 usa iniciais; foto entra depois, com S3 já existente).
- Preços de consulta.
- Verificação automática do CRFa junto ao conselho.
- Versão em espanhol.
- QR code ou dados da assinante sobre as páginas da atividade.

## Riscos e dependências

- **Páginas vazias:** perfis só ajudam os pais quando a cidade tem várias
  fonoaudiólogas. Mitigação: `noindex` abaixo de 3 perfis; o perfil é
  argumento de venda antes de ser canal de tráfego.
- **CRFa falso:** é autodeclarado. Mitigação: moderação (R9) e questão aberta
  sobre verificação manual.
- **Regras do CFFa sobre publicidade:** o texto livre pode conter promessas
  proibidas. Mitigação: orientação no formulário e moderação.
- **Lista de cidades:** depende de uma lista do IBGE embutida no projeto.

## Questões abertas

- Plano Profissional: valor final (proposta R$ 49/mês) e preço anual; as
  assinantes atuais de R$ 29 mantêm o preço?
- Fazer verificação manual do CRFa por admin antes de publicar, ou publicar
  direto e moderar depois? (proposta: publicar direto na v1)
- Eliane: quais regras do Código de Ética do CFFa sobre publicidade se aplicam
  ao perfil e à página "Para a família" (termos proibidos, uso de
  "especialista" sem título, etc.)?
- Texto da mensagem inicial do WhatsApp e da orientação para os pais.

## Verificação

| Requisito | Evidência (teste/comando) |
| --- | --- |
| R1 | `__tests__/integration/api/public-profile.test.ts` (GET/PUT: sucesso, 401, 403, 400, 409 nome em uso, CSRF, flag desligada; verificação do nome de usuário) + `__tests__/unit/public-profile/{schema,crfa,whatsapp,handle,municipios}.test.ts` + `public-profile.docker.test.ts` (nome único, troca libera o antigo) |
| R2 | `__tests__/integration/api/public-profile.test.ts` (publicar sem consentimento = 400) + `__tests__/integration/public-profile.docker.test.ts` (consentimento gravado e retirado, com auditoria) + `consent-withdraw.test.ts` (PUBLIC_PROFILE só sai despublicando) |
| R3 | `public-profile.docker.test.ts` (visível, assinatura inativa/vencida/sem assinatura, bloqueado, slug pedido) + teste manual no `next dev` |
| R4 | `__tests__/unit/public-profile/whatsapp.test.ts` |
| R5 | `public-profile.docker.test.ts` (só visíveis da cidade, filtros, paginação, total da cidade) + teste manual (`noindex` com filtro e abaixo de 3 perfis) |
| R6 | `public-profile.docker.test.ts` (some ao vencer, volta ao renovar) |
| R7 | `user-erasure.docker.test.ts` + `public-profile.docker.test.ts` (cascata) + `__tests__/integration/api/user-data-export.test.ts` |
| R8 | `public-profile.docker.test.ts` (sitemap: todos os perfis visíveis, cidades com 3 ou mais) |
| R9 | `__tests__/integration/api/public-profile-admin.test.ts` + `public-profile.docker.test.ts` |
| R10 | `__tests__/unit/public-profile/familyPage.test.ts` + `public-profile.test.ts` (rota da folha: PDF, 404 sem perfil ou desligada, 403) |
