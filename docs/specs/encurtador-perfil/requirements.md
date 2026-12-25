# Requisitos — Link curto do perfil público e da clínica

- Status: approved (aprovada pelo dono em 2026-12-25)
- Dono: João
- Revisão clínica: não se aplica
- Atualizado: 2026-12-25
- Spec: `docs/specs/encurtador-perfil/`
- PR/issue: —

## Contexto

O perfil público (`/@<usuario>`) e a clínica (`/@<clinica>`) compartilham o
mesmo espaço de nomes `@` (`PublicHandle`, `docs/specs/clinicas`, D2): um
handle pertence a um perfil ou a uma clínica, nunca aos dois. Para divulgar na
bio e em anúncios do Instagram, no WhatsApp e em cartões impressos, a
assinante ou a clínica precisa de um endereço mais curto e com domínio
próprio, fácil de memorizar e ditar (ex.: `almq.link/@ana.souza`,
`almq.link/@talkfono`), de um QR code para baixar e de uma contagem simples de
cliques. O uso principal é a bio e os anúncios do Instagram (Meta Ads), onde o
link aparece como o endereço do perfil; por isso o caminho curto espelha o
`/@<handle>` do site.

Esta feature **não** é um encurtador genérico (Bitly): na v1 o domínio curto
só resolve o handle de um perfil público ou de uma clínica visível e
redireciona para a página correspondente no site. Encurtar URLs arbitrárias
(campanhas, blog) fica fora de âmbito. Subdomínio de clínica ou caminho por
query string foram descartados (D1).

## Usuário-alvo

- Assinante ativa com perfil público (fase de fundadoras; mesmo critério de
  `visibleProfileWhere` de `perfil-publico`) e responsável por clínica visível
  (`visibleClinicWhere` de `clinicas`), que divulgam o próprio endereço.
- Visitante que recebe o link curto (bio, anúncio, WhatsApp) e é levado ao
  perfil ou à clínica.
- Sem dados pessoais nesta spec; `ana.souza` e `talkfono` são exemplos
  fictícios.
- Decisão do dono (2026-12-25): domínio curto dedicado `almq.link`
  (registrado), com caminho `/@<handle>` — ex.: `almq.link/@ana.souza` e
  `almq.link/@talkfono` — para uso em bio e anúncios do Instagram. O mesmo
  endereço curto vale para perfis e clínicas.

## Requisitos

### R1 — Redirecionamento pelo domínio curto

**História:** como visitante, quero abrir `https://<dominio-curto>/@<handle>`
e chegar ao perfil público ou à clínica dona do handle.

**Critérios (EARS):**

- QUANDO houver requisição `GET` (ou `HEAD`) em
  `https://<dominio-curto>/@<handle>` e o handle pertencer a um perfil público
  visível (`visibleProfileWhere()`, com `isPublicProfileEnabled()` ligada) ou
  a uma clínica visível (`visibleClinicWhere()`, com `isClinicsEnabled()`
  ligada), o sistema DEVE responder `302` com `Location` igual a
  `<SITE_URL>/@<handle>`.
- O sistema DEVE resolver o dono do handle pela tabela `PublicHandle`, que
  garante que perfil e clínica nunca têm o mesmo `@nome`.
- O sistema DEVE aceitar no domínio curto somente o formato `/@<handle>`;
  `/<handle>` sem `@` ou com barras extras DEVE responder `404`.
- QUANDO a requisição tiver query string (ex.: `?utm_source=instagram`), o
  sistema DEVE repassá-la ao destino.
- O sistema DEVE montar o destino somente a partir de `profilePath(handle)`;
  NÃO DEVE aceitar destino vindo de parâmetro, header ou qualquer entrada do
  usuário (sem open redirect).
- QUANDO o handle não existir, for inválido pela regra de handle, não estiver
  visível (perfil não publicado, bloqueado ou sem assinatura ativa; clínica
  não aprovada, suspensa, despublicada ou com a responsável sem assinatura
  ativa), ou a flag do tipo estiver desligada (`isPublicProfileEnabled()` para
  perfil; `isClinicsEnabled()` para clínica), o sistema DEVE responder `404`
  sem revelar se o handle existe.
