# Guia de bugs

## Um bug por defeito
- Vários critérios falhando pela mesma causa: um bug, listando todos os `CA`.
- Dois defeitos na mesma tela: dois bugs.

## Campos (formato fixo — o orquestrador lê estas linhas)
```
### BUG-007 — Título acima de 120 caracteres é aceito
- Situação: aberto
- Severidade: alta
- Critério: CA-04
- Passos: 1. Abrir a lista. 2. Digitar 121 caracteres. 3. Enviar.
- Esperado: tarefa não criada e mensagem "O título pode ter até 120 caracteres".
- Obtido: tarefa criada com o título completo.
- Evidência: tests/tasks.test.ts › "CA-04: rejeita título com 121 caracteres" falha.
```
`Situação` só aceita `aberto` ou `corrigido`.

## Severidade
| Severidade | Quando | Reprova? |
|---|---|---|
| crítica | perda ou vazamento de dados, app não sobe, falha de permissão | sim |
| alta | critério de história Must não atendido | sim |
| média | critério Should não atendido, estado de erro ausente, mensagem errada | sim |
| baixa | texto, alinhamento, detalhe sem impacto no critério | não |

## Escreva para quem vai corrigir
- Passos que reproduzem a partir do zero.
- Esperado cita o critério ou a microcopy, não a sua opinião.
- Evidência aponta o teste que falha; se souber, o arquivo e a linha suspeitos. Não proponha a correção inteira.

## Reteste
- Rodou de novo e passou: `Situação: corrigido`, mantendo o bug no relatório.
- Ainda falha: continua `aberto`, com uma linha `- Reteste ciclo <n>: <o que ainda acontece>`.
- Bug novo recebe o próximo número livre.
