---
description: Gera ou revisa modelo de dados, métricas e eventos (docs/03-dados.md) a partir do PRD, com o agente analista-dados
argument-hint: [foco ou ajuste desejado]
allowed-tools: Bash(python3:*)
---

Primeiro rode `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/preparar_projeto.py"` (copia os templates para `docs/.squad/`). Depois delegue ao subagente `app-squad:analista-dados` a seguinte tarefa, em primeiro plano (`run_in_background: false`), esperando o resultado e sem fazer o trabalho você mesmo:

> Leia `docs/01-prd.md` e gere ou revise `docs/03-dados.md`. Orientação adicional: $ARGUMENTS

Quando o agente terminar, rode `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/validar_artefatos.py" dados` e mostre o resultado junto com o resumo de 5 linhas do agente. Se ele responder `PENDÊNCIA:`, repasse a pendência sem tentar resolvê-la.
