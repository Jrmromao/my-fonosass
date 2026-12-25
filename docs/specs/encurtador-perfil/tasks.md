# Tarefas — Link curto do perfil público e da clínica

- Status: approved (aprovada pelo dono em 2026-12-25)
- Requisitos: [`./requirements.md`](./requirements.md)
- Desenho: [`./design.md`](./design.md)
- Atualizado: 2026-12-26 (T1–T12b implementadas no branch `uat`)

Legenda: `[ ]` aberta, `[~]` em andamento, `[x]` concluída.

## Fase 0 — preparação

- [~] T0 — Domínio `almq.link` registrado pelo dono (2026-12-25). Falta:
  adicionar ao projeto Vercel existente (produção e UAT), configurar DNS e
  definir `NEXT_PUBLIC_SHORT_DOMAIN` por ambiente (`almq.link` em produção,
  host próprio em UAT); confirmar que o branch de trabalho tem a base de
  clínicas do `uat` (`PublicHandle`, `visibleClinicWhere`,
  `isClinicsEnabled`); ligar os domínios de UAT ao branch `uat` (Git Branch =
  `uat`) — requisito: R2, R6 — evidência: domínio verificado na Vercel (não
  bloqueia T1–T12)
- [x] T0a — Q2 (QR da folha com link curto) e Q3 (30 dias) decididos pelo
  dono em 2026-12-25 — evidência: requisitos e desenho atualizados

## Fase 1 — dados

- [x] T1 — Modelo `PublicLinkClickDaily` (chave `handle` → `PublicHandle`)
  + relação `linkClicks` em `PublicHandle` + migração
  `add_public_link_clicks` (só adições; depende da migração de
  `PublicHandle` do branch `uat`) — requisito: R3 — evidência: `yarn test:db`
  (migrate deploy do zero + drift)
  — feito: `__tests__/integration/short-link.docker.test.ts` (migração `20261226100000_add_public_link_clicks`, aplicada do zero pelo `yarn test:db` com checagem de drift)

## Fase 2 — domínio e API

- [x] T2 — `lib/public-profile/shortLink.ts` (client-safe): `shortDomain`,
  `shortHandleUrl` (`https://<dominio>/@<handle>`), `isShortDomainHost`,
  `normalizeReferrerHost`, `isLikelyBot`, `saoPauloDay` + testes unitários —
  requisito: R1, R2, R3, R6 — evidência:
  `__tests__/unit/public-profile/shortLink.test.ts`
  — feito: `__tests__/unit/public-profile/shortLink.test.ts`
- [x] T3 — `middleware.ts`: identificar o host curto antes do Clerk;
  reescrever `/@<slug>` (segmento único) para `/s/<slug>`; responder
  `/robots.txt` e `404` para o resto (inclusive `/<handle>` sem `@`); ajustar
  o `matcher` para incluir `robots.txt` e `sitemap.xml` sem mudar o
  comportamento do domínio principal — requisito: R1, R2, R6 — evidência:
  `__tests__/integration/middleware-auth.test.ts` (novos casos)
  — feito: `__tests__/integration/middleware-auth.test.ts` (bloco "short domain"); `robots.txt` e `sitemap.xml` do domínio principal passam sem Clerk, como antes
- [x] T4 — `app/s/[slug]/route.ts`: conferir host curto,
  `isPublicProfileEnabled()`, `isValidHandle`, `resolveHandle` e a
  visibilidade do tipo (`visibleProfileWhere()` para perfil; `isClinicsEnabled()`
  + `visibleClinicWhere()` para clínica); `302` para `${SITE_URL}/@<handle>`
  com query + `Cache-Control: no-store` + `X-Robots-Tag`; `404`/`405`; `HEAD`
  sem contagem — requisito: R1, R2 — evidência:
  `__tests__/integration/short-link.test.ts` (perfil e clínica)
  — feito: `__tests__/integration/short-link.test.ts` (rota) + `short-link.docker.test.ts` (visibilidade de perfil e clínica)
- [x] T5 — Serviço de contagem (`recordHandleClick`, chamado em `after()`):
  exclui `HEAD` e robôs de prévia por nome, conta o navegador do Instagram,
  origem por `utm_source` → Referer normalizado → direto, limite de 30 por IP
  + handle em 10 minutos só para a contagem, dia em `America/Sao_Paulo`,
  upsert atômico por `handle` com retry em `P2002`, falha não bloqueia o
  redirect e loga sem dados pessoais — requisito: R3 — evidência:
  `__tests__/integration/short-link.test.ts` + `yarn test:db` (cascade)
  — feito: `__tests__/integration/short-link.test.ts` (contagem) + `short-link.docker.test.ts` (dia SP, corrida, cascade)
