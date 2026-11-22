import json
import math
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

AGENTES = {
    "roteiro": ("video-roteirista", "VIDEO_VERSAO_ROTEIRISTA"),
    "diretor": ("Video-diretor", "VIDEO_VERSAO_DIRETOR"),
    "revisao": ("Video-revisor", "VIDEO_VERSAO_REVISOR"),
}


class FalhaDoAgente(Exception):
    pass


def invocar(etapa, entrada):
    from azure.identity import DefaultAzureCredential

    nome, chave_versao = AGENTES[etapa]
    versao = os.environ[chave_versao]
    dados = {
        "agent_reference": {"type": "agent_reference", "name": nome, "version": versao},
        "input": entrada,
        "stream": False,
        "store": False,
    }
    url = os.environ["FOUNDRY_PROJECT_ENDPOINT"].rstrip("/") + "/openai/v1/responses"
    try:
        with DefaultAzureCredential() as credencial:
            token = credencial.get_token("https://ai.azure.com/.default").token
        pedido = Request(url, json.dumps(dados).encode("utf-8"), {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }, method="POST")
        with urlopen(pedido, timeout=120) as resposta:
            resultado = json.load(resposta)
    except HTTPError as erro:
        codigo = erro.code
        try:
            codigo = json.load(erro).get("error", {}).get("code") or codigo
        except (ValueError, AttributeError):
            pass
        raise FalhaDoAgente(f"{nome}:{versao} retornou erro HTTP {erro.code} ({codigo}).") from erro
    except Exception as erro:
        raise FalhaDoAgente(f"Falha ao chamar {nome}:{versao} ({type(erro).__name__}).") from erro

    if resultado.get("status") != "completed":
        raise FalhaDoAgente(f"{nome}:{versao} terminou com status {resultado.get('status')}.")
    texto = "".join(
        parte["text"]
        for item in resultado.get("output") or [] if item.get("type") == "message"
        for parte in item.get("content") or [] if parte.get("type") == "output_text"
    ).strip()
    if texto.startswith("```") and texto.endswith("```"):
        texto = texto.split("\n", 1)[-1][:-3].strip()
    try:
        objeto = json.loads(texto)
    except ValueError as erro:
        raise FalhaDoAgente(f"{nome}:{versao} terminou sem um JSON válido na resposta da API.") from erro
    if not isinstance(objeto, dict):
        raise FalhaDoAgente(f"{nome}:{versao} precisa devolver um objeto JSON.")
    return objeto


def formato_json(dados):
    return json.dumps(dados, ensure_ascii=False, indent=2)


def conversar(etapa, estado, texto):
    chave = f"historico_{etapa}"
    historico = estado.get(chave, []) + [{"role": "user", "content": texto}]
    retorno = invocar(etapa, historico)
    estado[chave] = historico + [{"role": "assistant", "content": formato_json(retorno)}]
    return retorno


def pares_cenas(cenas, campo_id):
    if not isinstance(cenas, list) or not cenas:
        return []
    pares = []
    for cena in cenas:
        if not isinstance(cena, dict):
            return []
        nome, duracao = cena.get(campo_id), cena.get("duracao_segundos")
        if (
            not isinstance(nome, str) or not nome.strip()
            or type(duracao) not in (int, float) or not math.isfinite(duracao) or duracao <= 0
        ):
            return []
        pares.append((nome, duracao))
    return pares if len({nome for nome, _ in pares}) == len(pares) else []


def montar_plano(estado):
    versao_roteiro = estado["versao_roteiro"]
    roteiro = estado["roteiro"]
    entrada = (
        f"Versão do roteiro aprovada: {versao_roteiro}.\n"
        "Preserve os IDs, as durações, as falas e os textos na tela. "
        "Em cada cena inclua a fala em audio.fala e o texto em texto_na_tela. "
        "Entregue um objeto JSON com status plano_proposto, referencia_roteiro_aprovado e plano_midia.\n"
        f"Roteiro aprovado:\n{formato_json(roteiro)}"
    )
    if estado.get("orientacao_plano"):
        entrada += f"\nAjuste solicitado: {estado['orientacao_plano']}"
    plano = invocar("diretor", entrada)
    referencia = plano.get("referencia_roteiro_aprovado") or plano.get("versao_roteiro_aprovado")
    if (
        plano.get("status") != "plano_proposto"
        or referencia != versao_roteiro
        or pares_cenas(plano.get("plano_midia"), "id_cena") != pares_cenas(roteiro["cenas"], "id")
    ):
        raise FalhaDoAgente("O plano do Diretor precisa ter o roteiro aprovado e as mesmas cenas, na ordem e nas durações aprovadas.")
    for original, cena in zip(roteiro["cenas"], plano["plano_midia"], strict=True):
        audio = cena.get("audio")
        audio = audio if isinstance(audio, dict) else {}
        fala = next((audio[key] for key in ("fala", "narracao", "fala_aprovada") if key in audio), None)
        recursos = cena.get("recursos")
        recursos = recursos if isinstance(recursos, dict) else {}
        texto = cena.get("texto_na_tela", recursos.get("texto_na_tela"))
        if fala != original.get("narracao") or texto != original.get("texto_na_tela"):
            raise FalhaDoAgente(f"O plano alterou a fala ou o texto aprovado de {cena['id_cena']}.")

    numero = estado.get("numero_plano", 0) + 1
    estado.update(
        fase="revisao", plano=plano, numero_plano=numero,
        versao_plano=f"plano-v{numero}", historico_revisao=[], parecer=None,
    )
    return revisar(estado, "Revise o plano de mídia antes da produção e indique a primeira decisão.")


