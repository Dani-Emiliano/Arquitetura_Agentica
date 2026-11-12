---
name: metodo-ux
description: Método e template para especificar a experiência de um app a partir do PRD — fluxos em Mermaid, wireframes em texto, estados de tela, acessibilidade e microcopy (docs/02-ux.md). Use ao desenhar fluxos, telas, estados ou textos de interface.
---

# Método de UX

Objetivo: o dev implementa as telas sem inventar comportamento, e o QA sabe o que cada estado deve mostrar.

## Sequência
1. **Mapa de telas**: lista de telas com rota e as histórias `US-xx` que cada uma atende. Prefira menos telas.
2. **Fluxos** em Mermaid (`flowchart TD`), um por jornada principal, incluindo o desvio de erro.
3. **Wireframes em texto**: um bloco de caixas ASCII por tela, mostrando hierarquia e ordem dos elementos — não estética.
4. **Estados** por tela: vazio, carregando, erro, sucesso e, quando existir, sem permissão. Diga o que aparece em cada um.
5. **Componentes e interações**: o que cada controle faz, validação na hora ou no envio, o que acontece com o foco depois da ação.
6. **Acessibilidade**: percorra o checklist e registre só o que é específico destas telas.
7. **Microcopy**: tabela com chave, texto final e onde aparece. As mensagens de erro citadas nos `CA` do PRD entram com o mesmo texto.

## Regras
- Cada tela e cada fluxo cita `US-xx` e `CA-xx`. Critério sem tela que o atenda é uma lacuna: registre.
- Não mude requisito. Discordância vai para "Pendências para o PRD".
- Textos em português do Brasil, tratamento "você", botões com verbo ("Adicionar tarefa", não "OK").
- Mobile primeiro: descreva a tela estreita e diga o que muda na larga.
- Siga a biblioteca de componentes do `CLAUDE.md` do projeto; não invente componente novo se um existente serve.

## Seções obrigatórias do artefato
`## 1. Mapa de telas`, `## 2. Fluxos`, `## 3. Telas e wireframes`, `## 4. Estados`, `## 5. Acessibilidade`, `## 6. Microcopy`, `## 7. Premissas e pendências para o PRD`.

O template detalha o conteúdo de cada seção. Os comandos do plugin copiam as referências para `docs/.squad/metodo-ux/` antes de acionar você. Se essa pasta não existir, tente `${CLAUDE_PLUGIN_ROOT}/skills/metodo-ux/references/`. Se nenhuma das duas puder ser lida, não pare: grave o artefato com as seções acima e avise na linha "Pendências" do resumo que o template não pôde ser lido.

## Referências (leia quando precisar)
- Template do artefato: `docs/.squad/metodo-ux/template-ux.md` — leia sempre antes de gravar.
- Checklist de acessibilidade (WCAG 2.1 AA resumido): `docs/.squad/metodo-ux/checklist-acessibilidade.md`
