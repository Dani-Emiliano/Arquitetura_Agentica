# Guia de eventos de tracking

## Nome
- Formato `objeto_acao`, em `snake_case`, verbo no passado: `tarefa_criada`, `tarefa_concluida`, `lista_filtrada`.
- Um evento por ação de negócio concluída, não por clique. "Clicou em salvar" não é evento; "tarefa criada" é.
- Nunca coloque valor variável no nome (`filtro_pendentes_aplicado` → `lista_filtrada` com propriedade `filtro`).

## Propriedades
- Padrão em todo evento: `user_id` (id interno, nunca e-mail), `occurred_at`, `plataforma`, `versao_app`.
- Específicas: só as que uma métrica usa. Tipos simples (texto curto de lista fechada, número, booleano).
- Proibido: nome, e-mail, telefone, texto digitado pelo usuário, token.

## Onde disparar
- No servidor, depois que a gravação deu certo, sempre que possível: não se perde com bloqueador nem com erro de rede.
- No cliente, só para o que não chega ao servidor (visualização de tela, filtro local).

## Qualidade
- Cada evento tem dono (uma métrica) e um teste: fazer a ação gera exatamente um evento.
- Evento sem métrica é removido. Métrica sem evento ou tabela é pendência.

## Métricas comuns
| Métrica | Fórmula |
|---|---|
| Ativação | usuários que fizeram a ação-chave em até 24 h do cadastro ÷ cadastros |
| Retenção D7 | usuários ativos no 7º dia ÷ usuários da coorte |
| Taxa de conclusão | itens concluídos ÷ itens criados, no período |
| Tempo até valor | mediana entre cadastro e primeira ação-chave |
