---
name: metodo-negocio
description: Método e template para transformar uma ideia de app em PRD com histórias de usuário, regras de negócio e critérios de aceite testáveis (docs/01-prd.md). Use ao escrever ou revisar um PRD, levantar requisitos ou redigir critérios de aceite.
---

# Método de negócio e funcional

Objetivo: um PRD curto que UX, dados, dev e QA consigam executar sem perguntar nada de volta.

## Sequência
1. **Problema antes da solução.** Uma frase para: quem é o usuário, que problema tem hoje, como saberemos que foi resolvido.
2. **Escopo em três listas**: dentro do MVP, fora do MVP, futuro. O que não está em "dentro" não será construído.
3. **Histórias de usuário** `US-01`, `US-02`…: "Como <persona>, quero <ação>, para <benefício>". Uma ação por história. Prioridade Must / Should / Could.
4. **Regras de negócio** `RN-01`…: limites, validações, permissões, cálculos. Cada uma com valor concreto (ex.: "título de 1 a 120 caracteres"), nunca "tamanho razoável".
5. **Critérios de aceite** `CA-01`…: formato Dado / Quando / Então, cada um ligado a uma história. Inclua o caminho feliz e ao menos um caso de erro por história Must.
6. **Requisitos não funcionais** só os que mudam decisão: desempenho, segurança, privacidade, acessibilidade.
7. **Premissas e pendências**: tudo o que você assumiu, e as perguntas que só o dono do produto responde.

## Regras
- IDs são estáveis: nunca renumere `US`, `RN` ou `CA` numa revisão; acrescente no fim e marque os removidos como `(removido)`.
- Um critério é testável quando um teste automatizado consegue dar aprovado ou reprovado sem interpretação.
- Tamanho do MVP: de 3 a 8 histórias. Mais que isso, mova para "futuro".
- Não escolha tecnologia, tela ou tabela: isso é dos outros papéis.

## Seções obrigatórias do artefato
`## 1. Visão geral`, `## 2. Personas`, `## 3. Escopo`, `## 4. Histórias de usuário`, `## 5. Regras de negócio`, `## 6. Critérios de aceite`, `## 7. Requisitos não funcionais`, `## 8. Premissas e pendências`.

O template detalha o conteúdo de cada seção. Os comandos do plugin copiam as referências para `docs/.squad/metodo-negocio/` antes de acionar você. Se essa pasta não existir, tente `${CLAUDE_PLUGIN_ROOT}/skills/metodo-negocio/references/`. Se nenhuma das duas puder ser lida, não pare: grave o artefato com as seções acima e avise na linha "Pendências" do resumo que o template não pôde ser lido.

## Referências (leia quando precisar)
- Template do artefato: `docs/.squad/metodo-negocio/template-prd.md` — leia sempre antes de gravar.
- Como escrever critérios de aceite testáveis, com exemplos bons e ruins: `docs/.squad/metodo-negocio/guia-criterios-aceite.md`
