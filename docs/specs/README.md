# Especificações (spec-driven)

Esta pasta é a fonte única de verdade para especificações de produto e
técnicas do Almanaque da Fala. O Kiro lê exatamente estes arquivos pelo
symlink `.kiro/specs -> ../docs/specs`; o OpenCode usa a skill global
`spec-driven` e as regras em `.agents/rules.md`.

## Estrutura

Cada spec fica em `docs/specs/<slug>/` com três arquivos:

| Arquivo | Responsabilidade |
| --- | --- |
| `requirements.md` | Problema, usuário, requisitos numerados (`R1`, `R2`...), fora de âmbito, riscos e questões abertas |
| `design.md` | Decisões técnicas, alternativas, modelo de dados, API, UI, segurança/LGPD, migração e testes |
| `tasks.md` | Tarefas em fases, cada uma ligada a um requisito e à evidência de teste |

Use os modelos em `_template/`. O slug é `kebab-case`, sem data; as datas
ficam no cabeçalho de cada arquivo.

## Quando escrever uma spec

Use quando a mudança:

- altera o schema do banco, permissões ou dados de usuário;
- cria uma superfície nova (página, fluxo admin, integração);
- atravessa mais de uma camada (banco + API + UI) ou tem decisões que
  precisam ser lembradas depois.

Não use para:

- dependências (Dependabot), correções de texto, typos ou bugs de um arquivo
  só;
- experimentos descartáveis.

Nesses casos, um PR pequeno com teste de regressão é suficiente.

## Ciclo de vida

O status fica no cabeçalho de `requirements.md`:

| Status | Significado |
| --- | --- |
| `draft` | Em escrita; ainda pode mudar tudo |
| `review` | Pronta para revisão do produto/tech; não implementar ainda |
| `approved` | Requisitos e desenho aprovados; pode entrar em execução |
| `in progress` | Implementação em andamento; `tasks.md` é atualizado junto |
| `shipped` | Entregue, PR linkado, tarefas marcadas e testes verdes |
| `parked` | Adiada; motivo registrado no próprio arquivo |

Aprovação: o dono do produto (João) aprova requisitos e prioridade; regras
clínicas (palavras, fonemas, conteúdo para fonoaudiólogas) também precisam da
revisão da Eliane. O agente nunca marca uma spec como `approved` sozinho.

## Regras

- **Uma fonte de verdade.** Se um plano em `docs/` divergir da spec, a spec
  vence; o plano deve apontar para ela em vez de repetir modelo de dados.
- **Sem dados pessoais.** Nada de e-mails reais, nomes de pacientes, tokens,
  IDs de produção ou credenciais. Descreva o papel (`role = ADMIN`), não a
  pessoa.
- **Requisitos verificáveis.** Use EARS: `QUANDO ... o sistema DEVE ...`.
  Cada requisito tem pelo menos uma linha na tabela de verificação.
- **Tarefas rastreáveis.** Cada tarefa cita o requisito (`R1`) e o teste ou
  comando que prova que ela está pronta.
- **pt-BR na interface.** Textos visíveis seguem `.agents/rules.md`. Sem
  emojis.
- **Decisões explícitas.** `design.md` registra decisão, motivo,
  alternativas e consequências; decisões pequenas podem ficar em uma lista,
  não precisam de template de ADR completo.
- **Atualização contínua.** Ao concluir uma tarefa, marque o checkbox e
  registre o teste. Ao entregar, atualize o status, linke o PR e, se houver,
  atualize o plano de produto relacionado (`docs/games-plan.md`, etc.).

## Definição de pronta (ready)

- Requisitos aprovados, com fora de âmbito explícito;
- Riscos e dependências listados;
- Desenho com decisões e alternativas principais;
- Tarefas fatiadas em entregas pequenas, com testes mapeados;
- Nenhuma pergunta aberta bloqueante.

## Definição de concluída (done)

- Todas as tarefas de `tasks.md` marcadas;
- Requisitos com evidência de teste (unitário, integração, DB ou E2E conforme
  o caso);
- `yarn test` e `yarn build` passam;
- `yarn test:db` passa quando a mudança toca migrações, constraints,
  cascatas ou queries que dependem do banco;
- Documentação/planos afetados atualizados;
- Status `shipped` e PR linkado no cabeçalho.

## Specs existentes

| Spec | Status | Resumo |
| --- | --- | --- |
| [`word-bank-curation`](./word-bank-curation/requirements.md) | `review` | CRUD admin de palavras e fonemas, curadoria clínica e cobertura (v1) |
| [`perfil-publico`](./perfil-publico/requirements.md) | `in progress` | Perfil público da assinante com WhatsApp, páginas por cidade e folha "Para a família" (fase de fundadoras, atrás de flag) |
| [`clinicas`](./clinicas/requirements.md) | `in progress` | Conta de clínica: página `/@clinica` com equipe, endereço e "Como chegar"; vagas para profissionais (convite por e-mail, acesso pela clínica); aprovação manual; protótipo no UAT sem cobrança |
| [`encurtador-perfil`](./encurtador-perfil/requirements.md) | `in progress` | Link curto no domínio dedicado (`almq.link/@<handle>`), QR e cliques agregados do perfil público e da clínica |
| [`clinica-site`](./clinica-site/requirements.md) | `in progress` | Personalização da página da clínica para vender como site: temas curados, imagem de capa e atendimentos |
| [`clinica-papeis`](./clinica-papeis/requirements.md) | `in progress` | Promover uma profissional a administradora da clínica, sem acesso à cobrança |
| [`historico-conta`](./historico-conta/requirements.md) | `in progress` | Histórico de cobrança e acesso na conta da usuária, com registro e reenvio dos e-mails |
| [`equipe-sem-conta`](./equipe-sem-conta/requirements.md) | `review` | Profissionais da equipe sem conta, publicadas só depois de confirmarem por e-mail; sem fila manual do admin |

## Legado

Specs antigas fora desta pasta não são canônicas. `.kiro/specs` agora é um
symlink para cá; `.cursor/workflows.md` e `.amazonq/rules/` são legado e
apontam para as regras atuais.
