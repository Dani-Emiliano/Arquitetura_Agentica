# Checklist de acessibilidade (WCAG 2.1 AA, resumido)

## Teclado
- Tudo que se faz com mouse se faz com teclado; ordem de foco segue a ordem visual.
- Foco sempre visível. Depois de criar, excluir ou fechar um diálogo, diga para onde o foco vai.
- Diálogo prende o foco enquanto aberto e fecha com Esc.

## Leitor de tela
- Todo campo tem rótulo visível associado; placeholder não é rótulo.
- Botão só com ícone tem nome acessível ("Excluir tarefa: <título>").
- Mensagem de erro fica ligada ao campo e é anunciada; mudanças de lista ou avisos usam região viva (`aria-live="polite"`).
- Um `h1` por página e títulos em ordem.

## Visual
- Contraste de texto 4,5:1; texto grande e componentes 3:1.
- Informação nunca só por cor (tarefa concluída: cor + ícone ou riscado + texto para leitor de tela).
- Funciona com zoom de 200% e largura de 320 px sem rolagem horizontal.
- Alvo de toque de 44 × 44 px no mínimo.

## Formulários e erros
- Diga o que está errado e como corrigir, no idioma do usuário.
- Não apague o que o usuário digitou quando houver erro.
- Ação destrutiva pede confirmação ou oferece desfazer.

## Movimento e tempo
- Respeite `prefers-reduced-motion`.
- Aviso temporário que contém informação necessária não some sozinho, ou fica por 5 s ou mais.
