# Dados — <nome do app ou funcionalidade>

> Artefato 03 do squad. Autor: analista-dados. Entrada: docs/01-prd.md (versão <n>). Data: <aaaa-mm-dd>.
> SQL deste documento: não executado.

## 1. Modelo de dados
```mermaid
erDiagram
  USERS ||--o{ ITEMS : possui
```

### Tabela: <nome>
| Coluna | Tipo | Nulo | Padrão | Restrição | Origem |
|---|---|---|---|---|---|
| id | uuid | não | gen_random_uuid() | PK | — |
| <coluna> | <tipo> | <sim/não> | <...> | <CHECK / FK / UNIQUE> | RN-01 |

```sql
-- DDL proposto
create table <nome> (...);
```

### Acesso e segurança
| Tabela | Quem lê | Quem grava | Política |
|---|---|---|---|
| <nome> | <...> | <...> | <RLS / regra> |

### Índices
| Índice | Tabela (colunas) | Consulta que justifica |
|---|---|---|

## 2. Métricas
| Métrica | Definição | Fórmula | Fonte |
|---|---|---|---|
| <nome> (principal) | <o que mede> | <cálculo> | <tabela ou evento> |

## 3. Eventos de tracking
| Evento | Quando dispara | Propriedades | Métrica que alimenta |
|---|---|---|---|
| <objeto_acao> | <gatilho> | <prop: tipo> | <métrica> |

## 4. Queries e dashboards
### Query: <métrica>
```sql
select ...;
```

### Dashboards
| Painel | Visualização | Query | Para quem |
|---|---|---|---|

## 5. Privacidade e retenção
- **Dados pessoais**: <quais, por quê>
- **Retenção e exclusão**: <...>

## 6. Premissas e pendências
- **Premissas**: <lista>
- **Pendências para o PRD**: <lista, ou "nenhuma">