- QUANDO a assinante ou a clínica alterar o handle no painel, o link curto
  anterior DEVE parar de funcionar e o novo DEVE funcionar imediatamente, sem
  cache.
- O sistema DEVE responder com `Cache-Control: no-store` no redirecionamento
  e no `404`.
- QUANDO o perfil for despublicado ou bloqueado, ou a clínica for despublicada,
  suspensa ou removida da aprovação, o link curto DEVE responder `404` na
  requisição seguinte, sem depender de limpeza de cache.

### R2 — Domínio curto isolado e não indexável

**História:** como dono do produto, quero que o domínio curto só redirecione
perfis e clínicas, sem expor o site nem criar conteúdo duplicado no Google.

**Critérios (EARS):**

- O sistema DEVE reconhecer o domínio curto pelo header `Host` comparado a
  `NEXT_PUBLIC_SHORT_DOMAIN` (sem diferenciar maiúsculas/minúsculas e
  ignorando porta); requisições com outro `Host` NÃO DEVEM entrar na rota
  curta.
- QUANDO o `Host` for o domínio curto, somente `GET`/`HEAD` em `/@<handle>` e
  o `/robots.txt` DEVEM ter resposta; qualquer outro caminho (raiz,
  `/<handle>` sem `@`, caminhos aninhados, `/api/**`, `/painel/**`, `/s/**`,
  `/sitemap.xml`) DEVE responder `404`.
- No domínio curto, o sistema NÃO DEVE executar autenticação do Clerk, gravar
  cookies nem servir rotas do site.
- O sistema DEVE responder no domínio curto com
  `X-Robots-Tag: noindex, nofollow` e `robots.txt` contendo `Disallow: /`; o
  perfil e a clínica canônicos continuam em `/@<handle>` no domínio principal.
- Métodos diferentes de `GET`/`HEAD` no domínio curto DEVEM responder `405`.

### R3 — Cliques agregados sem dados pessoais

**História:** como assinante ou responsável pela clínica, quero que cada
abertura humana do meu link curto conte como um clique, para saber se a
divulgação funciona.

**Critérios (EARS):**

- QUANDO houver um redirecionamento válido (R1) e a requisição não for de um
  bot/preview conhecido, o sistema DEVE incrementar em 1 o contador de cliques
  do handle (perfil ou clínica) naquele dia e origem.
- O sistema NÃO DEVE armazenar IP, user-agent, cookies, identificador de
  visitante, URL completa de origem ou query string.
- O sistema DEVE guardar como origem, nesta ordem: o valor de `utm_source`
  da query (minúsculo, só `a-z0-9._-`, até 40 caracteres), quando presente; senão
  o host do cabeçalho `Referer` normalizado (sem `www.`; `l.instagram.com` e
  `lm.facebook.com` viram `instagram.com` e `facebook.com`); senão origem
  direta. Nenhum outro parâmetro da query é guardado.
- O sistema DEVE classificar o dia no fuso `America/Sao_Paulo`.
- O sistema DEVE ignorar requisições `HEAD` e user-agents de robôs que montam
  prévia de link, por nome: `facebookexternalhit`, `Facebot`, `WhatsApp`,
  `TelegramBot`, `Slackbot`, `Discordbot`, `Twitterbot`, `LinkedInBot`,
  `Googlebot`, `bingbot` e `Applebot`, avaliando o user-agent em memória e sem
  persisti-lo.
- O sistema DEVE contar os navegadores embutidos do Instagram e do Facebook
  (user-agent com `Instagram`, `FBAN` ou `FBAV`): são pessoas abrindo o link da
  bio, o principal uso da feature.
- O sistema DEVE limitar a contagem a 30 cliques por IP e handle a cada 10
  minutos, sem guardar o IP além da janela do limitador; o redirecionamento
  NUNCA é bloqueado pelo limite, só a contagem.
