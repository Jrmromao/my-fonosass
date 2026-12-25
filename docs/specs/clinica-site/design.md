# Desenho — Site da clínica (personalização da página /@<handle>)

- Status: in progress (aprovada pelo dono em 2026-12-25)
- Requisitos: [`./requirements.md`](./requirements.md)
- Atualizado: 2026-12-25
- Autor: OpenCode (rascunho preparado com o agente, para revisão do João)

## Contexto e restrições

- Base no branch `uat`: `docs/specs/clinicas` já entregou `Clinic`, `ClinicPanel`,
  `ClinicPublicPage`, `lib/clinics/{schema,options,service,ownerView,access,routeGuard}.ts`,
  rotas de logo (`app/api/painel/clinica/logo/route.ts`,
  `app/api/clinicas/logo/[handle]/route.ts`) e `revalidateClinicPages`.
- Stack: Next.js 15.5 (App Router), Prisma/Postgres, Clerk, S3 privado
  (`lib/files/s3Client.ts`), `sharp` via `lib/public-profile/photo.ts`
  (`processPhoto`, `photoProblem`, `PHOTO_MAX_BYTES`, `PHOTO_TYPES`),
  `apiOk`/`apiError`, `logger`, Zod `.strict()`, flags `isClinicsEnabled()`
  (exige `isPublicProfileEnabled()`).
- Regra única de visibilidade: `visibleClinicWhere()` (`lib/clinics/access.ts`).
- `ClinicPublicPage.tsx` usa tokens neutros e `coral-700` no anel de foco; o
  botão de WhatsApp é verde da marca (`whatsapp-700`, DESIGN_SYSTEM.md).
- `clinicJsonLd` já existe em `ClinicPublicPage.tsx` (`MedicalClinic`).
- Migrações só por `yarn prisma migrate dev`; esta feature só **adiciona**
  enum e colunas com default nulo/vazio (expand/contract).
- Decisão do dono (2026-12-25): a personalização já era necessária para a
  página da clínica (`almq.link/@talkfono`); vender como "o site da clínica"
  dentro da assinatura, com identidade visual própria, capa e atendimentos,
  sem virar construtor de páginas. Cobrança fica para a spec do plano de
  clínica.

## Decisões

### D1 — Temas curados em lista fechada, tokens em variáveis CSS

- **Decisão:** enum `ClinicTheme` com 6 temas; `lib/clinics/themes.ts`
  (client-safe) mapeia cada tema para `{ label, primary, primaryHover,
  onPrimary, soft, ring }`. A página pública envolve o conteúdo num wrapper
  que define as variáveis CSS do tema (`--clinic-primary`,
  `--clinic-primary-hover`, `--clinic-on-primary`, `--clinic-soft`,
  `--clinic-ring`) a partir do enum; os pontos de destaque (faixa de topo,
  links/botões que não são WhatsApp, anel de foco, títulos de seção) consomem
  as variáveis. O tema `PADRAO` usa os valores atuais (`coral-700`/`coral-800`/
  `coral-50`/`coral-100`).
- **Proposta de paletas** (pares conferidos por teste de contraste WCAG AA):

  | Tema | primary (texto branco) | hover | soft (fundo) | onPrimary |
  | --- | --- | --- | --- | --- |
  | `PADRAO` | coral-700 (4,9:1) | coral-800 | coral-50 | branco |
  | `OCEANO` | `#0369a1` (5,9:1) | `#075985` | `#f0f9ff` | branco |
  | `ESMERALDA` | `#047857` (5,5:1) | `#065f46` | `#ecfdf5` | branco |
  | `AMETISTA` | `#6d28d9` (7,0:1) | `#5b21b6` | `#f5f3ff` | branco |
  | `TERRA` | `#9a3412` (7,3:1) | `#7c2d12` | `#fff7ed` | branco |
  | `GRAFITE` | `#334155` (10,3:1) | `#1e293b` | `#f1f5f9` | branco |

