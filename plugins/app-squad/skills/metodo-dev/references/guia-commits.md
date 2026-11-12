# Guia de commits

## Tamanho
- Um commit = uma fatia que compila e passa no lint. Regra prática: dá para descrever em uma linha sem "e".
- Esqueleto do projeto, migration, cada história e cada correção de bug ficam em commits separados.
- Arquivo gerado (lockfile, tipos gerados) entra junto com a mudança que o causou.

## Mensagem
Formato Conventional Commits, em português, no imperativo, até 72 caracteres na primeira linha:

```
<tipo>(<escopo opcional>): <o que muda> [<ID>]
```

| Tipo | Quando |
|---|---|
| feat | funcionalidade de uma história (`[US-02]`) |
| fix | correção de bug (`[BUG-003]`) |
| chore | esqueleto, configuração, dependências |
| db | migration ou política de acesso |
| test | só testes |
| docs | só documentação |
| refactor | sem mudança de comportamento |

Exemplos:
```
chore: cria esqueleto Next.js com TypeScript e ESLint
db: cria tabela tasks com RLS por usuário [RN-01]
feat(tarefas): cria tarefa pelo formulário [US-01]
fix(tarefas): rejeita título acima de 120 caracteres [BUG-002]
```

## Antes de commitar
1. Lint, tipos e build passam.
2. `git status` não mostra `.env*` com segredo, `node_modules` nem artefato de build.
3. `git add` com caminhos explícitos, não `git add -A` às cegas.

## Não faça
- `git push`, `--force`, `--amend` em commit que já existia, `--no-verify`.
- Commit "wip" ou "ajustes".
