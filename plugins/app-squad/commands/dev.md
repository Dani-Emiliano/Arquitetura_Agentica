---
description: Implementa o código a partir de PRD, UX e dados, ou corrige bugs do relatório de testes, com o agente dev-fullstack
argument-hint: [história, bug (BUG-003) ou orientação]
allowed-tools: Bash(python3:*)
---

Primeiro rode `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/preparar_projeto.py"` (copia os templates para `docs/.squad/`). Depois delegue ao subagente `app-squad:dev-fullstack` a seguinte tarefa, em primeiro plano (`run_in_background: false`), esperando o resultado e sem fazer o trabalho você mesmo:

> Leia `docs/01-prd.md`, `docs/02-ux.md` e `docs/03-dados.md` e implemente com commits pequenos, gravando `docs/04-dev-notes.md`. Se `docs/05-test-report.md` existir com bugs abertos, corrija-os. Orientação adicional: $ARGUMENTS

Quando o agente terminar, rode `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/validar_artefatos.py" dev` e mostre o resultado junto com o resumo de 5 linhas do agente. Se ele responder `PENDÊNCIA:`, repasse a pendência sem tentar resolvê-la.
