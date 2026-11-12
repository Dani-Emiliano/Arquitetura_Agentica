# Exemplo: smoke-todo

App de lista de tarefas (Next.js + Supabase) gerado pelo teste de fumaça do plugin `app-squad` com:

```
/app-squad:squad app de lista de tarefas
```

O `CLAUDE.md` deste exemplo descreve o ambiente do teste: sem Docker, então sem Supabase local; as migrations rodam num Postgres 16 local com um substituto de `auth.uid()` e o Auth é simulado nos testes de integração.

## Resultado de cada etapa

| Etapa | Agente | Artefato | Resultado |
|---|---|---|---|
| 1. Negócio | negocio-funcional | `docs/01-prd.md` | 5 histórias, 10 regras, 22 critérios de aceite |
| 2. UX (em paralelo) | ux | `docs/02-ux.md` | 3 telas + diálogo, 6 fluxos Mermaid, estados, a11y, microcopy |
| 2. Dados (em paralelo) | analista-dados | `docs/03-dados.md` | tabelas `tasks` e `analytics_events`, RLS, 5 métricas, 5 eventos |
| 3. Dev | dev-fullstack | código + `docs/04-dev-notes.md` | US-01 a US-05, um commit por história |
| 4. QA (ciclo 1) | tester | `docs/05-test-report.md` | 150 testes, 148 passam; 22/22 critérios passam; **REPROVADO** por BUG-001 (média) e BUG-002 (baixa) |
| 5. Correção (ciclo 1) | dev-fullstack | código | BUG-001 corrigido (commit `9633cdc`) |

## Estado: ciclo de correção incompleto
O limite de uso da conta foi atingido durante o ciclo 1. Ficaram pendentes: a correção do BUG-002, o reteste e o resumo final do orquestrador. Por isso o relatório de testes ainda mostra os dois bugs como `aberto` (o BUG-001 já tem correção commitada, mas não foi retestado).

Para concluir, numa cópia deste exemplo com o plugin instalado:

```bash
claude -p "/app-squad:squad continuar" --permission-mode acceptEdits --allowedTools "Bash"
```

## Histórico de commits do teste
Este exemplo foi copiado sem o `.git` do projeto original. Os commits feitos pelo squad, em ordem:

| Commit | Mensagem |
|---|---|
| `ad8bb4a` | chore: adiciona CLAUDE.md do projeto |
| `231bcbd` | chore: libera leitura do plugin e Bash para o teste de fumaça |
| `4a1a48f` | chore: remove permissões de projeto do teste de fumaça |
| `12a3da9` | docs: adiciona PRD, UX e dados do smoke-todo |
| `5317a64` | chore: cria esqueleto Next.js com TypeScript, ESLint e Vitest |
| `5af24d4` | db: cria tabela tasks com RLS por usuário [RN-03] |
| `8efd8b7` | db: cria tabela analytics_events só de inserção [RN-10] |
| `7491a16` | feat(acesso): cadastra, entra e sai com e-mail e senha [US-01] |
| `1859269` | feat(tarefas): cria tarefa pelo formulário [US-02] |
| `f1bc996` | feat(tarefas): lista tarefas com estados vazio, carregando e erro [US-03] |
| `3efe63f` | feat(tarefas): conclui e reabre tarefa pela caixa de seleção [US-04] |
| `63ae53c` | feat(tarefas): exclui tarefa com diálogo de confirmação [US-05] |
| `bb8b828` | docs: registra notas de desenvolvimento do MVP |
| `f293c4a` | test: adiciona testes de integração com Postgres local, Auth simulado e HTML renderizado [CA-01 a CA-22] |
| `72afe6f` | docs: registra relatório de testes do ciclo 1 [BUG-001, BUG-002] |
| `9633cdc` | fix(acesso): encerra a sessão local quando o provedor falha ao sair [BUG-001] |

Os três primeiros são de preparação do teste (feitos à mão); os demais foram feitos pelos agentes.
