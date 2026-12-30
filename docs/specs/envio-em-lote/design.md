# Desenho: envio em lote

## Decisões

- **Status `PENDING_REVIEW`, não `DRAFT`.** Rascunho não pode ser aprovado
  (`lib/activities/approval.ts`) e só quem criou pode enviá-lo para revisão.
  Nos dois casos nada é público.
- **Campo `fromBatch` em `Activity`** (booleano, padrão `false`; migração só
  de acréscimo). Marca o que veio do lote; R5 é conferido ao aprovar.
- **Reaproveitar o caminho atual** de cada arquivo: validação, marca d'água,
  S3. O navegador envia um por vez.
- **Limite próprio para o lote.** O limite atual (10 por minuto) barraria o
  11º arquivo.
- **Juntar antes de enviar** é o caminho barato: os arquivos sobem na ordem
  escolhida para a mesma atividade.
- **Juntar na Revisão** muda o dono das páginas no banco, numa transação, sem
  mover arquivos no S3, e apaga as atividades que ficaram vazias. A ordem hoje
  vem da data de criação; por isso entra o campo `position` em `ActivityFile`
  (migração só de acréscimo).
- **Edição na própria Revisão**, ao lado da folha, com "Salvar e aprovar".
- A rota de aprovação segue como está (sem CSRF, como hoje); tratar à parte.

## Riscos

- A fila de Revisão não tem paginação; com centenas de itens ficará lenta.
- O envio depende da aba aberta. Fechá-la interrompe o que falta.

## Espaçamento (do mockup)

Múltiplos de 8: linhas 16/24, blocos 32, colunas 40, margem da página 48/56.
Envio numa coluna de 760 px; uma só ação principal por tela.
