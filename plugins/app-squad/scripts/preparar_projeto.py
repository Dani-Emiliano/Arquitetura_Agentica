#!/usr/bin/env python3
"""Prepara o projeto para o app-squad.

Copia os templates e guias das skills do plugin para docs/.squad/<skill>/,
para que os agentes leiam de dentro do projeto (sem depender de permissão
de leitura na pasta do plugin), e acrescenta docs/.squad/ ao .gitignore.

Uso: preparar_projeto.py [--docs DIR]
Só usa a biblioteca padrão. É seguro rodar várias vezes.
"""
from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

RAIZ_PLUGIN = Path(__file__).resolve().parent.parent


def main() -> int:
    parser = argparse.ArgumentParser(description="Prepara o projeto para o app-squad.")
    parser.add_argument("--docs", default="docs", help="pasta dos artefatos (padrão: docs)")
    docs = Path(parser.parse_args().docs)

    destino = docs / ".squad"
    if destino.exists():
        shutil.rmtree(destino)
    copiados = 0
    for referencias in sorted((RAIZ_PLUGIN / "skills").glob("*/references")):
        alvo = destino / referencias.parent.name
        alvo.mkdir(parents=True, exist_ok=True)
        for arquivo in sorted(referencias.glob("*.md")):
            shutil.copy2(arquivo, alvo / arquivo.name)
            copiados += 1
    if not copiados:
        print(f"[FALHA] nenhuma referência encontrada em {RAIZ_PLUGIN / 'skills'}")
        return 1

    entrada = f"{destino.as_posix()}/"
    gitignore = Path(".gitignore")
    linhas = gitignore.read_text(encoding="utf-8").splitlines() if gitignore.exists() else []
    if entrada not in linhas:
        with gitignore.open("a", encoding="utf-8") as f:
            f.write(("\n" if linhas and linhas[-1] else "") + entrada + "\n")

    print(f"[OK] {copiados} referências copiadas para {entrada} (ignorada pelo git)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