- **Motivo:** a responsável ganha identidade visual de verdade sem cor livre
  (que gera páginas ilegíveis/off-brand); uma lista fechada é testável,
  barata e mantém a marca e a acessibilidade sob controle. O `@`/card e o
  restante da página continuam idênticos.
- **Alternativas:** color picker com validação de contraste (mais estados,
  combinações e suporte); CSS customizado (injection e risco de marca);
  biblioteca de temas (peso desnecessário).
- **Consequências:** tema novo exige entrada no enum, na tabela e no teste de
  contraste; o tema afeta só `ClinicPublicPage` (e a amostra no painel).

### D2 — Capa própria, processada e privada (espelha a logo)

- **Decisão:** campo `coverKey` em `Clinic`; chave
  `clinics/<clinicId>/cover-<uuid>.webp`; novo `processCover(bytes)` em
  `lib/public-profile/photo.ts` (ou `lib/clinics/cover.ts` reutilizando o
  sharp) que redimensiona para 1600×600 WebP corte `cover` com
  `position: 'attention'`, rotaciona por EXIF e remove metadados; limites e
  tipos reaproveitam `PHOTO_MAX_BYTES`/`PHOTO_TYPES`/`photoProblem`. Rotas
  espelham a logo:
  - `app/api/painel/clinica/capa/route.ts` — `GET` (preview privado do painel),
    `POST` (multipart `cover`, substitui e apaga o objeto antigo best-effort),
    `DELETE` (remove capa);
  - `app/api/clinicas/capa/[handle]/route.ts` — `GET` público, só clínica
    visível e com flag ligada, WebP com `Cache-Control: public, max-age=300,
    s-maxage=600` e `nosniff`, `404` nos demais casos.
  URL pública `coverPath(handle, coverKey)` = `/api/clinicas/capa/<handle>?v=<uuid curto>`
  para cache-busting (mesma ideia de `photoPath`).
- **Motivo:** reaproveita o pipeline de imagem, S3 privado e cache da logo; a
  capa não vaza para clínica fora do ar; zero dependência nova.
- **Alternativas:** bucket público (vaza e custa mais controle); capa igual à
  logo (não dá o "site" visual); capa sem processar (EXIF/PII e imagens
  gigantes).
- **Consequências:** 2 rotas novas (painel + pública), 1 campo e 1 função de
  processamento; o objeto antigo no S3 é removido best-effort (órfão eventual é
  aceitável, como na logo).

### D3 — Atendimentos por catálogo fechado, desacoplado do enum de fono

- **Decisão:** catálogo client-safe `CLINIC_SERVICES` em
  `lib/clinics/services.ts` (id + rótulo em pt-BR; hoje os ids/rótulos das 10
  áreas de `SPECIALTIES`) e campo `services String[] @default([])` em
  `Clinic`, validado por Zod (`z.array(z.enum(CLINIC_SERVICE_IDS)).max(10)`,
  sem repetidos). O painel mostra checkboxes com os rótulos do catálogo; a
  página mostra a seção "Atendimentos" quando o array não está vazio.
- **Motivo:** lista fechada já revisada no perfil, sem texto livre e sem
  flanco para promessas fora do CFFa — mas desacoplada do enum
  `ProfileSpecialty` (fono). Guardar ids em `String[]` e o catálogo em código
  permite outras práticas (psicologia, fisioterapia etc.) estendendo o
  catálogo sem migrar enum do banco.
- **Alternativas:** `ProfileSpecialty[]` direto em `Clinic` (amarra a clínica
  ao vocabulário de fono); texto livre (moderação e CFFa; adiado); tabela de
  serviços com preços (fora de escopo).
- **Consequências:** a integridade de "id conhecido" fica no Zod/serviço, não
  no banco; não há serviços fora das 10 áreas na v1; JSON-LD e busca por
  cidade não mudam.

### D4 — Persistência pela rota existente do painel

