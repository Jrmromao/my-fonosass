# Requisitos — Site da clínica (personalização da página /@<handle>)

- Status: in progress (aprovada pelo dono em 2026-12-25)
- Dono: João
- Revisão clínica: Eliane (rótulos de "Atendimentos" e publicidade conforme o CFFa)
- Atualizado: 2026-12-25
- Spec: `docs/specs/clinica-site/`
- Depende de: [`clinicas`](../clinicas/requirements.md). Usa o link curto de
  [`encurtador-perfil`](../encurtador-perfil/requirements.md) quando existir,
  mas não depende dele: as duas specs podem ser feitas em qualquer ordem.
- PR/issue: —

## Contexto

Pesquisa de mercado: muitas clínicas pequenas de fonoaudiologia não têm site
próprio (ou só têm Instagram). A página pública da clínica
(`/@<handle>`, `docs/specs/clinicas`) já entrega logo, nome, endereço com
"Como chegar", horário, WhatsApp, telefone, Instagram, site, apresentação,
equipe, JSON-LD, sitemap e presença na busca da cidade; o link curto
`almq.link/@<handle>` (`encurtador-perfil`) dá o endereço para bio, anúncios e
QR code.

Falta o que faz a página parecer **o site da clínica**: identidade visual
escolhida pela responsável, uma imagem de capa e a lista de atendimentos.
Esta feature adiciona essa personalização no painel da clínica, sem virar
construtor de páginas. A cobrança (plano de clínica) é spec separada; no
protótipo fica sem cobrança, como o restante de `clinicas`.

## Usuário-alvo

- **Responsável pela clínica** (assinante ativa, `guardClinicRoute`): escolhe
  tema, envia capa, marca atendimentos e divulga o link.
- **Visitante** (pais e responsáveis, sem login): vê a página personalizada.
- **Admin** (`role = ADMIN`): moderação continua pela suspensão da clínica
  (`clinicas`, D3); não há fila nova de aprovação para tema, capa ou
  atendimentos.
- Sem dados pessoais nesta spec; `talkfono` é exemplo fictício.

## Requisitos

### R1 — Tema visual com paletas curadas

**História:** como responsável, quero escolher uma paleta de cores para a
página parecer com a minha clínica.

**Critérios (EARS):**

- QUANDO a responsável escolher um tema disponível e salvar, a página pública
  `/@<handle>` DEVE aplicar os tokens do tema (cor primária em botões e links
  que não sejam o botão de WhatsApp, anel de foco, fundo suave e faixa de
  topo).
- O tema DEVE ser uma lista fechada (`ClinicTheme`), com as paletas definidas
  em um único lugar e contraste mínimo de WCAG AA (4,5:1 para texto sobre a
  cor primária e sobre o fundo suave; 3:1 para o anel de foco).
- O sistema NÃO DEVE aceitar cor livre, fonte, CSS ou HTML vindos da clínica.
- O tema `PADRAO` DEVE manter a aparência atual da página; clínicas existentes
  começam nele.
- O tema DEVE valer somente na página pública da clínica e nos componentes
  dela; o painel, o site e as páginas de perfil NÃO DEVEM mudar.
- O botão "Falar no WhatsApp" DEVE continuar verde da marca WhatsApp
  (`DESIGN_SYSTEM.md`), independentemente do tema.

### R2 — Imagem de capa

**História:** como responsável, quero enviar uma imagem de capa para a página
ter a cara da clínica.

**Critérios (EARS):**

- QUANDO a responsável enviar uma imagem JPEG, PNG ou WebP de até 5 MB, o
  sistema DEVE processá-la (redimensionar para a capa, rotacionar conforme
  EXIF, remover metadados, converter para WebP) e guardá-la em chave privada
  própria (`clinics/<clinicId>/cover-<uuid>.webp`).
- A capa DEVE aparecer no topo da página pública quando a clínica estiver
  visível; o sistema DEVE servi-la por rota pública
  (`/api/clinicas/capa/[handle]`) somente para clínica visível, e responder
  `404` nos demais casos (clínica não visível, sem capa ou flag desligada).
