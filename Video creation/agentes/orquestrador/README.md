# Video-orquestrador

Mantém um único chat. Chama os três agentes e encaminha os JSONs após as validações e aprovações do fluxo.

| Registro | Valor |
|---|---|
| Última versão observada | `1` |
| Última validação do fluxo completo | Pendente |
| Estado atual | Versão 1 ativa, primeira chamada com status `Ok` e falha posterior ao invocar o Roteirista |
| Versões chamadas | `video-roteirista:2`, `Video-diretor:5` e `Video-revisor:5` |

A [definição YAML](agent.yaml) descreve a implantação feita pelo [script PowerShell](../../criar-orquestrador-foundry.ps1). Para validar, envie o briefing, aprove a proposta exibida, confirme que o parecer aparece no mesmo chat e faça uma pergunta de acompanhamento sobre o plano recebido.
