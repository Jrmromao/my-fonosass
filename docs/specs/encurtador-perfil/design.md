# Desenho — Link curto do perfil público e da clínica

- Status: approved (aprovada pelo dono em 2026-12-25)
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: 2026-12-25
- Autor: OpenCode (rascunho preparado com o agente, para revisão do João)

## Contexto e restrições

- Next.js 15.5 (App Router), Prisma/Postgres, Clerk no `middleware.ts`,
  `apiOk`/`apiError`, `logger`, Zod `.strict()`, flags
  `isPublicProfileEnabled()` e `isClinicsEnabled()` (`lib/features.ts`; a de
  clínicas exige a de perfil).
- **Espaço de nomes compartilhado** (`docs/specs/clinicas`, D2): tabela
  `PublicHandle(handle PK, kind, profileId?, clinicId?)` com
  `resolveHandle`/`claimHandle` em `lib/public-handle.ts`. Um handle é de um
  perfil (`PROFILE`) ou de uma clínica (`CLINIC`), nunca dos dois.
- Regras únicas de visibilidade: `visibleProfileWhere()` em
  `lib/public-profile/visibility.ts` e `visibleClinicWhere()` em
  `lib/clinics/access.ts`.
- URL canônica: `SITE_URL` + `profilePath(handle)` = `<site>/@<handle>`
  (`lib/public-profile/options.ts`, `lib/public-profile/ownerView.ts`); a página
  `app/fono/[slug]/page.tsx` já resolve perfil **ou** clínica pelo handle.
- Handle: `lib/public-profile/handle.ts` (3–30 caracteres, `a-z0-9._`,
  `RESERVED`). `qrcode` já é dependência (usado em
  `lib/public-profile/familyPage.ts`).
- Painéis protegidos: `guardProfileOwner` (`lib/public-profile/routeGuard.ts`)
  no perfil público e `guardClinicRoute` (`lib/clinics/routeGuard.ts`) na
  clínica; rotas `/api/painel/*` também exigem sessão no Clerk middleware.
- Migrações só por `yarn prisma migrate dev`; esta feature só **adiciona**
  tabela/relação (depois da migração de `PublicHandle`, que já existe no
  branch `uat`), então é compatível com o código em produção (expand/contract).
- Decisões do dono (2026-12-25): escopo é link curto + analytics para perfis e
  clínicas; domínio dedicado `almq.link` (registrado pelo dono; não subcaminho
  nem subdomínio); caminho curto no formato `/@<handle>` (ex.:
  `almq.link/@ana.souza`, `almq.link/@talkfono`), espelhando o site, para uso
  em bio e anúncios do Instagram (Meta Ads).

## Decisões

### D1 — O link curto reutiliza o handle (`@`), para perfil e clínica

- **Decisão:** `https://<NEXT_PUBLIC_SHORT_DOMAIN>/@<handle>` (ex.:
  `almq.link/@ana.souza` para perfil, `almq.link/@talkfono` para clínica),
  usando o mesmo `handle` de `PublicHandle` e o mesmo formato de caminho
  `profilePath(handle)` do site. No domínio curto, só o formato `/@<handle>`
  é aceito.
- **Motivo:** zero geração de código/colisão (a PK de `PublicHandle` garante o
  namespace único entre perfis e clínicas); legível e memorizável; o `@` faz o
  link soar como o perfil do Instagram (bio e anúncios) e espelha o caminho
  canônico do site; um único endereço curto para os dois tipos, sem regra
  nova de roteamento.
- **Alternativas:**
  - **Subdomínio de clínica** (`clinic.almanaquedafala.com.br` ou
    `talkfono.almanaquedafala.com.br`): exigiria domínio/wildcard na Vercel,
    certificado, roteamento por subdomínio no middleware e canonização da
    página da clínica (que já é `/@<handle>` no domínio principal) — dois
    endereços para o mesmo conteúdo e mais superfície de SEO. Descartado na
    v1; pode virar recurso pago de domínio próprio no futuro.
  - **Caminho por query string** (`?clinica=<handle>`): mistura identidade com
    parâmetros de campanha (UTMs são repassadas ao destino), é ruim de ditar,
    imprimir e colar em bio/anúncio; quebra o padrão `/@` já decidido em
    `clinicas`. Descartado.
  - **Código aleatório estilo Bitly** (perde legibilidade, exige tabela de
    códigos e tratamento de colisão) e **alias próprio por perfil/clínica**
    (mais uma superfície e mais um nome; adiado).
  - **Aceitar também `/<handle>` sem `@`** (misturaria handles com arquivos de
    controle e não é o formato pedido; descartado).
