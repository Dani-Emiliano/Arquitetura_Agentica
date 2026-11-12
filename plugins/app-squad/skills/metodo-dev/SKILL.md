---
name: metodo-dev
description: Método e template para implementar um app a partir de PRD, UX e dados, com fatias por história, commits pequenos e notas de desenvolvimento (docs/04-dev-notes.md). Use ao implementar funcionalidades do squad ou corrigir bugs do relatório de testes.
---

# Método de desenvolvimento

Objetivo: código que atende aos critérios de aceite, em passos pequenos que dá para revisar e reverter.

## Stack
A stack vem do `CLAUDE.md` do projeto. Sem ele, o padrão é **Next.js (App Router, TypeScript) + Supabase (Postgres, Auth, RLS)**. Não troque de stack nem adicione dependência grande sem registrar em "Decisões técnicas".

## Sequência
1. **Plano de fatias**: ordene as histórias Must do PRD; cada fatia entrega uma história de ponta a ponta (banco → servidor → tela).
2. **Base**: se o projeto estiver vazio, crie o esqueleto mínimo da stack e faça o primeiro commit só com isso.
3. **Banco**: migrations a partir de `docs/03-dados.md`, na ordem do documento. Divergiu do documento? Registre o motivo.
4. **Por fatia**: implemente, cubra os estados de `docs/02-ux.md` (vazio, carregando, erro, sucesso) e use a microcopy exatamente como está lá.
5. **Antes de cada commit**: lint, verificação de tipos e build (ou os comandos do `CLAUDE.md`). Não commite quebrado.
6. **Commit pequeno** por fatia ou por bug. Mensagem conforme o guia de commits.
7. **Notas**: preencha `docs/04-dev-notes.md` com a tabela de rastreabilidade `CA → arquivos`.

## Regras
- Só o que está no PRD. Ideia nova vai para "Desvios e pendências", não para o código.
- Validação das regras `RN-xx` no servidor (e no banco, quando o documento de dados previr); a do cliente é conforto.
- Sem segredo no repositório: variáveis em `.env.local`, com `.env.example` versionado.
- Eventos de tracking do documento de dados: implemente os que tiverem destino configurado; os demais, deixe a chamada isolada numa função e registre.
- Testes são do tester. Você pode escrever testes unitários do que for lógica pura, mas não substitui a validação dele.
- Não use `git push`, não reescreva histórico e não commite na branch principal se o `CLAUDE.md` do projeto pedir branch.

## Seções obrigatórias do artefato
`## 1. O que foi implementado`, `## 2. Como rodar`, `## 3. Decisões técnicas`, `## 4. Rastreabilidade`, `## 5. Desvios e pendências`, `## 6. Correções`.

O template detalha o conteúdo de cada seção. Os comandos do plugin copiam as referências para `docs/.squad/metodo-dev/` antes de acionar você. Se essa pasta não existir, tente `${CLAUDE_PLUGIN_ROOT}/skills/metodo-dev/references/`. Se nenhuma das duas puder ser lida, não pare: grave o artefato com as seções acima e avise na linha "Pendências" do resumo que o template não pôde ser lido.

## Referências (leia quando precisar)
- Template do artefato: `docs/.squad/metodo-dev/template-dev-notes.md` — leia sempre antes de gravar.
- Padrão de commits: `docs/.squad/metodo-dev/guia-commits.md`
- Serviço Python (FastAPI) — leia **somente** se o `CLAUDE.md` do projeto declarar um serviço Python: `docs/.squad/metodo-dev/guia-python.md`
