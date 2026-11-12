---
description: Testa a implementação contra os critérios de aceite e gera o relatório com bugs numerados (docs/05-test-report.md), com o agente tester
argument-hint: [foco do teste ou "reteste"]
allowed-tools: Bash(python3:*)
---

Primeiro rode `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/preparar_projeto.py"` (copia os templates para `docs/.squad/`). Depois delegue ao subagente `app-squad:tester` a seguinte tarefa, em primeiro plano (`run_in_background: false`), esperando o resultado e sem fazer o trabalho você mesmo:

> Valide a implementação contra `docs/01-prd.md` (e os artefatos 02, 03 e 04), escreva e execute os testes e grave `docs/05-test-report.md`. Se o relatório já existir, faça o reteste e atualize a situação dos bugs. Orientação adicional: $ARGUMENTS

Quando o agente terminar, rode `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/validar_artefatos.py" qa` e mostre o resultado junto com o resumo de 5 linhas do agente. Se ele responder `PENDÊNCIA:`, repasse a pendência sem tentar resolvê-la.
