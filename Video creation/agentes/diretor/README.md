# Video-diretor

Recebe do orquestrador o roteiro aprovado e devolve um plano de mídia em JSON.

| Registro | Valor |
|---|---|
| Última versão observada | `9` |
| Última validação | `5`, plano completo de quatro cenas e 30 segundos no rastreamento |
| Estado atual | A versão 9 foi salva sem `reasoning` e sem ferramentas. O chat de teste ficou em branco nas versões 5 e 9 |
| Aceite para produção | Pendente de passagem do JSON da API ao orquestrador e ao Revisor |

A [saída recuperada da versão 5](../../plano-midia-foundry-roteiro-v1.json) preservou as falas e os textos aprovados. O [YAML de referência](agent.yaml) inclui as instruções que constaram nessa execução. A versão 5 tinha uma conexão MCP, registrada no YAML pelo tipo observado.
