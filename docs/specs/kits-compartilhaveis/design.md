# Desenho

## Dados (migração aditiva)

- `Kit`: slug único, título, texto, faixa de idade, autora (User), publicado,
  datas.
- `KitItem`: kit, atividade, ordem; único por (kit, atividade).
- `KitDailyStat`: kit, dia, visitas, contas; único por (kit, dia). Só números.

## Páginas e rotas

- `/kit/[slug]`: pública, renderizada no servidor, com imagem de prévia própria.
- Administração, aba "Kits": criar, editar, publicar, ver números, copiar link
  com `utm_source`.
- `/api/admin/kits`: Zod estrito; papel conferido no servidor.

## Decisões

- Grátis segue a lista do mês (`getFreeSamples`); o kit nunca libera mais.
- Imagens só pelas rotas públicas que já existem (nítida para grátis,
  desfocada para pagas). Nenhuma rota nova de arquivo.
- Contas novas: parâmetro do kit no retorno do cadastro, contado uma vez no
  servidor para conta criada há pouco. Contagem aproximada, sem identificar.
- Atrás de `NEXT_PUBLIC_KITS_ENABLED`, desligado em produção até aprovar no uat.

## Privacidade

Sem dado de visitante. A página de privacidade ganha uma frase sobre a
contagem, para revisão jurídica.