- **Decisão:** `clinicInputSchema` (`.strict()`) ganha `theme:
  z.enum(CLINIC_THEMES).default('PADRAO')` (Zod 4: `nativeEnum` está
  obsoleto) e `services` (acima, default `[]`); o `PUT /api/painel/clinica`
  existente grava os dois via `saveClinic`; `toClinicOwnerView` e `PublicClinicView` passam a expor
  `theme`, `services` e `coverUrl`. Capa fica nas rotas próprias (D2) e
  atualiza `coverUrl` na visão do dono (como a logo).
- **Motivo:** um único save de formulário para os campos de texto + tema +
  atendimentos; defaults garantem compatibilidade com clientes/testes antigos
  que não enviam os campos; `.strict()` continua rejeitando campos extras.
- **Alternativas:** rota separada `PUT /api/painel/clinica/aparencia` (mais
  uma rota e dois formulários); gravar tema/atendimentos junto da capa
  (multipart misturado, pior).
- **Consequências:** `PUBLIC_CLINIC_SELECT` e os testes de `clinicas` ganham
  campos novos; `revalidateClinicPages` já é chamado no save e passa a
  revalidar também após capa.

### D5 — Aparência não passa por aprovação; nome/CNPJ/endereço continuam

- **Decisão:** alterações de `theme`, `services`, logo e capa **não** ligam
  `needsReview` nem mudam `status`; a regra existente que marca `needsReview`
  para nome, CNPJ ou endereço em clínica aprovada fica intacta. Toda alteração
  visual chama `revalidateClinicPages` (página da clínica + busca da cidade).
  Moderação continua sendo a suspensão pelo admin (`clinicas`, D3/D5).
- **Motivo:** personalização visual não muda a identidade jurídica da clínica;
  exigir nova aprovação a cada cor/logo tornaria a venda inviável.
- **Alternativas:** re-aprovar tudo (atrito); não revalidar (mudança não
  aparece).
- **Consequências:** risco de capa imprópria mitigado por suspensão posterior
  (Q3); testes devem garantir que `needsReview` não é afetado pelos campos
  visuais.

### D6 — SEO e JSON-LD inalterados

- **Decisão:** `clinicJsonLd` continua usando a logo como `logo`; a capa não
  entra no JSON-LD e é renderizada como elemento decorativo (`alt=""`,
  `aria-hidden` no contêiner quando for só fundo). Título, descrição,
  canonical e sitemap seguem os de `clinicas`.
- **Motivo:** evita mudar indexação que já funciona e não mistura marca com
  conteúdo estruturado.
- **Consequências:** nenhum teste de SEO precisa mudar além de passar a
  renderizar campos novos.

### D7 — UI: seletor com amostra e página temática

