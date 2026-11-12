# Testes do serviço Python (opcional)

Use somente quando o projeto tiver `services/api/` (ou o caminho declarado no `CLAUDE.md`).

## Ferramentas
- `pytest` para tudo; `httpx` com `fastapi.testclient.TestClient` para as rotas.
- `ruff check` entra na execução junto com lint e tipos do front.

## O que cobrir
| Alvo | Como |
|---|---|
| Regra em `app/services/` | teste unitário direto na função, com os limites das `RN-xx` |
| Rota | `TestClient`: 200 no caminho feliz, 422 para entrada inválida, 401 sem token, 403/404 para recurso de outro usuário |
| Schema | entrada no limite, um acima, um abaixo |
| Integração Next → Python | um teste ponta a ponta por critério que atravessa os dois serviços |

## Convenções
- Arquivo `tests/test_<recurso>.py`; função `test_ca03_rejeita_titulo_vazio` — o ID do critério no nome.
- Chamadas externas (modelo de IA, API de terceiros) sempre simuladas; teste não depende de rede.
- Autenticação nos testes: sobrescreva a dependência que valida o JWT (`app.dependency_overrides`) em vez de gerar token real.
- Banco: use o banco de teste do projeto; cada teste limpa o que criou.

## Rodar
```bash
cd services/api
uv run ruff check .
uv run pytest -q
```
Cole o resumo do pytest na seção "Execução" do relatório, separado do resultado dos testes do front.
