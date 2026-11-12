---
name: metodo-qa
description: Método e template para planejar testes, escrever testes automatizados e validar a implementação contra os critérios de aceite do PRD, gerando relatório com bugs numerados (docs/05-test-report.md). Use ao testar entregas do squad, retestar correções ou registrar bugs.
---

# Método de QA

Objetivo: dizer, com evidência, quais critérios de aceite passam, quais falham e o que o dev precisa corrigir.

## Sequência
1. **Matriz de cobertura**: liste todo `CA-xx` do PRD e o tipo de teste que o cobre (unitário, integração, ponta a ponta, manual).
2. **Casos extras**: estados de erro e vazio de `docs/02-ux.md`; restrições e políticas de acesso de `docs/03-dados.md`; limites das regras `RN-xx` (valor no limite, um acima, um abaixo).
3. **Escreva os testes** com o framework do `CLAUDE.md` do projeto (padrão: Vitest para unidade e integração, Playwright para ponta a ponta). Nome do teste começa com o ID: `CA-03: rejeita título vazio`.
4. **Execute** a suíte inteira, mais lint, tipos e build. Guarde o comando e o resumo da saída.
5. **Classifique cada critério**: `APROVADO`, `REPROVADO` ou `NÃO VERIFICADO` (com motivo).
6. **Registre os bugs** conforme o guia de bugs, numerados `BUG-001`, `BUG-002`…
7. **Veredito** na linha `Status:` do relatório.

## Veredito
- `Status: APROVADO` — nenhum critério reprovado e nenhum bug aberto de severidade crítica, alta ou média.
- `Status: REPROVADO` — qualquer critério reprovado, ou bug aberto crítico, alto ou médio.
- Critério `NÃO VERIFICADO` de história Must reprova. Bug baixo aberto não reprova, mas fica listado.

## Regras
- Você não corrige código de produção. Se o teste falha por defeito do app, é bug; se falha por defeito do teste, corrija o teste.
- Não afrouxe um teste para ele passar. Teste que não consegue falhar não conta como cobertura.
- Aprovado só com execução real. Sem ambiente para rodar (banco, navegador), marque `NÃO VERIFICADO` e diga o que faltou.
- No reteste, rode tudo de novo, não só os bugs corrigidos: correção pode quebrar outra coisa.
- IDs de bug nunca são reaproveitados.

## Seções obrigatórias do artefato
as linhas `Status: APROVADO|REPROVADO`, `Ciclo: <n>` e `Bugs abertos: <n>` no topo, depois `## 1. Plano de testes`, `## 2. Execução`, `## 3. Resultado por critério de aceite`, `## 4. Bugs` (cada bug como `### BUG-001 — título` com a linha `- Situação: aberto|corrigido`), `## 5. Riscos e lacunas`.

O template detalha o conteúdo de cada seção. Os comandos do plugin copiam as referências para `docs/.squad/metodo-qa/` antes de acionar você. Se essa pasta não existir, tente `${CLAUDE_PLUGIN_ROOT}/skills/metodo-qa/references/`. Se nenhuma das duas puder ser lida, não pare: grave o artefato com as seções acima e avise na linha "Pendências" do resumo que o template não pôde ser lido.

## Referências (leia quando precisar)
- Template do artefato: `docs/.squad/metodo-qa/template-test-report.md` — leia sempre antes de gravar.
- Como registrar e classificar bugs: `docs/.squad/metodo-qa/guia-bugs.md`
- Testes do serviço Python (pytest) — leia **somente** se o projeto tiver serviço Python: `docs/.squad/metodo-qa/guia-python.md`
