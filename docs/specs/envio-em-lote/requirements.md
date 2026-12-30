# Envio de atividades em lote

- Status: approved (mockup aprovado em 30/12/2026)

## Contexto

Hoje cada atividade é criada uma a uma, com todos os dados. A administradora
quer enviar muitos arquivos de uma vez; a responsável pelo conteúdo completa os
dados e aprova depois.

## Requisitos

- R1. QUANDO uma administradora envia vários arquivos (PDF, PNG ou JPG, até
  4 MB cada, até 250 por vez), o sistema DEVE criar uma atividade por arquivo,
  salvo os que ela juntar.
- R2. Cada atividade DEVE nascer com título `A completar: <nome do arquivo>`,
  descrição provisória e a categoria escolhida para o lote, ou "Outros".
- R3. As atividades DEVEM ir para a aba Revisão e NÃO DEVEM aparecer na
  biblioteca, no site, nas amostras grátis nem em kits.
- R4. Na Revisão, a administradora DEVE poder alterar título, descrição,
  categoria e fonema.
- R5. ENQUANTO título ou descrição forem os provisórios, ou a categoria for
  "Outros", o sistema NÃO DEVE aprovar.
- R6. QUANDO um arquivo falha, os demais DEVEM continuar; a tela DEVE mostrar o
  motivo e permitir tentar de novo, sem deixar atividade pela metade.
- R7. Arquivos idênticos no mesmo lote DEVEM ser enviados uma vez só.

- R8. Antes de enviar, a administradora DEVE poder juntar arquivos numa só
  atividade (até 10 páginas), ordenar as páginas e separá-las.
- R9. Na Revisão, DEVE poder juntar atividades pendentes: as páginas passam
  para a primeira, na ordem escolhida, e as demais deixam de existir. Só entre
  atividades vindas do lote e ainda não aprovadas.

- R10. A revisão do lote DEVE ficar na aba Revisão, em dois passos: juntar (ou
  separar) páginas numa grade de folhas; depois completar e publicar, com fila,
  folha inteira e ampliável, e formulário lado a lado. O que foi digitado é guardado ao
  passar para outra.
- R11. Depois de publicar, DEVE ser possível "Desfazer" por 10 minutos, só quem
  publicou.
- R12. Ao reenviar um arquivo que já foi enviado em lote (mesmo nome), o
  sistema DEVE avisar e não duplicar, salvo pedido.

- R13. QUANDO a atividade tem várias páginas, o download DEVE ser um único PDF,
  sem alterar os arquivos guardados.

- R14. No passo 2, DEVE ser possível mudar a ordem das páginas arrastando as
  miniaturas (ou com as setas do teclado). Teste:
  `__tests__/unit/batch/reorder.test.tsx` e `routes.test.ts`.

- R15. A aba Revisão DEVE ter uma fila única com tudo o que está pendente, do
  lote ou não; juntar páginas é uma ferramenta acionada por um botão. Substitui
  os "dois passos" de R10.

## Fora do escopo

Arquivos acima de 4 MB, preenchimento automático dos dados, aprovação em lote.

## Perguntas abertas

1. Os arquivos passam de 4 MB?
2. Quantos por vez, na prática?

## Verificação

| Requisito | Teste |
| --- | --- |
| R1, R6, R7 | ação do servidor e componente de envio |
| R2, R3 | serviço: dados provisórios e status |
| R4, R5 | rota de edição e de aprovação: sucesso, 400, 401, 403, 409 |
| R8 | componente: juntar, ordenar, separar, limite de 10 |
| R9 | rota: ordem das páginas, 400, 401, 403, 409 |
| R10 | `__tests__/unit/batch/review.test.tsx` |
| R11 | `__tests__/unit/batch/routes.test.ts` |
| R12 | `__tests__/unit/batch/upload.test.tsx` |
| R13 | `__tests__/unit/lib/mergePdf.test.ts`, `__tests__/integration/api/activity-download.test.ts` |
