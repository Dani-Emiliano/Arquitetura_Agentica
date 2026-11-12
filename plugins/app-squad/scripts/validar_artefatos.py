#!/usr/bin/env python3
"""Valida os artefatos do app-squad em docs/.

Uso:
    validar_artefatos.py <etapa> [<etapa> ...] [--docs DIR]

Etapas: prd, ux, dados, dev, qa, todas

Confere que o artefato existe, tem as seções obrigatórias do template e,
na etapa qa, que todo critério de aceite do PRD aparece no relatório.
Sai com 0 se tudo estiver certo, 1 se houver problema, 2 se o uso for inválido.
Só usa a biblioteca padrão.
"""
from __future__ import annotations

import argparse
import re
import sys
import unicodedata
from pathlib import Path

ETAPAS = {
    "prd": (
        "01-prd.md",
        ["Visão geral", "Escopo", "Histórias de usuário", "Regras de negócio", "Critérios de aceite"],
    ),
    "ux": ("02-ux.md", ["Mapa de telas", "Fluxos", "Estados", "Acessibilidade", "Microcopy"]),
    "dados": ("03-dados.md", ["Modelo de dados", "Métricas", "Eventos de tracking", "Queries"]),
    "dev": (
        "04-dev-notes.md",
        ["O que foi implementado", "Como rodar", "Rastreabilidade", "Desvios"],
    ),
    "qa": ("05-test-report.md", ["Plano de testes", "Resultado por critério de aceite", "Bugs"]),
}

RE_CA = re.compile(r"\bCA-\d+\b")
RE_US = re.compile(r"\bUS-\d+\b")
RE_STATUS = re.compile(r"(?mi)^\W*status\W+(APROVADO|REPROVADO)\b")
RE_BUG = re.compile(r"(?m)^#{2,4}\s*(BUG-\d+)\b")
RE_SITUACAO = re.compile(r"(?mi)^\W*situa[cç][aã]o\W+(aberto|corrigido)\b")
RE_PLACEHOLDER = re.compile(r"<[^<>\n]{3,60}>")


def normalizar(texto: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in sem_acento if not unicodedata.combining(c)).lower()


def titulos(texto: str) -> list[str]:
    fora_de_bloco, linhas = True, []
    for linha in texto.splitlines():
        if linha.lstrip().startswith("```"):
            fora_de_bloco = not fora_de_bloco
        elif fora_de_bloco and linha.startswith("#"):
            linhas.append(normalizar(linha))
    return linhas


def sem_blocos_de_codigo(texto: str) -> str:
    return re.sub(r"```.*?```", "", texto, flags=re.S)


def bugs(texto: str) -> dict[str, str]:
    """Devolve {BUG-xxx: situação}; bug sem linha de situação conta como 'sem situação'."""
    achados = list(RE_BUG.finditer(texto))
    resultado = {}
    for i, m in enumerate(achados):
        fim = achados[i + 1].start() if i + 1 < len(achados) else len(texto)
        situacao = RE_SITUACAO.search(texto[m.end():fim])
        resultado[m.group(1)] = situacao.group(1).lower() if situacao else "sem situação"
    return resultado


def validar(etapa: str, docs: Path) -> tuple[list[str], list[str]]:
    """Devolve (problemas, informações)."""
    arquivo, secoes = ETAPAS[etapa]
    caminho = docs / arquivo
    if not caminho.is_file():
        return [f"{caminho} não existe"], []
    texto = caminho.read_text(encoding="utf-8")
    if len(texto.strip()) < 200:
        return [f"{caminho} está vazio ou quase vazio"], []

    problemas, info = [], []
    cabecalhos = titulos(texto)
    for secao in secoes:
        if not any(normalizar(secao) in t for t in cabecalhos):
            problemas.append(f"{arquivo}: falta a seção \"{secao}\"")

    sobras = RE_PLACEHOLDER.findall(sem_blocos_de_codigo(texto))
    sobras = [s for s in sobras if not re.match(r"</?[a-zA-Z][\w-]*(\s[^<>]*)?/?>$", s)]
    if sobras:
        info.append(
            f"aviso: {len(sobras)} possível(is) marcador(es) do template sem preencher, ex.: {sobras[0]}"
        )

    if etapa == "prd":
        cas, uss = set(RE_CA.findall(texto)), set(RE_US.findall(texto))
        if not uss:
            problemas.append(f"{arquivo}: nenhuma história US-xx")
        if not cas:
            problemas.append(f"{arquivo}: nenhum critério de aceite CA-xx")
        info.append(f"{len(uss)} histórias, {len(cas)} critérios de aceite")

    if etapa in ("ux", "dev") and not RE_CA.search(texto):
        problemas.append(f"{arquivo}: não cita nenhum critério CA-xx do PRD")

    if etapa == "qa":
        status = RE_STATUS.search(texto)
        if not status:
            problemas.append(f"{arquivo}: falta a linha \"Status: APROVADO\" ou \"Status: REPROVADO\"")
        else:
            info.append(f"Status: {status.group(1).upper()}")

        prd = docs / ETAPAS["prd"][0]
        if prd.is_file():
            esperados = set(RE_CA.findall(prd.read_text(encoding="utf-8")))
            faltando = sorted(esperados - set(RE_CA.findall(texto)), key=lambda x: int(x[3:]))
            if faltando:
                problemas.append(f"{arquivo}: critérios do PRD sem resultado: {', '.join(faltando)}")
            info.append(f"{len(esperados) - len(faltando)}/{len(esperados)} critérios do PRD cobertos")
        else:
            problemas.append(f"{prd} não existe: impossível conferir a cobertura dos critérios")

        situacoes = bugs(texto)
        abertos = sorted(b for b, s in situacoes.items() if s != "corrigido")
        sem = sorted(b for b, s in situacoes.items() if s == "sem situação")
        if sem:
            problemas.append(f"{arquivo}: bug sem linha \"Situação: aberto|corrigido\": {', '.join(sem)}")
        info.append(f"Bugs: {len(situacoes)} no total, {len(abertos)} abertos"
                    + (f" ({', '.join(abertos)})" if abertos else ""))
        if status and status.group(1).upper() == "APROVADO" and RE_CA.search(texto):
            reprovados = re.findall(r"(?m)^\|\s*(CA-\d+)\s*\|\s*REPROVADO\b", texto)
            if reprovados:
                problemas.append(
                    f"{arquivo}: Status APROVADO, mas há critério REPROVADO: {', '.join(reprovados)}"
                )

    return problemas, info


def main() -> int:
    parser = argparse.ArgumentParser(description="Valida os artefatos do app-squad.")
    parser.add_argument("etapas", nargs="+", choices=[*ETAPAS, "todas"])
    parser.add_argument("--docs", default="docs", help="pasta dos artefatos (padrão: docs)")
    args = parser.parse_args()

    etapas = list(ETAPAS) if "todas" in args.etapas else list(dict.fromkeys(args.etapas))
    docs = Path(args.docs)
    falhou = False
    for etapa in etapas:
        problemas, info = validar(etapa, docs)
        falhou = falhou or bool(problemas)
        print(f"[{'FALHA' if problemas else 'OK'}] {etapa} ({ETAPAS[etapa][0]})")
        for linha in info:
            print(f"   - {linha}")
        for linha in problemas:
            print(f"   ! {linha}")
    return 1 if falhou else 0


if __name__ == "__main__":
    sys.exit(main())
