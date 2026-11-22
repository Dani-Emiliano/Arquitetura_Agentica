# video-roteirista

Recebe o briefing, apresenta versões do roteiro e entrega ao orquestrador o JSON da versão aprovada.

| Registro | Valor |
|---|---|
| Última versão observada | `2` |
| Última validação | `2`, proposta em JSON visível no Playground |
| Estado atual | A chamada mais recente terminou em HTTP 400 e a tentativa direta no Playground também falhou |
| Aceite para produção | Pendente |

A versão 2 respondeu a testes do briefing e devolveu cenas com IDs, duração, narração, texto na tela e intenção visual. A falha posterior exige repetir a validação com a versão que o orquestrador vai chamar. A sugestão de criar outra versão com `gpt-6.2-sol` ainda aguarda evidência de criação e teste.

O [YAML de referência](agent.yaml) reúne o modelo observado e as instruções mantidas no [guia do projeto](../../projeto-videos.md).
