# app-squad

Plugin do Claude Code com uma equipe de 5 agentes que leva uma ideia de app até código testado. Cada agente lê os artefatos anteriores em `docs/` e grava só o seu; esses arquivos são o contrato entre as etapas.

```
ideia → negocio-funcional → ┬ ux ────────────┬→ dev-fullstack → tester ─┬→ resumo
          docs/01-prd.md    └ analista-dados ┘   código +         docs/05 │
                              docs/02 e 03       docs/04        bugs? ────┘ (volta ao dev, máx. 3 ciclos)
```

| Agente | Entrega | Tools |
|---|---|---|
| `negocio-funcional` | `docs/01-prd.md`: PRD, histórias, regras, critérios de aceite | Read, Glob, Grep, Write, Edit |
| `ux` | `docs/02-ux.md`: fluxos, wireframes, estados, acessibilidade, microcopy | Read, Glob, Grep, Write, Edit |
| `analista-dados` | `docs/03-dados.md`: modelo de dados, métricas, eventos, queries | Read, Glob, Grep, Write, Edit |
| `dev-fullstack` | código + `docs/04-dev-notes.md` | + Bash |
| `tester` | testes + `docs/05-test-report.md` com bugs numerados | + Bash |

O índice completo (agente, skills, referências, entrada, saída) está em `plugins/app-squad/registry.csv`.

## Projeto de vídeos

O projeto em [`Video creation`](./Video%20creation/README.md) é independente do plugin `app-squad`. No Copilot Chat, converse apenas com o Orquestrador de vídeo: ele coordena três especialistas e traz as dúvidas e aprovações. O projeto também inclui um orquestrador Python separado para o Microsoft Foundry. Consulte o [passo a passo em HTML](./Video%20creation/guia-fluxo-video.html).

## Instalar pelo GitHub

```bash
claude plugin marketplace add Dani-Emiliano/Arquitetura_Agentica
```

```bash
claude plugin install app-squad@app-squad-marketplace
```

## Instalar pelo marketplace local

Este repositório é o marketplace; o plugin fica em `plugins/app-squad/`. Requisitos: Claude Code e, para a validação automática dos artefatos, `python3`.

```bash
claude plugin marketplace add /caminho/para/app-squad-marketplace
```

```bash
claude plugin install app-squad@app-squad-marketplace
```

```bash
claude plugin details app-squad
```

Dentro de uma sessão, o equivalente é `/plugin marketplace add /caminho/para/app-squad-marketplace` e `/plugin install app-squad@app-squad-marketplace`.

Como o marketplace foi adicionado por caminho local, o Claude Code lê os arquivos direto desta pasta: edições valem na próxima sessão ou após `/reload-plugins`.

Para compartilhar com o time, suba este repositório para um git e cada pessoa roda `claude plugin marketplace add <dono>/<repo>`.

## Usar em um projeto novo

1. Crie a pasta do projeto e inicie o git.
2. Copie `plugins/app-squad/templates/CLAUDE.md` para a raiz do projeto e preencha stack, comandos, convenções e definição de pronto. O que estiver nesse arquivo prevalece sobre os padrões do plugin (Next.js + Supabase).
3. Abra o Claude Code na pasta e rode:

```
/app-squad:squad app de lista de tarefas com login
```

Comandos de plugin sempre levam o prefixo do plugin; não existe `/squad` sem prefixo.

| Comando | O que faz |
|---|---|
| `/app-squad:squad <ideia>` | Fluxo completo, com até 3 ciclos dev ↔ tester |
| `/app-squad:squad continuar` | Retoma na primeira etapa cujo artefato falta ou falha na validação (use depois de resolver uma pendência ou de uma interrupção) |
| `/app-squad:negocio <ideia>` | Só o PRD |
| `/app-squad:ux` | Só UX (exige o PRD) |
| `/app-squad:dados` | Só dados (exige o PRD) |
| `/app-squad:dev` | Implementa ou corrige bugs (exige 01, 02 e 03) |
| `/app-squad:qa` | Testa ou retesta (exige 01, 04 e o código) |

Os agentes também são acionados por delegação automática quando o pedido casa com a descrição deles ("escreve o PRD disso", "testa contra os critérios de aceite"), ou explicitamente com `@agent-app-squad:tester`.

Se faltar a entrada de uma etapa, o agente não grava nada e devolve `PENDÊNCIA:` dizendo o que falta e quem resolve.

### Templates no projeto (`docs/.squad/`)
Todo comando do plugin começa rodando `scripts/preparar_projeto.py`, que copia os templates e guias das skills para `docs/.squad/` e põe essa pasta no `.gitignore`. Os agentes leem dali, então não é preciso liberar leitura da pasta do plugin. A cópia é refeita a cada execução e sempre reflete a versão instalada. Se um agente for acionado sem os comandos (delegação automática) e não conseguir ler o template, ele segue as seções obrigatórias listadas no `SKILL.md` e avisa no resumo.