- A responsável DEVE poder enviar, trocar e remover a capa; a troca DEVE
  substituir o arquivo anterior e o painel DEVE exibir a capa atual.
- QUANDO não houver capa, a página DEVE manter o topo atual, sem espaço vazio
  ou imagem quebrada.
- A capa DEVE ser tratada como imagem decorativa (`alt=""`) e NÃO DEVE
  substituir a logo no JSON-LD `MedicalClinic` nem mudar título, descrição,
  canonical ou sitemap.

### R3 — Atendimentos

**História:** como responsável, quero listar os atendimentos da clínica para os
pais verem o que é oferecido.

**Critérios (EARS):**

- QUANDO a responsável marcar um ou mais atendimentos do catálogo fechado
  (`CLINIC_SERVICES` em `lib/clinics/services.ts`; hoje as mesmas áreas e
  rótulos de `SPECIALTIES`), a página pública DEVE mostrar a seção
  "Atendimentos" com os rótulos em pt-BR.
- QUANDO nenhum atendimento estiver marcado, a seção NÃO DEVE aparecer.
- O sistema NÃO DEVE aceitar texto livre, repetidos ou mais de 10 atendimentos
  na v1; os rótulos só mudam com revisão do CFFa/Eliane.
- Os atendimentos NÃO DEVEM alterar o JSON-LD, o sitemap nem a busca da cidade
  nesta versão.

### R4 — Edição no painel, prévia e publicação

**História:** como responsável, quero editar tema, capa e atendimentos no
painel e ver como ficou antes de divulgar.

**Critérios (EARS):**

- O painel `/painel/clinica` DEVE ter a seção "Aparência" com: seletor de tema
  (amostra da paleta + nome), cartão de capa (enviar, trocar, remover) e
  seleção de atendimentos.
- QUANDO a responsável salvar tema ou atendimentos, ou alterar a capa, a
  página pública visível DEVE refletir a mudança na requisição seguinte
  (revalidação das páginas da clínica e da cidade), SEM exigir nova aprovação
  e SEM ligar `needsReview`.
- A regra existente de `needsReview` para mudança de nome, CNPJ ou endereço em
  clínica aprovada DEVE continuar igual.
- QUANDO a clínica estiver visível, o painel DEVE exibir o link "Ver página";
  a prévia visual é a amostra do tema no seletor e a própria página quando
  visível (não há rota separada de prévia na v1).
- As opções de personalização DEVEM respeitar as mesmas regras de acesso do
  painel da clínica (`guardClinicRoute`: flag de clínicas ligada, sessão e
  assinatura; `401`, `403` e `404` como nas demais rotas).

### R5 — Acessibilidade e SEO

**História:** como dono do produto, quero que a página personalizada continue
acessível e bem indexada.

**Critérios (EARS):**

- A página personalizada DEVE manter contraste AA em todos os temas, foco
  visível com o anel do tema, navegação por teclado e textos em pt-BR sem
  emojis.
- O seletor de tema no painel DEVE ser um grupo de rádio acessível
  (`fieldset`/`legend`) cujas opções têm nome textual (não dependem só da cor).
- O JSON-LD `MedicalClinic`, o título, a descrição, o canonical e o sitemap
  DEVEM continuar como em `clinicas`.
- O sistema NÃO DEVE carregar biblioteca nova para tema ou capa (`sharp` e
  `qrcode` já existem).

### R6 — Aba "Sobre" (pedido do dono, 2026-12-25)

**História:** como responsável, quero contar a história da clínica e mostrar
o espaço, para os pais confiarem antes de chamar no WhatsApp.

**Critérios (EARS):**

- O painel DEVE ter campos opcionais: "Nossa história" (até 1.500
  caracteres), "Atendendo desde" (ano de 1900 até o atual), responsável
  técnica (nome e CRFa, os dois juntos ou nenhum; CRFa normalizado como no
  perfil), "Estrutura" (lista fechada: acessível para cadeira de rodas,
  estacionamento, sala de espera infantil, atendimento online, atendimento
  domiciliar) e até 4 fotos do espaço.
- QUANDO houver qualquer um desses dados, a página DEVE mostrar a aba e a
  seção "Sobre"; sem nenhum, a aba NÃO DEVE aparecer.
