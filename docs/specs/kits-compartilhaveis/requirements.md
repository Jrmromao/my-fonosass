# Kits compartilháveis: primeiro teste

- Status: approved (mockup e plano aprovados em 28/12/2026)

## Contexto

Uma fonoaudióloga envia um conjunto de atividades a colegas. Quem abre o link
conhece o material e cria conta. O teste mede se isso traz contas novas.
Nesta fase só administradoras criam kits: a Eliane monta e faz a curadoria de
um conjunto de kits prontos.

## Requisitos

- R1. QUANDO uma administradora salva um kit (título, texto "Como eu uso este
  kit", faixa de idade e de 2 a 8 atividades publicadas e públicas), o sistema
  DEVE criar o endereço `/kit/<nome>`. Um rascunho pode estar incompleto e
  não tem endereço público.
- R2. A página DEVE mostrar autora e CRFa, o texto, e cada atividade: as grátis
  do mês nítidas, as demais desfocadas, com nome e uma linha de descrição.
- R3. A página NÃO DEVE expor arquivo pago nem identificador de arquivo.
- R4. Kit despublicado, inexistente ou com atividade retirada: o kit responde
  404, ou a atividade retirada não aparece.
- R5. QUANDO a visitante cria a conta pelo kit, o sistema DEVE voltar ao kit e
  oferecer o download das atividades grátis. Sem atividade grátis no mês, o
  botão diz apenas "Criar conta".
- R6. No celular o botão DEVE ficar visível. Visitante vê só o botão da conta;
  quem já entrou vê também "Enviar para uma colega", que abre o
  compartilhamento do aparelho ou copia o link.
- R7. O link DEVE ter prévia própria (título, autora, imagem) no WhatsApp e no
  Instagram, sem imagem de atividade paga nítida.
- R8. A administradora DEVE ver visitas e contas novas por kit, sem guardar
  dados de quem visitou.

- R9. Os kits publicados pela curadoria (Eliane) DEVEM aparecer na Biblioteca
  como "Kits prontos"; a assinante baixa o kit inteiro. Tela nova: mockup antes.

- R10. QUANDO alguém baixa o kit, o sistema DEVE entregar um único zip, com uma
  pasta com o nome do kit e um arquivo por atividade, e contar um download do
  kit (sem dados de quem baixou; a equipe não conta). O total aparece em
  Estatísticas.

## Fora do escopo

Kits criados por assinantes, kits de clínica, indicação com mês grátis, link de
prática para famílias.

## Riscos

- Poucas atividades: um kit pode não ter nenhuma grátis no mês.
- As pagas desfocadas talvez não convençam; medir antes de mudar.

## Como decidir se continua

Duas semanas depois da divulgação: contas novas pelo kit. Zero: encerrar.

## Verificação

| Requisito | Teste |
| --- | --- |
| R1 | rota administrativa: sucesso, 401, 403, 400 |
| R2-R4, R7 | serviço e página: grátis, paga, despublicado, sem arquivo pago |
| R5 | ponta a ponta: cadastro volta ao kit |
| R6 | componente; capturas em celular e computador |
| R8 | contagem sem dados pessoais, robôs ignorados |
| R9 | lista na biblioteca e download conforme o acesso |
