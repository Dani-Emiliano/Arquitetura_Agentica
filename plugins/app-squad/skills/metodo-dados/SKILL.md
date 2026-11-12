---
name: metodo-dados
description: Método e template para definir modelo de dados, métricas de produto, eventos de tracking e queries/dashboards a partir do PRD (docs/03-dados.md). Use ao modelar tabelas, definir KPIs, planejar eventos ou escrever queries de acompanhamento.
---

# Método de dados

Objetivo: o dev cria o banco sem adivinhar, e o produto consegue medir se a funcionalidade deu certo.

## Sequência
1. **Entidades**: tire do PRD os substantivos que precisam persistir. Diagrama `erDiagram` em Mermaid.
2. **Tabelas**: colunas, tipo, nulo, padrão, restrições. Toda regra `RN-xx` com valor concreto vira `CHECK`, `UNIQUE`, `NOT NULL` ou chave estrangeira quando o banco consegue garantir.
3. **Acesso**: quem lê e quem grava cada tabela. Em Supabase, escreva as políticas de RLS.
4. **Índices**: só os justificados por uma consulta descrita no documento.
5. **Métricas**: de 3 a 6, cada uma com definição, fórmula e fonte. Uma delas é a métrica principal ligada ao "resultado esperado" do PRD.
6. **Eventos de tracking**: nome, quando dispara, propriedades. Só eventos que alimentam uma métrica listada.
7. **Queries e dashboards**: SQL de cada métrica e a lista de painéis.

## Regras
- Nomes em `snake_case`, tabelas no plural, chaves `id` (uuid) e `created_at`/`updated_at`, salvo convenção diferente no `CLAUDE.md` do projeto.
- Cada tabela e restrição cita `RN-xx` ou `US-xx`. Coluna sem origem no PRD não entra.
- Dado pessoal: diga qual é, por que é necessário e por quanto tempo fica. Evento não leva dado pessoal nem texto livre do usuário.
- SQL válido para o banco do projeto, marcado como "não executado".
- Se já existir schema no repositório, proponha mudança incremental e diga se é compatível com os dados existentes.

## Seções obrigatórias do artefato
`## 1. Modelo de dados`, `## 2. Métricas`, `## 3. Eventos de tracking`, `## 4. Queries e dashboards`, `## 5. Privacidade e retenção`, `## 6. Premissas e pendências`.

O template detalha o conteúdo de cada seção. Os comandos do plugin copiam as referências para `docs/.squad/metodo-dados/` antes de acionar você. Se essa pasta não existir, tente `${CLAUDE_PLUGIN_ROOT}/skills/metodo-dados/references/`. Se nenhuma das duas puder ser lida, não pare: grave o artefato com as seções acima e avise na linha "Pendências" do resumo que o template não pôde ser lido.

## Referências (leia quando precisar)
- Template do artefato: `docs/.squad/metodo-dados/template-dados.md` — leia sempre antes de gravar.
- Convenções de nomes e propriedades de eventos: `docs/.squad/metodo-dados/guia-eventos.md`