- **Consequências:** `almq.link/<handle>` sem `@` responde `404`; `/@<handle>`
  não colide com `/robots.txt` nem `/sitemap.xml`; o link antigo deixa de
  funcionar quando o handle muda — mesma regra do `/@<handle>` no site.

### D2 — Roteamento pelo `Host` no middleware para um route handler Node

- **Decisão:** `middleware.ts` passa a exportar um wrapper
  `(req, ev) => isShortDomainHost(host) ? shortDomainResponse(req) : clerk(req, ev)`,
  em que `clerk` é o `clerkMiddleware(...)` atual. A verificação não pode
  ficar dentro do callback do Clerk: ali o Clerk já rodou (sessão, cookies).
  Se o `Host` (normalizado) for `NEXT_PUBLIC_SHORT_DOMAIN`:
  - `GET`/`HEAD /@<segmento>` (um único segmento, sem barra extra) →
    `NextResponse.rewrite('/s/<segmento>')` (rota interna
    `app/s/[slug]/route.ts`, runtime Node);
  - `/robots.txt` → resposta `200 text/plain` com `Disallow: /`;
  - qualquer outro caminho (incluindo `/<handle>` sem `@`) → `404` direto do
    middleware.
  O handler `/s/[slug]` confere de novo o `Host` (404 em qualquer outro host)
  e faz a resolução do handle + contagem + `302`.
- **Motivo:** Prisma não roda no runtime edge do middleware; o route handler
  Node faz consulta e contagem em uma etapa. Ir antes do Clerk tira a
  autenticação e cookies do caminho quente. Um único projeto/deploy da Vercel.
- **Alternativas:** middleware em runtime Node com Prisma (depende do suporte
  do Clerk e acopla Prisma ao middleware); projeto Vercel separado (outro
  deploy, outro acesso ao banco); `app/[slug]` na raiz (colide com as rotas do
  site principal).
- **Consequências:** a rota interna `/s/[slug]` precisa recusar hosts que não
  sejam o domínio curto (teste); o `matcher` do middleware passa a incluir
  `robots.txt` e `sitemap.xml` (hoje excluídos) para que o domínio curto não
  sirva o `robots.txt`/`sitemap` do site; no domínio principal esses caminhos
  seguem iguais, apenas atravessam o middleware. `favicon.ico` continua
  excluído e é servido estático (inofensivo).

### D3 — Resolução pelo `PublicHandle` e regra de visibilidade de cada tipo

- **Decisão:** o handler resolve o dono do handle e aplica a regra do tipo:
  1. `isValidHandle(handle)` (senão `404`) e `isPublicProfileEnabled()` (a
     flag de perfil é a base dos dois tipos; sem ela, `404`);
  2. `resolveHandle(prisma, handle)` (`lib/public-handle.ts`) → `PROFILE` ou
     `CLINIC` (ou `null` → `404`);
  3. `PROFILE`: existe perfil com `id = profileId` satisfazendo
     `visibleProfileWhere()`;
     `CLINIC`: `isClinicsEnabled()` ligada e existe clínica com
     `id = clinicId` satisfazendo `visibleClinicWhere(now)`;
  4. qualquer falha → `404` uniforme;
  5. sucesso → `302` para `${SITE_URL}${profilePath(handle)}` (o
     `app/fono/[slug]/page.tsx` do site já mostra a página de perfil ou de
     clínica).
- **Motivo:** uma única fonte de "isso é público" por tipo (as mesmas funções
  das páginas e da busca); despublicar, bloquear, suspender, tirar a
  aprovação, trocar o handle ou vencer a assinatura esconde o link na hora,
  sem job. Nenhuma regra de visibilidade nova é criada.
