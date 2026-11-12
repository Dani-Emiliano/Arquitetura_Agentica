# Guia de critérios de aceite

Um critério bom tem estado inicial, uma ação e um resultado que alguém consegue observar.

## Bons e ruins
| Ruim | Por quê | Bom |
|---|---|---|
| O cadastro deve ser fácil | Não dá para testar | Dado o formulário vazio, quando envio só com título preenchido, então a tarefa aparece no topo da lista |
| O sistema valida o título | Não diz o limite nem a reação | Dado um título com 121 caracteres, quando envio, então a tarefa não é criada e vejo "O título pode ter até 120 caracteres" |
| A lista carrega rápido | Sem número | Dado um usuário com 500 tarefas, quando abro a lista, então os 50 primeiros itens aparecem em até 2 s |
| Usuário só vê o que é dele | Sem cenário | Dado que Ana e Bia têm tarefas, quando Ana abre a lista, então nenhuma tarefa de Bia aparece |

## Cobertura mínima por história Must
1. Caminho feliz.
2. Entrada inválida (vazio, limite estourado, formato errado).
3. Permissão: outro usuário ou usuário sem login, quando houver login.
4. Estado vazio, quando a história lista coisas.

## Checagem final
- Cada `CA` aponta para uma `US` existente.
- Nenhum `CA` usa "rápido", "fácil", "adequado", "intuitivo" sem número ou comportamento.
- Mensagens de erro citadas no critério são texto final, que UX vai repetir em microcopy.
- Um `CA`, um resultado. Se tiver "e também", divida em dois.
