# Agentes do projeto Vídeos

Registro atualizado em 22/11/2026 com base no guia, nos rastreamentos e nos resultados do PowerShell compartilhados durante o piloto. Os YAML guardam as configurações observadas e as instruções de referência. Cada arquivo indica a origem da definição.

| Agente | Última versão observada | Última versão validada e escopo | Situação atual |
|---|---|---|---|
| [Roteirista](roteirista/README.md) | `video-roteirista:2` | `2`, roteiro em JSON no Playground | HTTP 400 nas tentativas mais recentes |
| [Diretor](diretor/README.md) | `Video-diretor:9` | `5`, plano completo em JSON no rastreamento | Passagem automática ao Revisor pendente |
| [Revisor](revisor/README.md) | `Video-revisor:5` | Pendente | Versão salva sem `reasoning`. Falta testar com o plano completo e conversar pelo orquestrador |
| [Orquestrador](orquestrador/README.md) | `Video-orquestrador:1` | Pendente para o fluxo completo | Agente ativo. A integração parou no HTTP 400 do Roteirista |
| [Produtor Remotion](produtor-remotion/README.md) | Versão pendente | Pendente | Definição fornecida para GitHub Copilot |

A liberação para produção exige o teste integrado no chat do orquestrador, com a aprovação do roteiro, o plano do Diretor encaminhado ao Revisor e uma resposta visível à pergunta de acompanhamento. As validações parciais da tabela registram apenas o comportamento observado em cada teste.

## Histórico do Foundry

- [`Roteiristavideo1000:1`](historico/roteirista-inicial/README.md) foi a primeira configuração do Roteirista. Retornou erro de `reasoning.effort`.
- [`video-revisor:1`](historico/revisor-duplicado/README.md) é a entrada duplicada registrada na listagem. O orquestrador chama `Video-revisor`, com V maiúsculo.

## Conferir uma versão na conta Azure

Em um PowerShell autenticado, substitua o nome e o número pela versão que deseja conferir. A consulta retorna o modelo, as instruções, a configuração de raciocínio, os tipos de ferramentas e o runtime, quando disponíveis. [Consultar versão no Foundry](https://learn.microsoft.com/en-us/azure/foundry/reference/rest/agents-get-agent-version)

```powershell
$projeto = "https://geracao-de-video-resource.services.ai.azure.com/api/projects/geracao-de-video"
$nome = "Video-diretor"
$versao = "5"
az rest --method get --resource "https://ai.azure.com" --url "$projeto/agents/$nome/versions/${versao}?api-version=v1" --query "{name:name,version:version,status:status,definition:{kind:definition.kind,model:definition.model,instructions:definition.instructions,reasoning:definition.reasoning,tools:definition.tools[].type,code_configuration:definition.code_configuration,protocol_versions:definition.protocol_versions}}" --output yaml
```

Atualize `ultima_versao_validada` com a versão que passou no teste e descreva o escopo observado. O [guia do projeto](../projeto-videos.md) detalha as etapas e os critérios de aceite.