- **Alternativas:** duplicar a regra em `PublicHandle` (duas verdades);
  consultar `PublicProfile.slug` e `Clinic.handle` direto (não pegaria a
  garantia de namespace único e repetiria lógica de resolução que
  `resolveHandle` já centraliza) — descartadas.
- **Consequências:** handle de clínica com a flag de clínicas desligada
  responde `404` (igual à página do site); sem cache nem sitemap no domínio
  curto; respostas com `Cache-Control: no-store`.

### D4 — Redirecionamento temporário, query preservada, sem open redirect

- **Decisão:** `302 Found` com
  `Location: ${SITE_URL}${profilePath(handle)}${search}` (ou seja,
  `https://www.almanaquedafala.com.br/@ana.souza` ou `/@talkfono` + query);
  `HEAD` espelha `GET` sem contar clique; a query string é repassada inteira
  (UTMs de campanha do Instagram inclusas); o destino é sempre derivado de
  `profilePath(handle)` e `SITE_URL`.
- **Motivo:** `301`/`308` ficariam em cache no navegador e quebrariam após
  despublicar; a query preserva a atribuição de campanhas e UTMs.
- **Alternativas:** `307` (preserva método, sem ganho para `GET`); `301`
  (cache permanente; descartado).
- **Consequências:** o domínio curto não é indexado; ainda assim recebe
  `X-Robots-Tag: noindex, nofollow` e `robots.txt` com `Disallow: /`. O
  crawler da Meta segue o `302` e usa as metatags OG da página de destino
  (perfil ou clínica).

### D5 — Analytics: agregado diário por handle e origem, sem PII

- **Decisão:** tabela `PublicLinkClickDaily` com `(handle, day, source,
  count)`:
  - `handle` referencia `PublicHandle.handle` (`onDelete: Cascade`), cobrindo
    perfil e clínica com a mesma estrutura;
  - `day` é `@db.Date` no fuso `America/Sao_Paulo` (helper `saoPauloDay`);
  - `source` é sempre não vazio: `''` = direto/desconhecido; senão o host do
    `Referer` normalizado (minúsculo, sem `www.`);
  - único em `(handle, day, source)`;
  - `source` vem de `utm_source` (sanitizado, até 40 caracteres) quando a
    query tiver; senão do host do `Referer`, com `l.instagram.com` →
    `instagram.com` e `lm.facebook.com` → `facebook.com`; senão `''`;
  - incremento por upsert (`update: { count: { increment: 1 } }`) executado
    com `after()` de `next/server`, depois de a resposta `302` sair: o clique
    não atrasa o visitante e uma falha não afeta o redirect. Em `P2002` de
    corrida, repetir o update uma vez; se ainda falhar, `logger` sem dados
    pessoais;
  - não contam: `HEAD` e os robôs de prévia por nome (`facebookexternalhit`,
    `Facebot`, `WhatsApp`, `TelegramBot`, `Slackbot`, `Discordbot`,
    `Twitterbot`, `LinkedInBot`, `Googlebot`, `bingbot`, `Applebot`).
    Contam os navegadores embutidos do Instagram/Facebook (`Instagram`,
    `FBAN`, `FBAV`), que são pessoas — teste obrigatório;
  - limite de contagem de 30 por IP + handle em 10 minutos (rate limiter
    existente, chave própria); acima disso o redirect continua e o clique não
    conta;
  - a exibição usa janela fixa de 30 dias.
- **Motivo:** responde "a divulgação está funcionando?" para perfil e clínica
  com poucas linhas e zero dado pessoal. `source` não nulo evita a armadilha
  de `NULL` distinto em índice único do Postgres. O dia em
  `America/Sao_Paulo` alinha o recorte com a usuária.
- **Alternativas:** eventos crus linha a linha com IP/UA como `BlogView`
  (mais PII, mais linhas, retenção; descartado); colunas `profileId`/`clinicId`
  separadas (dois nullables, índices únicos com `NULL` distinto e checagem de
  "exatamente um" — mais complexo que a chave `handle`); só um total
  (sem tendência nem origem; descartado).