- QUANDO o registro do clique falhar, o redirecionamento DEVE acontecer mesmo
  assim; a falha DEVE ser registrada em log sem dados pessoais.
- QUANDO o perfil, a clínica ou a conta for excluído, ou o handle for trocado,
  os cliques agregados daquele handle DEVEM ser excluídos em cascata.

### R4 — Link curto e QR code no painel do perfil

**História:** como assinante com perfil visível, quero copiar meu link curto e
baixar o QR code dele.

**Critérios (EARS):**

- QUANDO o perfil estiver visível e o domínio curto estiver configurado, o
  painel `/painel/perfil-publico` DEVE exibir o link curto
  `<base-do-dominio-curto>/@<handle>` com botão "Copiar link" e feedback
  acessível de cópia (`aria-live`).
- O painel DEVE oferecer o download do QR code em PNG apontando para o link
  curto, reutilizando a biblioteca `qrcode` já instalada.
- QUANDO o domínio curto não estiver configurado, o painel DEVE manter o
  comportamento atual (link completo) e NÃO DEVE exibir link ou QR quebrados.
- O QR code da folha "Para a família" DEVE apontar para o link curto quando o
  domínio curto estiver configurado, mantendo o link completo como fallback
  (confirmar Q2).
- Os botões DEVEM ser operáveis por teclado e ter rótulo acessível em pt-BR;
  o QR DEVE ter texto alternativo com o link.

### R5 — Estatísticas de cliques no painel do perfil

**História:** como assinante, quero ver quantos cliques meu link curto recebeu
nos últimos 30 dias, por dia e por origem.

**Critérios (EARS):**

- QUANDO a assinante autenticada abrir as estatísticas no painel do perfil
  público, o sistema DEVE exibir: total de cliques dos últimos 30 dias, série
  diária desses 30 dias e as 5 principais origens (host do Referer ou
  "Direto").
- O sistema DEVE retornar apenas os dados do handle vinculado ao perfil da
  usuária autenticada; requisições sem sessão DEVEM receber `401` e sem
  assinatura ativa DEVEM receber `403`, pelo mesmo guard do painel
  (`guardProfileOwner`).
- QUANDO a flag do perfil público estiver desligada, a rota DEVE responder
  `404`, como as demais rotas do painel.
- QUANDO não houver cliques no período, o painel DEVE mostrar o estado vazio
  "Ainda não há cliques" sem erro.
- O sistema NÃO DEVE expor cliques de outros perfis ou clínicas nem
  identificar visitantes individuais.

### R6 — Configuração por ambiente

**História:** como operador, quero ativar o domínio curto por ambiente
(produção e UAT) sem quebrar previews nem o desenvolvimento local.

**Critérios (EARS):**

- QUANDO `NEXT_PUBLIC_SHORT_DOMAIN` não estiver definido ou for vazio, o
  sistema NÃO DEVE ativar o domínio curto, e o restante do site DEVE manter o
  comportamento atual.
- O sistema DEVE aceitar o domínio curto configurado por ambiente (produção e
  UAT podem usar hosts diferentes) e usar `NEXT_PUBLIC_APP_URL` como destino,
  como já ocorre no perfil público.
- O redirecionamento de clínica DEVE respeitar `isClinicsEnabled()` (que já
  exige `isPublicProfileEnabled()`); com a flag de clínicas desligada, handle
  de clínica responde `404`.
- Em desenvolvimento local, o redirecionamento DEVE ser testável com o header
  `Host` do domínio configurado, sem DNS real.
- O domínio curto DEVE ser adicionado ao projeto Vercel existente, sem
  projeto separado.

### R7 — Link curto e cliques no painel da clínica

**História:** como responsável por uma clínica visível, quero copiar o link
curto da clínica, baixar o QR code e ver os cliques dela.

**Critérios (EARS):**