def revisar(estado, texto):
    fase_inicial = not estado.get("historico_revisao")
    if fase_inicial:
        texto = (
            "Revise o plano de mídia antes da produção. Avalie o JSON recebido e registre como pendentes "
            "os pontos que dependem do vídeo. Inclua status, uma mensagem legível e os ajustes em JSON.\n"
            f"Roteiro {estado['versao_roteiro']}:\n{formato_json(estado['roteiro'])}\n"
            f"Plano {estado['versao_plano']}:\n{formato_json(estado['plano'])}\n"
            f"Solicitação: {texto}"
        )
    parecer = conversar("revisao", estado, texto)
    estado["parecer"] = parecer
    versao_plano = estado["versao_plano"]
    resumo = parecer.get("mensagem") or parecer.get("primeira_decisao") or parecer.get("observacao")
    linhas = [f"**Revisor · {versao_plano}**"]
    if isinstance(resumo, str) and resumo.strip():
        linhas.append(resumo)
    for ajuste in parecer.get("ajustes") or []:
        if isinstance(ajuste, dict):
            cena = ajuste.get("cena_ou_tempo", "Plano")
            linhas.append(f"- {cena} — {ajuste.get('problema', '')} {ajuste.get('correcao', '')}".strip())
    for dado in parecer.get("dados_necessarios") or []:
        linhas.append(f"- Informação necessária — {dado}")
    if len(linhas) == 1:
        linhas.append(f"```json\n{formato_json(parecer)}\n```")
    linhas.append("Use `VER PLANO` para ler o JSON da versão atual ou `AJUSTAR PLANO sua orientação` para solicitar uma revisão ao Diretor.")
    if parecer_concluido(parecer):
        linhas.append(f"Se estiver de acordo, envie `APROVAR PLANO {versao_plano}`.")
    return "\n\n".join(linhas)


def parecer_concluido(parecer):
    return (
        isinstance(parecer, dict)
        and parecer.get("status") == "pronto_para_revisao_humana"
        and not parecer.get("dados_necessarios")
    )


def conduzir(estado, texto):
    fase = estado.get("fase", "roteiro")
    comando = " ".join(texto.casefold().split())

    if fase == "aprovado":
        return f"O {estado['versao_plano']} está aprovado. Abra um novo chat para iniciar outro roteiro."

    if fase == "diretor":
        if comando != "tentar novamente":
            return "O roteiro já está aprovado. Envie `TENTAR NOVAMENTE` para retomar o Diretor."
        return montar_plano(estado)

    if fase == "revisao":
        if comando == "ver plano":
            return f"**{estado['versao_plano']}**\n\n```json\n{formato_json(estado['plano'])}\n```"
        if comando.startswith("aprovar plano"):
            versao_plano = estado["versao_plano"]
            if comando != f"aprovar plano {versao_plano}":
                return f"A versão disponível para aprovação é `{versao_plano}`."
            if not parecer_concluido(estado.get("parecer")):
                if (estado.get("parecer") or {}).get("status") == "ajustes_necessarios":
                    return "O Revisor indicou correções. Use `AJUSTAR PLANO sua orientação` e aguarde o novo parecer."
                return "O Revisor ainda precisa concluir o parecer. Peça a revisão no chat."
            estado["fase"] = "aprovado"
            return f"**Plano {versao_plano} aprovado.**\n\n```json\n{formato_json(estado['plano'])}\n```"
        if texto.casefold().startswith("ajustar plano "):
            estado.update(fase="diretor", orientacao_plano=texto[len("ajustar plano "):].strip())
            return montar_plano(estado)
        return revisar(estado, texto)

    if comando.startswith("aprovar roteiro"):
        versao_roteiro = estado.get("versao_roteiro")
        if not versao_roteiro or comando != f"aprovar roteiro {versao_roteiro}":
            return "Use o comando de aprovação exibido com a última proposta do Roteirista."
        estado["fase"] = "diretor"
        return montar_plano(estado)

    retorno = conversar("roteiro", estado, texto)
    if retorno.get("status") == "aguardando_briefing":
        estado.pop("versao_roteiro", None)
        perguntas = retorno.get("pendencias") or []
        return "**Roteirista**\n\n" + ("\n".join(f"- {p}" for p in perguntas) or "Envie o briefing completo.")
    if (
        retorno.get("status") != "roteiro_proposto"
        or not pares_cenas(retorno.get("cenas"), "id")
        or any(not isinstance(cena.get(campo), str) for cena in retorno["cenas"] for campo in ("narracao", "texto_na_tela"))
    ):
        estado.pop("versao_roteiro", None)
        raise FalhaDoAgente("O Roteirista precisa devolver uma proposta com cenas identificadas e duração válida.")
    numero = estado.get("numero_roteiro", 0) + 1
    versao_roteiro = f"roteiro-v{numero}"
    estado.update(roteiro=retorno, numero_roteiro=numero, versao_roteiro=versao_roteiro)
    return (
        f"**Roteirista · {versao_roteiro}**\n\n```json\n{formato_json(retorno)}\n```\n\n"
        f"Peça ajustes no chat. Se estiver de acordo, envie `APROVAR ROTEIRO {versao_roteiro}`."
    )
