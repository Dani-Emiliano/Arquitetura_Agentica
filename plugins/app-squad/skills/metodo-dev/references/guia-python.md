# Guia do serviço Python (opcional)

Use somente quando o `CLAUDE.md` do projeto declarar um serviço Python. O app continua sendo Next.js + Supabase; o Python entra para o que o Next não faz bem: IA/ML, processamento pesado de dados, jobs longos.

## Quando NÃO criar
- CRUD, autenticação, validação de formulário, consulta simples: fica no Next.js / Supabase.
- Se o PRD não pede nada da lista acima, não crie o serviço, mesmo que o `CLAUDE.md` permita.

## Estrutura
```
services/api/
├── pyproject.toml        # dependências e configuração do ruff/pytest
├── app/
│   ├── main.py           # FastAPI(), inclui os routers
│   ├── routers/          # um arquivo por recurso
│   ├── schemas.py        # modelos Pydantic de entrada e saída
│   ├── services/         # regra de negócio, sem FastAPI dentro
│   └── settings.py       # pydantic-settings lendo variáveis de ambiente
└── tests/
```

## Convenções
- Python 3.12+, tipagem em tudo, `ruff check` e `ruff format` limpos.
- Dependências com `uv` (ou o gerenciador definido no `CLAUDE.md`); nunca `pip install` solto sem registrar no `pyproject.toml`.
- Toda entrada e saída de rota tem schema Pydantic; as regras `RN-xx` são validadas ali.
- Rota fina, regra em `services/`. Função de regra não importa FastAPI.
- Erros: `HTTPException` com `detail` em português e o mesmo texto da microcopy quando for exibido ao usuário.

## Integração com Next.js e Supabase
- O navegador nunca chama o serviço Python direto: chama uma rota do Next, que repassa. Assim não há CORS nem chave exposta.
- Autenticação: o Next envia o JWT do Supabase no cabeçalho `Authorization`; o serviço valida o token e usa o `sub` como `user_id`.
- Acesso ao banco: com o token do usuário, para a RLS continuar valendo. Chave `service_role` só em job que realmente precisa, e registrado nas notas.
- URL do serviço em variável de ambiente (`PY_API_URL`), com valor de exemplo em `.env.example`.

## Rodar
```bash
cd services/api
uv sync
uv run uvicorn app.main:app --reload --port 8000
uv run ruff check . && uv run pytest
```

## Commits
Escopo `api` nas mensagens: `feat(api): resume tarefas da semana [US-07]`.