- [x] T6 — Serviço de agregação (`getHandleClickStats`) +
  `GET /api/painel/perfil-publico/cliques` com `guardProfileOwner` (30 dias,
  fuso SP, `apiOk({ total, porDia, origens })`, `noStore`); `shortUrl` em
  `toOwnerView` — requisito: R5 — evidência:
  `__tests__/integration/api/public-profile-clicks.test.ts` (401, 403, flag
  off 404, vazio, isolamento) + `public-profile.test.ts`
  — feito: `__tests__/integration/api/public-profile.test.ts` (bloco "short link")
- [x] T7 — `GET /api/painel/clinica/cliques` com `guardClinicRoute` (mesmo
  formato, só o handle da própria clínica, 404 com flag de clínicas
  desligada); `shortUrl` em `toClinicOwnerView` — requisito: R7 — evidência:
  `__tests__/integration/api/clinic-clicks.test.ts` + testes de clínicas do
  `shortUrl`
  — feito: `__tests__/integration/api/clinics.test.ts` (bloco "short link clicks")

## Fase 3 — interface

- [x] T8 — Componente compartilhado "Seu link": link curto `almq.link/@<handle>`,
  "Copiar link" (`aria-live`) e download do QR em PNG; fallback para o link
  completo sem domínio — requisito: R4, R7 — evidência:
  `__tests__/unit/components/public-profile-link.test.tsx`
  — feito: `__tests__/unit/components/short-link-panel.test.tsx` (`ShortLinkCard`)
- [x] T9 — Componente compartilhado "Cliques (últimos 30 dias)": total,
  barras diárias acessíveis, top 5 origens e estado vazio "Ainda não há
  cliques" — requisito: R5, R7 — evidência:
  `__tests__/unit/components/public-profile-stats.test.tsx`
  — feito: `__tests__/unit/components/short-link-panel.test.tsx` (`ClickStats`)
- [x] T10 — Ligar os blocos em `/painel/perfil-publico` e `/painel/clinica`
  (visível + domínio configurado; dados de `shortUrl` e do endpoint de cada
  painel) — requisito: R4, R5, R7 — evidência: testes dos componentes/páginas
  + verificação manual
  — feito: `PublicProfileForm` e `ClinicPanel` (mostram os blocos com perfil/clínica visível e domínio configurado); verificação manual no T13
- [x] T11 — Folha "Para a família" e cartão de visita: QR (e texto impresso
  do cartão, via `displayUrl`) usam o link curto quando configurado, com
  fallback para `profileUrl` — requisito: R4, R8 — evidência:
  `__tests__/unit/public-profile/familyPage.test.ts`,
  `__tests__/unit/public-profile/businessCard.test.ts` (com e sem domínio)
  — feito: `__tests__/integration/api/public-profile.test.ts` (cartão e folha com e sem domínio curto)
- [x] T11b — `ShareProfileButton` nas páginas públicas (perfil e clínica) e o
  texto de exemplo da landing (`PublicProfileTeaser`) usam o link curto quando
  configurado; links internos, sitemap, JSON-LD e canonical continuam no
  domínio principal — requisito: R8 — evidência: testes de
  `ShareProfileButton`/páginas públicas e da landing +
  `__tests__/integration/short-link.test.ts`
  — feito: `ShareProfileButton` em `app/fono/[slug]/page.tsx`, `ClinicPublicPage` e `ClinicPanel` usa `shortHandleUrl` com fallback; `PublicProfileTeaser` usa `shortDomain()`; canonical, JSON-LD e sitemap não mudaram
- [x] T12 — Estender testes de banco para o cascade de
  `PublicLinkClickDaily` na troca de handle e na exclusão de perfil, clínica
  e conta; exportação/exclusão de conta — requisito: R3 — evidência:
  `user-erasure.docker.test.ts`, `user-data-delete.test.ts`,
  `clinics.docker.test.ts`, `yarn test:db`
  — feito: `__tests__/integration/short-link.docker.test.ts` (bloco "cascades": troca de handle, exclusão de perfil, clínica e conta)
- [x] T12b — Aviso no painel (perfil e clínica) antes de salvar troca de
  handle: o link curto antigo para de funcionar e a contagem recomeça —
  requisito: R8 — evidência: testes dos componentes do painel
  — feito: aviso no campo de @ do `PublicProfileForm` e do `ClinicPanel`

## Fase 4 — entrega

- [ ] T13 — Smoke manual no UAT (publicar/despublicar perfil, aprovar e
  despublicar clínica, bot de preview, copiar link, QR, estatística, link com
  UTMs de campanha, compartilhar perfil/clínica, cartão de visita e folha
  impressos com o link curto) e depois em produção; atualizar status para
  `shipped`, linkar o PR e atualizar `docs/specs/README.md` — requisito:
  todos — evidência: PR + checklist manual

## Definição de concluída

- [ ] Todos os requisitos com evidência de teste
- [x] `yarn test` passando (151 suítes, 1461 testes em 2026-12-26)
- [x] `yarn build` compilando
- [x] `yarn test:db` passando (há mudança de schema)
- [ ] Status atualizado para `shipped` e PR linkado