- As fotos DEVEM ser processadas como a capa (WebP, sem metadados, cabendo em
  1200x900 sem corte), guardadas em chave privada e servidas só com a clínica
  visível; o limite de 4 DEVE valer mesmo com envios simultâneos.
- O sistema NÃO DEVE aceitar convênios, preços ou texto livre na estrutura
  (publicidade do CFFa); a história segue o Código de Ética (aviso no
  painel).
- Esses campos NÃO DEVEM ligar `needsReview` nem exigir nova aprovação.

### R7 — Página que vende a clínica (pedido do dono, 2026-12-26)

**História:** como responsável pela clínica, quero que a página diga para
quem atendemos, explique os atendimentos e leve todo contato para a clínica.

**Critérios (EARS):**

- O painel DEVE permitir marcar as faixas etárias atendidas (lista fechada
  igual à do perfil: bebês, crianças, adolescentes, adultos, idosos), sem nova
  aprovação.
- QUANDO houver faixas etárias, o topo da página DEVE dizer
  "Fonoaudiologia para <faixas> em <cidade>/<UF>"; senão mantém "Clínica de
  fonoaudiologia em <cidade>/<UF>". O topo DEVE mostrar bairro, horário e,
  quando marcados em Estrutura, "Atendimento online" e "Atendimento
  domiciliar". O CNPJ (quando exibido) DEVE ir para o rodapé.
- Cada atendimento DEVE aparecer com uma linha de descrição escrita pelo
  produto (não pela clínica), neutra e sem promessa de resultado (CFFa).
- O card da equipe NÃO DEVE levar ao perfil da profissional nem ao WhatsApp
  dela: DEVE abrir os detalhes na própria página (áreas, faixas, modalidades,
  apresentação) com o botão "Agendar com <nome> pela clínica", que abre o
  WhatsApp DA CLÍNICA com a mensagem "Olá, vi a página da clínica e gostaria
  de agendar com <nome>." Vale para quem paga a própria assinatura também
  (decisão do dono, 2026-12-26): na página da clínica, o contato é da clínica.
- A prévia de link (Open Graph) DEVE usar a capa quando houver; senão a logo.
- A apresentação curta DEVE ter até 280 caracteres; o texto longo fica em
  "Nossa história".

### R8 — Responsável técnica autorizada e rodapé (2026-12-25)

- QUANDO a clínica informar a responsável técnica, o sistema DEVE exigir a
  declaração de que ela autorizou a publicação e guardar a data
  (`techLeadDeclaredAt`); trocar nome ou CRFa exige nova declaração.
- O rodapé DEVE mostrar a clínica (nome, endereço, horário, CNPJ quando
  exibido) e a assinatura "Desenvolvido por" com a logo do Almanaque da Fala.
- Evidência: `schema.test.ts`, `clinics.docker.test.ts`, `ui.test.tsx`,
  `legal.test.tsx`.

## Requisitos não funcionais

- Desempenho: a página da clínica continua com a mesma estratégia de cache e
  revalidação de hoje; a capa é WebP com cache público curto, igual à logo;
  nenhuma chamada externa nova no caminho da página.
- LGPD/segurança: a capa é imagem da clínica sob o consentimento
  `CLINIC_PAGE`; o processamento remove EXIF e metadados; upload com os mesmos
  limites, validação de tipo e rate limit da logo; nenhum HTML/CSS/JS de
  terceiros é aceito; clínica suspensa ou fora do ar derruba página e capa.
- Idioma: pt-BR na interface, sem emojis.

## Fora de âmbito

- Construtor de páginas, seções livres, texto rico ou HTML/CSS customizado.
- Outras práticas/profissões (psicologia, fisioterapia, nutrição etc.) e
  multi-vertical: o catálogo de atendimentos já nasce desacoplado
  (`CLINIC_SERVICES`), mas conselhos, rótulos, rotas e copy por profissão
  ficam para depois.
- Cor livre (color picker), fontes próprias, animações e layout alternativo.
- Galeria de fotos, depoimentos, blog, agenda, preços de serviços.
- Domínio ou subdomínio próprio da clínica (upsell futuro; hoje o endereço é
  `/@<handle>` e `almq.link/@<handle>`).