- QUANDO a clínica estiver visível e o domínio curto estiver configurado, o
  painel `/painel/clinica` DEVE exibir o link curto
  `<base-do-dominio-curto>/@<handle-da-clinica>` com "Copiar link"
  (`aria-live`) e download do QR code em PNG, usando os mesmos componentes do
  painel do perfil.
- O painel `/painel/clinica` DEVE exibir total dos últimos 30 dias, série
  diária e as 5 principais origens da clínica, com estado vazio "Ainda não há
  cliques" quando não houver dados.
- A API `GET /api/painel/clinica/cliques` DEVE exigir sessão (401) e o guard da
  clínica (`guardClinicRoute`, 403), responder `404` com a flag de clínicas
  desligada e retornar apenas os cliques da clínica do usuário autenticado.
- O sistema NÃO DEVE expor cliques de outras clínicas ou de perfis.

### R8 — Link curto no compartilhamento, impressos e textos públicos

**História:** como visitante ou assinante, quero que o compartilhamento e os
materiais impressos usem o endereço curto e memorável do perfil ou da clínica.

**Critérios (EARS):**

- QUANDO o domínio curto estiver configurado, o botão "Compartilhar perfil"
  das páginas públicas `/@<handle>` (perfil e clínica) DEVE compartilhar
  `https://<dominio-curto>/@<handle>` em vez do link completo.
- O cartão de visita em PDF do perfil DEVE usar o link curto no QR code e no
  texto impresso do link; sem domínio configurado, DEVE manter o link
  completo (como a folha "Para a família", R4).
- QUANDO a assinante ou a clínica trocar o handle, o painel DEVE avisar antes
  de salvar que o link curto antigo para de funcionar e que a contagem de
  cliques recomeça.
- A seção de perfil público da landing page DEVE mostrar
  `almq.link/@seu.nome` como exemplo de link quando o domínio curto estiver
  configurado, mantendo o texto atual quando não estiver.
- Links internos do site (busca da cidade, equipe da clínica, "Atende em",
  painel administrativo), o sitemap, o JSON-LD e o canonical NÃO DEVEM usar o
  domínio curto; continuam no domínio principal.

## Requisitos não funcionais

- Desempenho: o redirecionamento não chama o Clerk; faz no máximo uma
  consulta em `PublicHandle` e uma consulta de visibilidade (perfil ou
  clínica) e um upsert de contador; nenhuma chamada de rede externa no caminho
  quente.
- Acessibilidade: copiar link, feedback de cópia (`aria-live`), download do QR
  e estatísticas operáveis por teclado, com rótulos e contraste do
  `DESIGN_SYSTEM.md`.
- LGPD/segurança: sem IP, user-agent, cookie ou identificador de visitante;
  origem restrita ao host do Referer; dados excluídos em cascata com o
  handle/perfil/clínica/conta; sem open redirect; `404` uniforme que não
  revela existência.
- Idioma: pt-BR na interface, sem emojis.

## Fora de âmbito

- Encurtador genérico de URLs arbitrárias (campanhas, blog, links de
  terceiros).
- Subdomínio de clínica (`clinic.almanaquedafala.com.br`), domínio próprio por
  clínica ou caminho por query string (`?clinica=<handle>`).
- Aliases próprios por perfil/clínica (segundo apelido), expiração de link,
  A/B test ou redirecionamento configurável pelo usuário.
- Construtor de UTM/campanha, pixel da Meta ou integração com o Gerenciador
  de Anúncios (o link preserva os parâmetros que a assinante anexar).
- Anúncios pagos da Meta com o link curto: decidido pelo dono (2026-12-25)
  tratar quando houver campanha. A v1 mira bio, WhatsApp, QR e impressos; as
  regras da Meta para domínios de redirecionamento serão conferidas antes de
  usar `almq.link` em anúncios.
- Visitantes únicos, geografia, dispositivo ou relatório detalhado de UTM.
- Tela de estatísticas para admin, exportação CSV.
- Personalização visual do QR (logo, cor) e reimpressão de folhas antigas.
- Domínio curto nos hosts de preview da Vercel.