### Permissões
- Os dois scripts Python do plugin já vêm pré-aprovados nos comandos.
- O dev e o tester rodam `npm`, `git`, `psql` etc. Em sessão interativa o Claude Code pede aprovação a cada comando novo.
- No modo não interativo (`claude -p`), comando sem aprovação é negado e o agente devolve pendência. Libere o Bash na chamada:

```bash
claude -p "/app-squad:squad <ideia>" --permission-mode acceptEdits --allowedTools "Bash"
```

### Validar os artefatos à mão

```bash
python3 /caminho/para/app-squad-marketplace/plugins/app-squad/scripts/validar_artefatos.py todas
```

Confere se cada artefato existe e tem as seções do template e, no relatório de testes, se todo `CA-xx` do PRD tem resultado, se há a linha `Status:` e quantos bugs estão abertos. Sai com código 1 se houver problema.

### Python nos apps (opcional)
A stack padrão não tem Python. Se um app precisar (IA/ML, processamento pesado, jobs), preencha a seção "Serviço Python" do `CLAUDE.md` do projeto: o dev e o tester passam a seguir `guia-python.md` (FastAPI em `services/api/`, `pytest`, `ruff`).

## Evoluir os agentes

| Quero mudar | Onde |
|---|---|
| Quando um agente é acionado | `description` no frontmatter de `agents/<agente>.md` |
| O que o agente pode fazer | `tools` e `model` no mesmo frontmatter |
| Contrato, verificação de entrada, resumo final | corpo de `agents/<agente>.md` |
| Como o papel trabalha (método) | `skills/metodo-<papel>/SKILL.md` — mantenha enxuto |
| Formato do artefato | `skills/metodo-<papel>/references/template-*.md` |
| Material de consulta | novo arquivo em `references/`, citado no `SKILL.md` com "leia quando…" |
| Ordem, paralelismo, número de ciclos | `commands/squad.md` |
| Seções obrigatórias conferidas | `ETAPAS` em `scripts/validar_artefatos.py` e a lista "Seções obrigatórias" do `SKILL.md` |
| O que é copiado para o projeto | `scripts/preparar_projeto.py` (copia todo `.md` de `skills/*/references/`) |

Regras para não quebrar o fluxo:
- Mudou o título de uma seção num template? Mude também em `scripts/validar_artefatos.py` e na lista "Seções obrigatórias" do `SKILL.md` correspondente.
- Arquivo novo em `references/` não precisa de cópia manual: `preparar_projeto.py` leva tudo para `docs/.squad/<skill>/` na próxima execução. No `SKILL.md`, cite-o por esse caminho.
- A linha `Status:` e as linhas `Situação:` do relatório de testes são lidas pelo orquestrador e pelo validador; mantenha o formato.
- Nenhum agente recebe a tool `Agent`: quem orquestra é a sessão principal, via `commands/squad.md`.
- No campo `skills` dos agentes, a skill do plugin é referenciada com o prefixo (`app-squad:metodo-ux`).
- Agente novo: crie `agents/<nome>.md`, uma skill `metodo-<nome>` com template, um comando em `commands/`, uma linha em `registry.csv`, uma etapa em `squad.md` e uma entrada em `ETAPAS`.
- Atualize `version` em `plugins/app-squad/.claude-plugin/plugin.json` a cada mudança distribuída por git; quem instalou só recebe a atualização quando a versão muda.

Depois de editar:

```bash
claude plugin validate ./plugins/app-squad
```

```bash
claude plugin validate .
```

E rode um teste de fumaça numa pasta vazia: `/app-squad:ux` sem PRD deve devolver pendência; `/app-squad:squad <ideia pequena>` deve gerar os cinco artefatos.

## Exemplo
`exemplos/smoke-todo/` é o app gerado pelo teste de fumaça (`/app-squad:squad app de lista de tarefas`), com os cinco artefatos em `docs/` e o resultado de cada etapa no README dele.

## Estrutura

```
.claude-plugin/marketplace.json
plugins/app-squad/
├── .claude-plugin/plugin.json
├── registry.csv
├── agents/      negocio-funcional, ux, analista-dados, dev-fullstack, tester
├── skills/      metodo-negocio, metodo-ux, metodo-dados, metodo-dev, metodo-qa (SKILL.md + references/)
├── commands/    squad, negocio, ux, dados, dev, qa
├── scripts/     preparar_projeto.py, validar_artefatos.py
└── templates/   CLAUDE.md (modelo por projeto)
exemplos/smoke-todo/   app gerado pelo teste de fumaça
```
