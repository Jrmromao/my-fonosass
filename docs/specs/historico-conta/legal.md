# Páginas legais — o que mudou com o histórico da conta

- Status: textos escritos, **aguardam revisão jurídica**
- Atualizado: 2026-12-26

O registro começa no deploy, mesmo com a aba desligada. Por isso os textos vão
no mesmo lançamento.

| Página | Mudança | Situação |
| --- | --- | --- |
| `/privacidade` | Item "Histórico da conta" e prazos de 5 anos e 12 meses | feito |
| `/lgpd` | Exclusão: histórico de cobrança e acesso fica 5 anos | feito |
| `/termos` | Só a responsável altera a clínica e vê o histórico dela | feito |
| `lib/legal/company.ts` | Data da última atualização | feito |

## Para confirmar com o jurídico

- [ ] Prazo de 5 anos e a base legal citada (LGPD art. 16).
- [ ] Guarda após a exclusão da conta, só com ids internos.
- [ ] Se a mudança nos termos exige novo aceite das usuárias.

## Pendências já existentes, fora desta entrega

- [ ] Endereço da empresa em `lib/legal/company.ts` (vazio).
- [ ] Registro de acesso por 6 meses (Marco Civil, art. 15): confirmar no
  Clerk e na Vercel.
- [ ] Atividade de software no CNPJ (contador).