## Riscos e dependências

- **Base de clínicas:** `PublicHandle`, `visibleClinicWhere()`,
  `isClinicsEnabled()` e a página `/@<handle>` que resolve perfil ou clínica
  estão no branch `uat` (`docs/specs/clinicas`). Implementar o link curto
  sobre essa base (branch `uat` ou depois de integrá-la), senão o handler só
  conheceria perfis.
- **Domínio e DNS:** `almq.link` já registrado pelo dono (2026-12-25); falta
  adicioná-lo ao projeto Vercel existente (produção e UAT), configurar DNS e
  `NEXT_PUBLIC_SHORT_DOMAIN`. Bloqueia só o rollout (T0), não o
  desenvolvimento; testes locais simulam o `Host`.
- **Instagram:** o link precisa abrir sem login; o crawler da Meta
  (`facebookexternalhit`) segue o `302`, lê as metatags OG do destino e não
  conta clique, mas o navegador embutido do Instagram conta (R3). Anúncios
  pagos ficam para quando houver campanha (fora de âmbito).
- **Bots de preview:** WhatsApp/Telegram/Facebook/etc. buscam o link ao montar
  o card da mensagem; se contassem, inflariam os cliques. Mitigação: filtro
  por User-Agent em memória (R3), testado.
- **Formato do caminho:** com o prefixo `@`, `/@<handle>` não colide com
  arquivos de controle (`/robots.txt`, `/sitemap.xml`), e `/<handle>` sem `@`
  é `404` por decisão (D1). A lista `RESERVED` de handles não muda.
- **Troca de handle:** `claimHandle` apaga a linha antiga de `PublicHandle` e
  cria a nova; em cascata, os cliques do handle antigo somem (coerente com o
  link mudar).
- **Concorrência no contador:** dois cliques simultâneos podem disputar o
  upsert (`P2002`); repetir o update uma vez ou ignorar (best-effort), pois a
  contagem não pode bloquear o redirecionamento.
- **SEO:** domínio curto não deve ser indexado nem competir com o perfil ou a
  clínica canônicos. Mitigação: `302`, `X-Robots-Tag`, `robots.txt` e
  `/sitemap.xml` em `404` no domínio curto (R2).
- **Dependência de terceiros:** nenhuma nova; `qrcode` já é usado na folha
  "Para a família".

## Questões abertas

- ~~Q2~~ Decidido (2026-12-25): o QR da folha "Para a família" usa o link
  curto quando configurado, com fallback para o link completo.
- ~~Q3~~ Decidido (2026-12-25): janela fixa de 30 dias na v1.

## Verificação

| Requisito | Evidência (teste/comando) |
| --- | --- |
| R1 | `__tests__/unit/public-profile/shortLink.test.ts`; `__tests__/integration/short-link.test.ts` (perfil e clínica) |
| R2 | `__tests__/integration/middleware-auth.test.ts`; `__tests__/integration/short-link.test.ts` |
| R3 | `__tests__/unit/public-profile/shortLink.test.ts`; `__tests__/integration/short-link.test.ts`; `yarn test:db` (cascade) |
| R4 | `__tests__/unit/components/short-link-panel.test.tsx`; `__tests__/integration/api/public-profile.test.ts` (folha com link curto) |
| R5 | `__tests__/integration/api/public-profile.test.ts` (bloco "short link"); `__tests__/unit/components/short-link-panel.test.tsx`; `__tests__/integration/short-link.docker.test.ts` |
| R6 | `__tests__/unit/public-profile/shortLink.test.ts`; `__tests__/integration/middleware-auth.test.ts`; smoke manual no UAT |
| R7 | `__tests__/integration/api/clinics.test.ts` (bloco "short link clicks"); `__tests__/unit/components/short-link-panel.test.tsx` |
| R8 | `__tests__/integration/api/public-profile.test.ts` (cartão e folha com e sem domínio); smoke manual do compartilhar e da landing (T13) |
