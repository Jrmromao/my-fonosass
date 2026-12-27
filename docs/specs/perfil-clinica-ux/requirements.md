# Perfil público e Minha clínica: experiência de edição

- Status: review (a dona do produto delegou as decisões; falta revisar as telas)
- Sem mudança de banco nem das APIs de gravação.

## Requisitos

- R1. QUANDO a assinante ainda não tem perfil, o sistema DEVE guiar a criação
  em quatro passos, pedindo só o que é obrigatório.
- R2. O sistema DEVE mostrar no topo do perfil a situação, o que falta ou é
  recomendado e a próxima ação (publicar, ver, compartilhar).
- R3. QUANDO há alterações não salvas, o sistema DEVE manter "Salvar" visível,
  permitir descartar e não deixar publicar ou enviar a versão antiga.
- R4. A clínica DEVE ser editada em abas; um erro de validação DEVE abrir a aba
  do campo.
- R5. Enviar logo ou capa NÃO DEVE apagar o que foi digitado e não salvo.
- R6. A assinante DEVE ver como os pais verão o perfil antes de publicar. Só a
  própria dona vê a prévia, que não é indexada.

- R7. A prévia DEVE mostrar a página real em tamanho de celular ou de
  computador. Só o mesmo site pode emoldurar, e só `/previa/perfil`.
- R8. O perfil e a clínica existentes DEVEM aparecer como lista; cada linha
  abre somente os seus campos. Substitui R3 e R4 (barra de salvar e abas).
- R9. Para a administradora da clínica, identidade, endereço e responsável
  técnica aparecem travados, e não há ação de publicar.
- R10. Carregamento imita o formato da tela; lista vazia explica o que aparece
  ali e o próximo passo.

## Fora do escopo

Prévia a cada tecla (atualiza ao salvar), estatísticas novas, mudanças na página pública.

## Verificação

`__tests__/unit/public-profile/editor.test.tsx` (R1-R3),
`__tests__/unit/public-profile/preview.test.tsx` (R6),
`__tests__/unit/clinics/panelTabs.test.tsx` (R3-R5) e capturas em computador e
celular.
