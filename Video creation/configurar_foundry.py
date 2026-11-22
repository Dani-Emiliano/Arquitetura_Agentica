"""Configura os agentes descritos em projeto-videos.md no Microsoft Foundry."""

import argparse
from pathlib import Path
import re
import sys


DOCUMENTO = Path(__file__).with_name("projeto-videos.md")
NOMES = ("video-roteirista", "video-diretor-midia", "video-revisor")
ENDPOINT_FOUNDRY = re.compile(
    r"https://[a-zA-Z0-9-]+\.services\.ai\.azure\.com/api/projects/[a-zA-Z0-9_-]+/?"
)


def carregar_instrucoes():
    documento = DOCUMENTO.read_text(encoding="utf-8")
    instrucoes = {}
    for nome in NOMES:
        blocos = re.findall(
            rf"^### `{re.escape(nome)}`\n\n```text\n(.*?)\n```$",
            documento,
            flags=re.MULTILINE | re.DOTALL,
        )
        if len(blocos) != 1 or not blocos[0].strip():
            raise ValueError(f"Esperado um bloco de instruções para {nome} em {DOCUMENTO.name}.")
        instrucoes[nome] = blocos[0].strip()
    return instrucoes


def configurar(endpoint, modelo, instrucoes):
    from azure.ai.projects import AIProjectClient
    from azure.ai.projects.models import PromptAgentDefinition
    from azure.core.exceptions import HttpResponseError
    from azure.identity import AzureCliCredential

    with AzureCliCredential() as credencial, AIProjectClient(
        endpoint=endpoint, credential=credencial
    ) as projeto:
        projeto.deployments.get(modelo)

        ausentes = []
        divergentes = []
        for nome, prompt in instrucoes.items():
            try:
                atual = projeto.agents.get(nome).versions.latest
            except HttpResponseError as erro:
                if erro.status_code != 404:
                    raise
                ausentes.append(nome)
                continue

            definicao = atual.definition
            if (
                isinstance(definicao, PromptAgentDefinition)
                and definicao.model == modelo
                and (definicao.instructions or "").strip() == prompt
                and not definicao.tools
            ):
                print(f"Reaproveitado: {nome}, versão {atual.version}.")
            else:
                divergentes.append(nome)

        if divergentes:
            nomes = ", ".join(divergentes)
            raise ValueError(f"Configuração diferente no Foundry para: {nomes}. Confira no portal.")

        for nome in ausentes:
            agente = projeto.agents.create_version(
                nome,
                definition=PromptAgentDefinition(model=modelo, instructions=instrucoes[nome]),
            )
            print(f"Criado: {agente.name}, versão {agente.version}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--endpoint", help="Endpoint do projeto exibido no portal Foundry.")
    parser.add_argument("--modelo", help="Nome da implantação de texto no projeto.")
    parser.add_argument("--dry-run", action="store_true", help="Confere as instruções localmente.")
    args = parser.parse_args()

    if not args.dry_run:
        if not args.endpoint or not ENDPOINT_FOUNDRY.fullmatch(args.endpoint):
            parser.error("Use --endpoint com o endpoint do projeto Foundry.")
        if not args.modelo or not args.modelo.strip():
            parser.error("Use --modelo com o nome da implantação de texto.")

    try:
        instrucoes = carregar_instrucoes()
        if args.dry_run:
            for nome, prompt in instrucoes.items():
                print(f"{nome}\n{prompt}\n")
        else:
            configurar(args.endpoint.rstrip("/"), args.modelo.strip(), instrucoes)
    except (OSError, ValueError) as erro:
        parser.exit(1, f"{erro}\n")
    except ModuleNotFoundError:
        parser.exit(1, "Instale azure-ai-projects e azure-identity conforme projeto-videos.md.\n")


if __name__ == "__main__":
    sys.exit(main())
