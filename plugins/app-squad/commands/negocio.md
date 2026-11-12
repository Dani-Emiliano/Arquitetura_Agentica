---
description: Gera ou revisa o PRD (docs/01-prd.md) a partir de uma ideia, com o agente negocio-funcional
argument-hint: <ideia, ou o que revisar no PRD>
allowed-tools: Bash(python3:*)
---

Primeiro rode `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/preparar_projeto.py"` (copia os templates para `docs/.squad/`). Depois delegue ao subagente `app-squad:negocio-funcional` a seguinte tarefa, em primeiro plano (`run_in_background: false`), esperando o resultado e sem fazer o trabalho você mesmo:

> Gere ou revise `docs/01-prd.md`. Pedido: $ARGUMENTS

Se o pedido estiver vazio e `docs/01-prd.md` não existir, peça a ideia ao usuário e pare.
Quando o agente terminar, rode `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/validar_artefatos.py" prd` e mostre o resultado junto com o resumo de 5 linhas do agente. Se ele responder `PENDÊNCIA:`, repasse a pendência sem tentar resolvê-la.