- Cobrança/plano de clínica por vaga ou por personalização (spec separada;
  protótipo sem cobrança).
- Tema visual no painel ou no perfil individual da profissional.
- Moderação prévia de capa (ver Q3).
- Filtro por atendimentos na busca da cidade e JSON-LD de serviços.

## Riscos e dependências

- **Base no branch `uat`:** esta feature estende `Clinic`, `ClinicPanel`,
  `ClinicPublicPage`, `clinicInputSchema`, `toClinicOwnerView` e as rotas de
  logo; depende de `PublicHandle` e de `encurtador-perfil` para o link curto e
  o QR. Implementar sobre `uat`.
- **CFFa/publicidade:** "Atendimentos" usa lista fechada (áreas já aprovadas
  no perfil) para não abrir espaço a promessas clínicas; rótulos revisados por
  Eliane. Bio e capa continuam sob responsabilidade da clínica.
- **Capa sem moderação prévia:** imagem imprópria só é barrada por denúncia e
  suspensão do admin; mitigação: suspensão já tira página e capa do ar,
  registrar o caso e reavaliar moderação prévia se houver volume (Q3).
- **Expectativa comercial:** vender o resultado ("sua página no Google na sua
  cidade, com equipe, link `@` e QR"), não "construtor de sites"; manter o
  escopo fechado para não virar Wix.
- **Contraste das paletas:** cada tema tem os pares conferidos por teste
  unitário (razão de contraste WCAG); tema novo só entra com o mesmo teste.
- **Clínicas existentes:** `PADRAO` e campos vazios preservam a página atual;
  nada muda até a responsável editar.

## Questões abertas

- ~~Q1~~ Decidido (2026-12-25): os 6 temas de D1 (`PADRAO`, `OCEANO`,
  `ESMERALDA`, `AMETISTA`, `TERRA`, `GRAFITE`).
- ~~Q2~~ Decidido (2026-12-25): "Atendimentos" em lista fechada, marcada pela
  responsável. Texto livre fica para depois.
- ~~Q3~~ Decidido (2026-12-25): sem moderação prévia da capa na v1; vale a
  suspensão posterior pelo admin.
- Pendente com a Eliane: rótulos de "Atendimentos" (CFFa), antes da produção.

## Verificação

| Requisito | Evidência (teste/comando) |
| --- | --- |
| R1 | `__tests__/unit/clinics/themes.test.ts` (contraste AA, lista fechada igual ao enum do banco); `__tests__/unit/clinics/ui.test.tsx` (variáveis do tema, WhatsApp verde) |
| R2 | `__tests__/integration/api/clinics.test.ts` (rotas da capa); `__tests__/unit/clinics/cover.test.ts` (WebP 1600x600 sem metadados); `ui.test.tsx` (com e sem capa); `clinics.docker.test.ts` (capa só com clínica visível) |
| R3 | `__tests__/unit/clinics/schema.test.ts` (lista, máximo, repetidos); `ui.test.tsx` (seção e estado vazio) |
| R4 | `clinics.docker.test.ts` (tema/atendimentos sem `needsReview`; nome continua indo para revisão) + `clinics.test.ts` (PUT) |
| R6 | `__tests__/unit/clinics/schema.test.ts` (campos e regra nome+CRFa); `cover.test.ts` (foto sem corte); `ui.test.tsx` (aba e seção); `__tests__/integration/api/clinics.test.ts` (rotas de fotos); `clinics.docker.test.ts` (sem revisão, limite de 4 em paralelo, foto só com clínica visível) |
| R7 | `ui.test.tsx` (topo com faixas e horário, CNPJ no rodapé, descrição dos atendimentos, popup da equipe com WhatsApp da clínica e sem link para o perfil); `options.test.ts` (descrições, frase das faixas); `schema.test.ts` (faixas, apresentação 280); `clinics.docker.test.ts` (faixas salvas sem revisão, detalhes da equipe) |
| R5 | `themes.test.ts` (contraste); `ui.test.tsx` (capa decorativa, JSON-LD inalterado); testes de SEO de `clinicas` seguem verdes |