- **Consequências:** sem visitantes únicos, dispositivo ou geografia na v1;
  cliques excluídos em cascata com `PublicHandle` (troca de handle apaga o
  histórico do handle antigo, coerente com o link mudar; o painel avisa antes
  de salvar a troca, R8), com a clínica e com a conta; não há série histórica
  anterior ao lançamento. `utm_source` permite separar bio, WhatsApp e
  campanhas sem guardar mais nada da query.

### D6 — Painéis e folha reutilizam o mesmo construtor de URL curta

- **Decisão:** helpers client-safe em `lib/public-profile/shortLink.ts`:
  `shortDomain()` (de `NEXT_PUBLIC_SHORT_DOMAIN`, normalizado e sem
  protocolo/barra), `shortHandleUrl(handle)` (`https://<dominio>/@<handle>`,
  ou `null` sem domínio), `isShortDomainHost(host)`, `normalizeReferrerHost`,
  `isLikelyBot(userAgent)`, `saoPauloDay(date)`. `toOwnerView` (perfil) e
  `toClinicOwnerView` (clínica) ganham `shortUrl: string | null`. Um único par
  de componentes de painel (bloco "Seu link" com copiar + QR e bloco "Cliques
  (últimos 30 dias)") é usado em `/painel/perfil-publico` e `/painel/clinica`.
  A folha "Para a família" recebe o link curto como destino do QR quando
  existir (fallback `profileUrl`). Download PNG com `qrcode` (já instalado);
  estatísticas sem biblioteca de gráfico (barras simples acessíveis).
- **Motivo:** uma definição de URL curta para painéis, folha e testes; zero
  dependência nova; os dois tipos compartilham UI e API de estatísticas.
- **Alternativas:** montar URL em cada tela (duplicação); biblioteca de
  gráfico (peso desnecessário para 30 pontos).
- **Consequências:** `familyPage.ts` muda de comportamento quando o domínio
  curto está ligado; `familyPage.test.ts` cobre os dois casos (Q2); componentes
  novos precisam aceitar dados de perfil e de clínica sem acoplar ao formulário.

### D7 — Configuração e ativação por ambiente

- **Decisão:** `NEXT_PUBLIC_SHORT_DOMAIN` (ex.: `almq.link`), lido no servidor
  e no cliente (não é segredo; segue o padrão de `NEXT_PUBLIC_APP_URL` e das
  flags). Sem valor → feature desligada: middleware não reconhece host curto,
  `shortHandleUrl()` retorna `null`, painéis e folha ficam como hoje. O
  redirect exige `isPublicProfileEnabled()` e, para `CLINIC`,
  `isClinicsEnabled()`. Definir em produção (`almq.link`) e UAT (ex.:
  `uat.almq.link`); previews ficam sem a variável. Adicionar o domínio ao
  projeto Vercel existente. Os dois domínios de UAT
  (`uat.almanaquedafala.com.br` e o host curto de UAT) DEVEM ficar ligados ao
  branch `uat` em Settings → Domains (Git Branch = `uat`), senão continuam
  servindo um build antigo depois de cada push.
- **Motivo:** ligar/desligar sem deploy de código; previews não colidem.
- **Alternativas:** flag booleana separada (mais uma variável para o mesmo
  efeito); domínio hardcoded (quebra UAT).
- **Consequências:** UAT precisa de host curto próprio ou a variável fica
  ausente; testes usam `Host` simulado.

### D8 — SEO e isolamento de caminhos

- **Decisão:** no domínio curto, `robots.txt` responde `Disallow: /`, as
  respostas (`302`/`404`) levam `X-Robots-Tag: noindex, nofollow`, e
  `/sitemap.xml` responde `404`. Só `/@<handle>` válido e visível redireciona;
  qualquer outro caminho é `404`. Como o caminho começa com `@`, não há
  colisão com arquivos de controle e a lista `RESERVED` de `handle.ts` não
  muda.
- **Motivo:** evita conteúdo duplicado/soft 404 no índice e mantém o domínio
  curto restrito ao redirecionamento.
- **Alternativas:** deixar o link curto indexável com canonical (não é o
  comportamento de encurtador e suja o índice); aceitar `/<handle>` sem `@`
  (reabre a colisão com arquivos de controle; descartado).
- **Consequências:** sem `sitemap.xml` no domínio curto; `favicon.ico` segue
  estático; nenhuma mudança em `handle.ts`.

### D9 — Onde o link curto aparece (e onde não aparece)

| Ponto no código | Hoje | Com o domínio curto |
| --- | --- | --- |
| `components/public-profile/PublicProfileForm.tsx` (bloco "Publicação") | mostra o `profileUrl` completo | mostra `shortUrl` + copiar + QR (R4) |
| `components/clinics/ClinicPanel.tsx` ("Ver página" + `ShareProfileButton`) | usa `clinic.clinicUrl` completo | link curto + copiar + QR (R7) |
| `ShareProfileButton` em `app/fono/[slug]/page.tsx` e `components/clinics/ClinicPublicPage.tsx` | compartilha `${SITE_URL}/@handle` | compartilha `shortHandleUrl(handle)` (R8) |
| `app/api/painel/perfil-publico/folha-familia/route.ts` + `lib/public-profile/familyPage.ts` | QR com `profileUrl`; rodapé cita o site | QR com `shortUrl` (R4) |
| `app/api/painel/perfil-publico/cartao/route.ts` + `lib/public-profile/businessCard.ts` | QR e texto impresso (`displayUrl`) com `profileUrl` | QR e texto impresso com `shortUrl` (R8) |
| `components/landing/PublicProfileTeaser.tsx` | benefício cita `almanaquedafala.com.br/@seu.nome` | cita `almq.link/@seu.nome` quando configurado (R8) |
| `app/fonoaudiologia/[uf]/[cidade]/page.tsx`, `app/fono/[slug]/page.tsx` (equipe clínica / "Atende em"), `components/clinics/MyClinics.tsx`, `components/dashboard/ClinicModerationPanel.tsx` | links internos `/@handle` | mantêm o domínio principal (sem hop extra) |
| `app/sitemap.xml/route.ts`, JSON-LD `Person`/`MedicalClinic`, `alternates.canonical`, OG `url`, `lib/public-profile/ownerView.ts` (`SITE_URL`) | canônicos no domínio principal | mantêm o domínio principal (o domínio curto é `noindex`) |
| `services/emailService.ts` (convites de clínica) | links de convite/painel; não cita a página | oportunidade futura: citar o link curto no convite ("veja a página da clínica") |

- **Motivo:** o link curto rende onde há compartilhamento ou impressão (marca,
  memória, QR mais leve); o domínio principal fica com SEO e navegação interna
  (sem redirect extra e sem canibalizar canonical).
- **Consequências:** `toOwnerView` e `toClinicOwnerView` já expõem `shortUrl`;
  o texto impresso do cartão passa a ser `almq.link/@handle`, mais curto e
  legível que `almanaquedafala.com.br/@handle`. O botão de compartilhar usa o
  link curto mesmo com quem está na página canônica.

## Modelo de dados

```prisma
model PublicHandle {
  // ... campos atuais (handle PK, kind, profileId?, clinicId?)
  linkClicks PublicLinkClickDaily[]
}

/// Cliques agregados do link curto por dia (America/Sao_Paulo) e origem.
/// Sem IP, user-agent ou cookie (LGPD): source = "" é direto/desconhecido.
/// Vale para handle de perfil e de clínica.
model PublicLinkClickDaily {
  id           String       @id @default(cuid())
  handle       String
  day          DateTime     @db.Date
  source       String       @default("")
  count        Int          @default(0)
  publicHandle PublicHandle @relation(fields: [handle], references: [handle], onDelete: Cascade)

  @@unique([handle, day, source])
  @@index([handle, day])
  @@map("public_link_click_daily")
}
```

Migração: `yarn prisma migrate dev --name add_public_link_clicks` (só adiciona
tabela, FK, índices e a relação; sem alteração destrutiva). Depende da
migração de `PublicHandle`, que já existe no branch `uat`.

## API

| Método | Rota | Auth | Entrada | Resposta |
| --- | --- | --- | --- | --- |
| `GET`/`HEAD` | `https://<NEXT_PUBLIC_SHORT_DOMAIN>/@<handle>` (rewrite interno para `/s/[slug]`) | pública | `handle` válido + query opcional | `302` para `${SITE_URL}/@<handle>` (+ query); `404` handle inválido/inexistente/não visível (perfil ou clínica), flag do tipo desligada, host errado ou caminho sem `@`; `405` outro método; `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow` |
| `GET`/`HEAD` | `https://<NEXT_PUBLIC_SHORT_DOMAIN>/robots.txt` | pública | — | `200 text/plain` com `Disallow: /` e `X-Robots-Tag: noindex, nofollow` |
| `GET` | `/api/painel/perfil-publico/cliques` | assinante (`guardProfileOwner`) | — | `apiOk({ total, porDia: [{ dia, cliques }], origens: [{ origem, cliques }] })`; 30 dias, só o handle do próprio perfil; `noStore` |
| `GET` | `/api/painel/clinica/cliques` | responsável (`guardClinicRoute`) | — | mesmo formato; 30 dias, só o handle da própria clínica; `404` com a flag de clínicas desligada; `noStore` |
| `GET` | `/api/painel/perfil-publico` e `/api/painel/clinica` (existentes) | assinante | — | as visões do dono (`toOwnerView`, `toClinicOwnerView`) ganham `shortUrl: string \| null` |

- Todas as rotas de API usam `apiOk`/`apiError` (`noStore: true`), Zod
  `.strict()` quando houver corpo/query e nunca logam dados pessoais.
- O redirect não é API JSON: responde `302`/`404`/`405` com headers próprios
  (`Location`, `Cache-Control: no-store`, `X-Robots-Tag`), sem corpo JSON.
- O agregado dos dois endpoints é o mesmo serviço
  (`getHandleClickStats(handle, now)`), com o handle vindo do vínculo do
  usuário autenticado — nunca do cliente.

## Interface

- **Painel `/painel/perfil-publico`** (estende o formulário atual, exibido
  quando `view.visible` e domínio curto configurado):
  - "Seu link": link curto `almq.link/@<handle>` selecionável, botão "Copiar
    link" com feedback `aria-live` "Link copiado!", botão "Baixar QR code"
    (PNG gerado com `qrcode`); sem domínio configurado, mantém o link completo
    atual.
  - "Cliques (últimos 30 dias)": total, barras diárias acessíveis (30 dias,
    somente dias com clique ou todos com rótulo), top 5 origens com rótulo
    amigável (`Direto` para `''`) e estado vazio "Ainda não há cliques".
- **Painel `/painel/clinica`**: os mesmos blocos "Seu link" e "Cliques
  (últimos 30 dias)" para o handle da clínica, com os mesmos componentes,
  exibidos quando a clínica estiver visível e o domínio curto configurado.
- Textos em pt-BR, sem emojis, componentes e tokens do `DESIGN_SYSTEM.md`;
  botões com `type="button"`, foco visível e rótulos ARIA.
- **Folha "Para a família"**: QR aponta para o link curto quando configurado;
  o texto impresso continua com o link completo legível (fallback).

## Segurança e LGPD

- Autorização no servidor pelos guards existentes (`guardProfileOwner` e
  `guardClinicRoute`: flag → SecurityMiddleware com auth/CSRF/rate limit →
  vínculo do usuário); a query usa o handle do perfil/clínica do usuário
  autenticado — nunca um handle vindo do cliente.
- Nenhum dado pessoal no analytics: sem IP, user-agent, cookie ou
  identificador; origem só como host do `Referer`; user-agent usado só em
  memória para descartar bots.
- Sem open redirect: destino sempre `${SITE_URL}${profilePath(handle)}`;
  `handle` validado por `isValidHandle` antes da consulta; `404` uniforme para
  inexistente, não visível, flag desligada e host errado.
- Domínio curto sem sessão/cookie; não expõe `/api`, `/painel` nem o
  `sitemap.xml` do site.
- Exclusão em cascata com `PublicHandle`/`PublicProfile`/`Clinic`/`User`;
  estender os testes de exclusão/exportação de conta para a nova tabela.
- Logs: falha de contagem registra só o erro técnico e o handle (nome público,
  não pessoal), sem headers da requisição.

## Migração e rollout

- Migração aditiva, aplicada sobre o branch `uat` (ou após integrá-lo ao
  branch da feature), pois depende de `PublicHandle`; o deploy pode ir antes
  de configurar o domínio.
- Ordem: (1) merge + migração; (2) adicionar `almq.link` ao projeto Vercel e o
  DNS, definir `NEXT_PUBLIC_SHORT_DOMAIN` em produção (`almq.link`) e UAT
  (host próprio); (3) smoke manual no UAT (publicar/despublicar perfil,
  aprovar/despublicar clínica, bot de preview, copiar link, QR, estatística);
  (4) ligar em produção. Anúncios pagos da Meta ficam para quando houver
  campanha (decisão do dono, 2026-12-25).
- Reverter: remover `NEXT_PUBLIC_SHORT_DOMAIN` (novo build) desliga o domínio
  curto, o link nos painéis e o QR curto; a tabela aditiva pode permanecer,
  sem cleanup destrutivo.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | `lib/public-profile/shortLink.ts` (host, URL `/@<handle>`, Referer, bots, dia SP); `familyPage.test.ts` e `businessCard.test.ts` (QR/ texto com e sem domínio); componentes compartilhados do painel (copiar, QR, estatísticas, estado vazio) e `ShareProfileButton`/landing com link curto |
| Integração (rotas) | `__tests__/integration/short-link.test.ts`: `302` + `Location` + query para perfil e para clínica, `404` (perfil não publicado, bloqueado, assinatura vencida; clínica não aprovada, suspensa, despublicada, responsável sem assinatura; flag do tipo desligada; handle inválido/inexistente; `/<handle>` sem `@`), `405`, `HEAD` sem clique, headers `no-store`/`X-Robots-Tag`, host errado `404`, bot de preview não conta, falha de contagem não bloqueia; `__tests__/integration/middleware-auth.test.ts`: rewrite só no host curto e só para `/@<handle>`, Clerk não chamado no domínio curto, `/robots.txt`, `/sitemap.xml` e rotas do site no domínio principal seguem iguais; `__tests__/integration/api/public-profile-clicks.test.ts`: `401`, `403`, flag off `404`, estado vazio, recorte de 30 dias, isolamento entre perfis e entre perfil/clínica; `__tests__/integration/api/clinic-clicks.test.ts`: mesmos casos para `guardClinicRoute`; testes de `public-profile` e `clinicas` com `shortUrl` |
| Banco real (`test:db`) | Migração do zero + drift check; cascade de `PublicLinkClickDaily` na troca de handle e na exclusão de perfil, clínica e conta (`public-profile.docker.test.ts`, `clinics.docker.test.ts`, `user-erasure.docker.test.ts`) |
| E2E | Manual no UAT (T13); opcional em `__tests__/e2e`: painel → copiar link → abrir `/@<handle>` no domínio curto → página de perfil/clínica |

## Alternativas consideradas

- **Subdomínio de clínica (`clinic.almanaquedafala.com.br`) ou subdomínio
  por clínica** — descartado na v1 (D1): mais infraestrutura de domínio e
  certificado, página da clínica já canônica em `/@<handle>`, risco de
  conteúdo duplicado. Pode ser recurso futuro de domínio próprio para
  clínicas.
- **Caminho por query string (`?clinica=<handle>`)** — descartado (D1): não
  serve para bio/QR, mistura identidade com UTMs e quebra o padrão `/@`.
- **Subcaminho no domínio principal (`/r/<codigo>`) ou subdomínio `go.`** —
  descartados pelo dono em favor de domínio dedicado (marca própria,
  memorável).
- **Serviço de terceiros (Bitly e similares)** — custo/limite por link,
  dados fora do produto e sem integração com o painel/QR nativo.
- **Tabela genérica `ShortLink` para qualquer URL** — fora de âmbito nesta
  v1 (o caso de uso é perfil e clínica; reutilizar o handle elimina códigos).
- **Prisma direto no middleware** — runtime edge não suporta; rota Node é
  mais simples e testável.
- **Analytics em ferramenta externa** — não aparece nos painéis nem respeita
  a regra de zero PII do produto.

## Questões abertas

- Nenhuma. Q2 (QR da folha com link curto e fallback) e Q3 (30 dias) foram
  decididas pelo dono em 2026-12-25.
