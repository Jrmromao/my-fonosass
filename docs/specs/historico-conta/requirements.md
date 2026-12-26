# Requisitos — Histórico da conta

- Status: in progress (aprovada pelo dono em 2026-12-26)
- Dono: João
- Atualizado: 2026-12-26
- Spec: `docs/specs/historico-conta/`
- PR/issue: a criar

## Contexto

A assinante não tem onde ver o que aconteceu com a cobrança e o acesso dela:
pagamento, falha, cancelamento, vaga de clínica. A trilha `audit_events` é
para administradores, registra quem agiu (não quem foi afetada), não recebe os
eventos do Stripe e guarda 6 meses. Os e-mails são enviados sem registro e sem
nova tentativa.

## Usuário-alvo

Assinante ou profissional com conta (`role = USER`). Cada pessoa vê o próprio
histórico. A responsável pela clínica vê também o histórico da clínica.

## Papéis na clínica

Acesso negado por padrão: o que não está na tabela não é permitido.

| Ação | Responsável | Profissional da equipe | Outra conta | Admin da plataforma |
| --- | --- | --- | --- | --- |
| Editar dados e visual da clínica, publicar | sim | não | não | não |
| Convidar, remover, mudar quem paga, reenviar | sim | não | não | não |
| Ver o histórico e os cliques da clínica | sim | não | não | não |
| Ver o próprio histórico, sair da clínica | sim | sim | sim (o próprio) | sim (o próprio) |
| Aprovar, suspender, definir vagas | não | não | não | sim |

A responsável é quem cadastrou a clínica (`Clinic.ownerId`), uma por clínica.

## Requisitos

### R1 — Registro dos eventos

- QUANDO um evento da lista abaixo acontecer, o sistema DEVE registrá-lo na
  conta afetada, mesmo que outra pessoa ou o Stripe tenha agido.
- Assinatura: iniciada, pagamento confirmado, pagamento falhou, cancelamento
  agendado, cancelamento desfeito, encerrada.
- Clínica: convite recebido (se já houver conta), aceito, recusado, quem paga
  mudou, removida, saiu, acesso vai terminar, acesso terminou, clínica voltou a
  pagar, assinatura própria cancelada por causa da vaga.
- O sistema NÃO DEVE registrar o mesmo evento do Stripe duas vezes.
- O sistema NÃO DEVE guardar nome, e-mail, texto livre ou IP no evento.

### R2 — Página "Histórico"

- A conta DEVE ter a aba "Histórico" em `/painel/perfil`, com data, descrição
  em pt-BR e situação do e-mail, do mais recente ao mais antigo, 20 por página.
- O sistema NÃO DEVE permitir ver o histórico de outra conta.

### R3 — E-mails registrados e reenviados

- Todo evento de R1 que exige aviso DEVE guardar a situação do e-mail
  (pendente, enviado, falhou) e a data do envio.
- QUANDO o envio falhar, o sistema DEVE tentar de novo no job diário, até 3
  tentativas, e registrar a falha no monitoramento depois da última.
- O sistema NÃO DEVE desfazer a operação por causa de um e-mail que falhou.
- Passam a ter e-mail: vaga aceita com cancelamento da assinatura própria (para
  a profissional), pagamento falhou (para quem paga).

### R5 — Permissões da clínica

- Toda leitura e escrita de dados da clínica DEVE passar por uma única
  verificação de permissão no servidor, a partir da sessão.
- O sistema NÃO DEVE aceitar o id da clínica ou o papel vindos da requisição
  como prova de permissão.
- QUANDO uma profissional da equipe ou outra conta tentar uma ação da
  responsável, o sistema DEVE recusar, sem revelar dados.
- Cada rota da clínica DEVE ter teste para cada papel que é recusado.

### R6 — Histórico da clínica

- A responsável DEVE ver os eventos da própria clínica: convites, entradas,
  saídas, mudanças de quem paga, alterações da página, publicação, decisões da
  plataforma e falhas de pagamento da clínica.
- O sistema NÃO DEVE mostrar à responsável os dados de pagamento ou de
  assinatura própria de uma profissional.

### R4 — LGPD

- A cópia dos dados DEVE incluir o histórico.
- Eventos de cobrança e acesso DEVEM ser guardados por 5 anos; os demais da
  clínica (ex.: edição da página), por 12 meses.
- QUANDO a conta for excluída, o sistema DEVE apagar os eventos, menos os de
  cobrança e acesso, que ficam até o fim do prazo só com ids internos
  (LGPD art. 16).
- A política de privacidade DEVE descrever o histórico e o prazo.

## Requisitos não funcionais

- Paginação no servidor; índice por conta e data.
- Falha ao registrar um evento não derruba a operação que o gerou.
- Interface em pt-BR, sem emojis, utilizável por teclado e leitor de tela.

## Fora de âmbito

- Logins, downloads e uso da biblioteca.
- Histórico de eventos anteriores ao lançamento (sem backfill).
- Tela para o suporte consultar o histórico de outra pessoa.
- Outros papéis (gerente, secretária) e troca de responsável.
- Registro de acesso do Marco Civil (art. 15, 6 meses): não faz parte desta
  tela; ver riscos.
- Nota fiscal (decisão à parte).

## Riscos e dependências

- Os handlers de `invoice.*` leem `invoice.subscription`, campo que mudou nas
  versões `basil` da API do Stripe. Verificar a versão do endpoint antes (T0);
  sem isso, "pagamento confirmado" e "falhou" podem nunca ser registrados.
- Depende do cron diário, que só roda em produção.
- O Marco Civil (art. 15) pede 6 meses de registros de acesso à aplicação. Não
  foi verificado se Clerk e Vercel guardam esse prazo (T1).
- Os prazos são decisão de produto e precisam de confirmação jurídica.

## Questões abertas

- Confirmação jurídica do prazo de 5 anos e da guarda após a exclusão da conta.

## Verificação

| Requisito | Evidência (teste/comando) |
| --- | --- |
| R1 | `yarn test:db` (um evento por transição); unitário do webhook com evento repetido |
| R2 | integração da rota: 200, 401, só a própria conta, paginação |
| R3 | unitário do reenvio: falha, nova tentativa, limite |
| R4 | integração de exportação e exclusão; `yarn test:db` |
| R5 | matriz rota x papel: responsável, profissional, outra conta, sem sessão |
| R6 | integração: conteúdo do histórico da clínica e campos ausentes |
