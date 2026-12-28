# Requisitos — Papéis na clínica

- Status: in progress (aprovada pelo dono em 2026-12-27)
- Dono: João
- Atualizado: 2026-12-27
- Spec: `docs/specs/clinica-papeis/`
- PR/issue: a criar

## Contexto

Cada clínica tem uma só pessoa que a administra, quem a cadastrou. Ela precisa
poder dividir o trabalho com alguém da equipe (sócia, coordenadora) sem
entregar a cobrança.

## Usuário-alvo

A responsável pela clínica e as profissionais da equipe (`role = USER`).

## Papéis

Acesso negado por padrão.

| Ação | Responsável | Administradora | Profissional |
| --- | --- | --- | --- |
| Ver dados, cliques e histórico da clínica | sim | sim | não |
| Editar contato, horário, textos, fotos, logo, capa, tema | sim | sim | não |
| Convidar e remover profissionais, reenviar convite | sim | sim | não |
| Alterar nome, endereço, CNPJ ou @; enviar para aprovação; publicar ou tirar do ar | sim | não | não |
| Mudar quem paga; convidar com "A clínica paga" | sim | não | não |
| Promover ou rebaixar; remover uma administradora | sim | não | não |
| Ver o próprio histórico, sair da clínica | sim | sim | sim |

## Requisitos

### R1 — Promover e rebaixar

**História:** Como responsável, quero tornar uma profissional administradora
para dividir o trabalho.

- A lista da equipe DEVE mostrar o papel de cada uma e oferecer à responsável
  "Tornar administradora" ou "Remover da administração", com confirmação que
  diz o que muda.
- Só profissional com vínculo ativo e conta PODE ser promovida.
- O sistema NÃO DEVE permitir que alguém se promova ou que uma administradora
  mude papéis.
- QUANDO a administradora sair ou for removida, o papel DEVE acabar.

### R2 — Uma clínica por administradora

- Uma conta DEVE administrar no máximo uma clínica, como responsável ou como
  administradora.

### R3 — Permissões

- Toda ação da clínica DEVE passar pela verificação única de permissão, com o
  papel lido do banco a partir da sessão.
- A administradora DEVE ter acesso mesmo sem assinatura própria, enquanto a
  clínica estiver aprovada e não suspensa.
- Cada rota da clínica DEVE ter teste para cada papel.

### R4 — Registro e aviso

- Promoção e rebaixamento DEVEM entrar no histórico da clínica e no da pessoa,
  e na trilha de auditoria.
- A pessoa DEVE receber um e-mail quando o papel mudar.

### R5 — LGPD

- Os termos e a política de privacidade DEVEM dizer que a administradora vê os
  nomes da equipe, os e-mails convidados e o histórico da clínica.

## Requisitos não funcionais

- Interface em pt-BR, sem emojis, utilizável por teclado.

## Fora de âmbito

- Trocar a responsável (dona da cobrança).
- Papéis além destes três; permissões escolhidas item a item.
- Uma pessoa administrando várias clínicas.

## Riscos e dependências

- Uma administradora pode remover profissionais: fica registrado com o nome de
  quem agiu.
- Os textos legais precisam de revisão junto com os do histórico da conta.

## Questões abertas

- Nenhuma bloqueante.

## Verificação

| Requisito | Evidência |
| --- | --- |
| R1 | integração da rota e teste da lista da equipe |
| R2 | `yarn test:db` (índice único) |
| R3 | matriz rota x papel em `clinic-permissions.docker.test.ts` |
| R4 | `yarn test:db`: eventos e e-mail |
| R5 | teste das páginas legais |