- **Decisão:**
  - **Painel `/painel/clinica`** — seção "Aparência" no `ClinicPanel`:
    `fieldset`/`legend` "Tema" com opções de rádio em cartões (amostra de
    `primary`/`soft` + nome; seleção com anel do tema; não depende só de
    cor); cartão "Imagem de capa" (pré-visualização, "Enviar capa"/"Trocar
    capa"/"Remover capa", texto "imagem horizontal, ex.: 1600×600"); campo
    "Atendimentos" com checkboxes dos 10 rótulos; link "Ver página" para
    `/@<handle>` quando a clínica estiver visível.
  - **Página pública `/@<handle>`** — wrapper com as variáveis do tema; faixa
    de topo tingida com `soft`; banner de capa (proporção ~8:3, `object-cover`,
    largura total) acima do cabeçalho quando houver; seção "Atendimentos"
    entre a apresentação e a equipe (oculta se vazia); botões/links que não
    são WhatsApp usam `primary`/`primaryHover`; anel de foco usa `ring`.
    O botão "Falar no WhatsApp" permanece `whatsapp-700`/`whatsapp-800`.
- **Motivo:** a responsável vê o efeito antes de salvar (amostra) e não
  precisa de um construtor; a página ganha cara própria com pouco código.
- **Alternativas:** rota de prévia da página inteira para clínica não
  publicada (mais uma rota e montagem de dado sem equipe; adiado — ver "Ver
  página" quando visível e amostra do tema no painel).
- **Consequências:** `ClinicPublicPage.tsx` e `ClinicPanel.tsx` crescem;
  componentes novos devem ficar testáveis sem Clerk/S3 (props puras).

### D8 — Página com cara de site próprio: cabeçalho da clínica e abas

- **Decisão (dono, 2026-12-25):** a página `/@<handle>` deixa de usar o menu
  do Almanaque e passa a ter:
  - **cabeçalho fixo da clínica** (logo ou inicial, nome, abas e botão
    WhatsApp);
  - **abas como âncoras na mesma URL** (Início · Atendimentos · Equipe ·
    Contato), só para seções com conteúdo, com a seção visível destacada
    (`aria-current`) ao rolar; funcionam sem JavaScript;
  - **hero sobre a capa** (véu escuro de uma cor só para o texto branco ficar
    legível) ou sobre a cor `soft` do tema quando não há capa, com logo, nome,
    cidade e os botões "Falar no WhatsApp" e "Como chegar";
  - **cartões da equipe** maiores (foto, nome, CRFa, até 3 áreas, "Ver
    perfil") e seção **"Contato e endereço"** com endereço, horário, telefone,
    redes, WhatsApp, "Como chegar" e compartilhar;
  - **rodapé pequeno** da clínica com "Página criada com Almanaque da Fala",
    link para a página da cidade e Privacidade.
- **Motivo:** a clínica precisa sentir que a página é dela para isso virar
  produto vendável ("o site da clínica"), sem virar construtor de páginas.
- **Alternativas:** subpáginas `/@<handle>/equipe` etc. (mais rotas, sitemap
  e regras de link curto, e páginas mais finas para o Google; descartado);
  manter o menu do Almanaque (a página parece do Almanaque, não da clínica).
- **Consequências:** tudo continua numa URL (SEO, link curto e QR iguais);
  JSON-LD, canonical e sitemap inalterados; a prévia usa o mesmo layout. O
  layout completo pode virar o nível pago na spec do plano de clínica; por
  ora vale para todas.

### D9 — Equipe em popup, atendimentos explicados, topo com público-alvo

- **Decisão:** (1) o card da equipe abre um popup na página da clínica, sem
  link para `/@<profissional>`; o botão do popup abre o WhatsApp da clínica
  citando a profissional. (2) `Clinic.ageGroups` (`String[]`, ids de
  `AGE_GROUPS`, migração `clinic_age_groups`, só adição), sem nova aprovação.
  (3) A descrição de cada atendimento é um texto fixo em
  `lib/clinics/services.ts`, não um campo livre. (4) A capa vira a imagem de
  Open Graph; a logo aparece como logo (quadrada), não como foto de pessoa.
- **Motivo:** a clínica paga pela página; mandar o visitante para o perfil
  da profissional (com o WhatsApp dela e o layout do Almanaque) perdia o
  contato. Texto fixo evita propaganda fora das regras do CFFa e conteúdo
  ruim, e não pede migração.
- **Alternativas:** manter o link para o perfil (perde contato); página por
  profissional dentro da clínica (`/@clinica/equipe/ana`, já descartada em
  D8); descrição livre por atendimento (risco CFFa, mais moderação).
- **Consequências:** o perfil da profissional recebe menos visitas vindas da
  clínica; continua achável pela busca por cidade e pelo "Atende em".

## Modelo de dados

```prisma
enum ClinicTheme {
  PADRAO
  OCEANO
  ESMERALDA
  AMETISTA
  TERRA
  GRAFITE
}

model Clinic {
  // ... campos atuais (handle, name, cnpj, endereço, contato, bio, logoKey, ...)
  theme    ClinicTheme @default(PADRAO)
  /// Ids do catálogo CLINIC_SERVICES (lib/clinics/services.ts).
  services String[]    @default([])
  /// S3 key da imagem de capa (clinics/<clinicId>/cover-<uuid>.webp)
  coverKey String?
}
```

Migração: `yarn prisma migrate dev --name add_clinic_site_customization`
(enum + 3 colunas com default/nulo; só adições).

## API

| Método | Rota | Auth | Entrada | Resposta |
| --- | --- | --- | --- | --- |
| `PUT` | `/api/painel/clinica` (existente) | responsável (`guardClinicRoute`) | corpo atual + `theme` (enum, default `PADRAO`) + `services` (ids do catálogo, máx. 10, sem repetidos) | clínica da responsável com `theme`, `services`, `coverUrl`; `400` inválido; `409` handle em uso |
| `GET` | `/api/painel/clinica/capa` | responsável | — | WebP da capa para o painel; `private, no-store`; `404` sem capa |
| `POST` | `/api/painel/clinica/capa` | responsável, CSRF, `fileUpload` | multipart `cover` (JPEG/PNG/WebP ≤ 5 MB) | `coverUrl`; `400` inválido; substitui e apaga a anterior best-effort |
| `DELETE` | `/api/painel/clinica/capa` | responsável, CSRF | — | remove a capa (S3 best-effort); `200` |
| `GET` | `/api/clinicas/capa/[handle]` | pública | — | WebP com cache público curto; `404` sem capa, clínica não visível ou flag desligada |

- Todas as rotas de API usam `apiOk`/`apiError`, Zod `.strict()` quando há
  corpo e nunca logam dados pessoais; as rotas do painel seguem o padrão das
  rotas de logo (`guardClinicRoute`, `rateLimitType: 'fileUpload'` no upload).
- `toClinicOwnerView` e `PublicClinicView` ganham `theme`, `services` e
  `coverUrl` (URL pública com `?v=` para o visitante; rota do painel para o
  dono ver mesmo antes de publicar).

## Interface

- **Painel `/painel/clinica` — seção "Aparência"** (entre os dados da clínica e
  a logo, ou logo após a logo):
  - Tema: 6 cartões de rádio com amostra de cor + nome; `fieldset`/`legend`;
    teclado e foco visível; salva junto do formulário.
  - Imagem de capa: pré-visualização 8:3, botões "Enviar capa"/"Trocar
    capa"/"Remover capa" (mesmo padrão do `LogoCard`), ajuda "Imagem
    horizontal, ex.: 1600×600".
  - Atendimentos: checkboxes com os rótulos de `SPECIALTIES`, `fieldset` com
    legenda; vazio = seção oculta na página.
  - "Ver página" (`/@<handle>`) quando a clínica estiver visível.
- **Página pública `/@<handle>`**:
  - banner de capa no topo (quando houver) e faixa de topo com o tom `soft`
    do tema; nada de espaço reservado sem capa;
  - seção "Atendimentos" (chips/rótulos) entre a apresentação e a equipe;
  - botões/links que não são WhatsApp e anel de foco com as cores do tema;
  - contraste AA, foco visível, textos pt-BR sem emojis; resto da página
    igual a `clinicas`.

## Segurança e LGPD

- Acesso do painel pelo `guardClinicRoute` (flag → auth/CSRF/rate limit →
  assinante); a clínica vem sempre do usuário autenticado, nunca do cliente.
- Tema é enum fechado; nenhum CSS/HTML/JS vindo da clínica é interpretado.
- Capa: mesmos limites e validação de tipo da logo; `sharp` remove EXIF e
  metadados; bucket S3 privado; rota pública só resolve clínica visível;
  suspensão da clínica derruba capa e página (`visibleClinicWhere`).
- LGPD: capa e atendimentos são conteúdo público da clínica sob o
  consentimento `CLINIC_PAGE` existente; nenhum dado pessoal novo; logs sem
  dados pessoais.
- Remoção de capa e troca apagam o objeto antigo no S3 best-effort; falha de
  remoção não impede a operação no banco (mesmo comportamento da logo).

## Migração e rollout

- Migração aditiva com defaults (`PADRAO`, `[]`, `NULL`); deploy pode ir antes
  de qualquer edição. Nenhuma flag nova: a seção aparece com
  `isClinicsEnabled()` (protótipo sem cobrança).
- Ordem: (1) merge + migração no `uat`; (2) smoke no UAT (escolher tema, enviar
  e remover capa, marcar atendimentos, ver `/@<handle>` e `almq.link/@<handle>`,
  despublicar clínica e conferir `404`); (3) produção com a flag de clínicas.
- Reverter: reverter o código deixa enum/colunas sem uso (expand/contract);
  `PADRAO` reproduz a página atual.

## Estratégia de testes

| Camada | O que cobre |
| --- | --- |
| Unitário | `themes.test.ts`: lista fechada e contraste AA de todos os pares (primária/branco, hover, texto sobre `soft`, anel 3:1); `photo.test.ts`: `processCover` gera WebP 1600×600 sem metadados; `schema.test.ts`: tema inválido, serviços repetidos, >10; `ClinicPublicPage.test.tsx`: tema aplicado (variáveis), capa renderizada/sem capa, "Atendimentos" e estado vazio, JSON-LD inalterado; `ClinicPanel.test.tsx`: seção Aparência (tema, capa, atendimentos, ver página), a11y |
| Integração (rotas) | `__tests__/integration/api/clinic-appearance.test.ts`: `PUT` salva tema/serviços, rejeita inválidos, não liga `needsReview` (e nome/CNPJ/endereço continuam ligando), `GET` expõe campos novos; `__tests__/integration/api/clinic-cover.test.ts`: `POST`/`GET`/`DELETE` do painel (401/403/400/413), rota pública só com clínica visível e flag ligada (404 fora) |
| Banco real (`test:db`) | Migração do zero + drift; clínica existente nasce com `PADRAO`/`services = []`/`coverKey NULL` |
| E2E | Manual no UAT (T8); opcional: painel → aparência → página pública |

## Evolução multi-vertical (fora de escopo)

A pesquisa também aponta clínicas pequenas de outras práticas (psicologia,
fisioterapia, nutrição, odontologia etc.) sem site próprio. O que já nasce
neutro e serve a qualquer prática sem mudança: o domínio curto e o formato
`/@<handle>` (`PublicHandle` já é um namespace genérico), os temas curados, a
capa, o QR e os cliques.

O que é específico de fono e vai precisar de configuração por vertical (não
de reescrita) quando um segundo nicho for validado: o catálogo de atendimentos
(`CLINIC_SERVICES`, já desacoplado em D3), o registro profissional (`CRFa` →
conselho da profissão: CFP, CREFITO, CRO, CFN...), as regras de publicidade de
cada conselho (hoje CFFa/Eliane), o `medicalSpecialty` do JSON-LD (hoje fixo
em `SpeechPathology`), rotas e copy com "fono" (`/fonoaudiologia`, textos),
o conteúdo da biblioteca e o preço.

Recomendação: não construir uma plataforma multi-vertical agora (YAGNI); só
manter essas peças isoladas em constantes/configuração desde já, para que o
segundo nicho seja configuração e não reescrita. O valor de venda do
mini-site (página no Google na cidade + equipe + link `@` + QR) é o mesmo em
qualquer prática.

## Alternativas consideradas

- **Color picker livre com validação de contraste** — mais estados, suporte e
  risco de página feia; lista fechada resolve 90% com 10% do custo.
- **Guardar CSS/variáveis como string no banco** — risco de injection e
  marca fora de controle; enum + tokens em código é seguro e testável.
- **Página builder com seções** — escopo de Wix; fora do produto.
- **Rota separada de prévia para clínica não publicada** — adiada; amostra de
  tema no painel + "Ver página" quando visível bastam na v1.
- **Cobrar por personalização (upsell)** — decisão de pacote fica para a spec
  do plano de clínica; a feature nasce ligada à flag de clínicas.

## Questões abertas

- Nenhuma de desenho. Q1–Q3 decididas pelo dono em 2026-12-25 (ver
  requisitos). Rótulos de "Atendimentos" ainda passam pela Eliane.
