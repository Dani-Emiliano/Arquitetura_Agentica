param(
    [string]$VersaoRoteirista = '2',
    [string]$VersaoDiretor = '5',
    [string]$VersaoRevisor = '5'
)

& {
    $ErrorActionPreference = 'Stop'
    if (-not (Get-Command az -CommandType Application -ErrorAction SilentlyContinue)) {
        throw 'Instale o Azure CLI para executar este script.'
    }
    az account show --output none
    if ($LASTEXITCODE -ne 0) { throw 'Entre na sua conta com az login.' }

    $projeto = 'https://geracao-de-video-resource.services.ai.azure.com/api/projects/geracao-de-video'
    $pasta = Join-Path ([IO.Path]::GetTempPath()) ("video-orquestrador-" + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $pasta | Out-Null

    $agente = @'
import asyncio
import json
import math
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from agent_framework import BaseAgent, AgentResponse, AgentResponseUpdate, Content, Message, ResponseStream
from agent_framework_foundry_hosting import ResponsesHostServer
from azure.identity import DefaultAzureCredential


AGENTES = {
    "roteiro": ("video-roteirista", os.environ["VIDEO_VERSAO_ROTEIRISTA"]),
    "diretor": ("Video-diretor", os.environ["VIDEO_VERSAO_DIRETOR"]),
    "revisao": ("Video-revisor", os.environ["VIDEO_VERSAO_REVISOR"]),
}


class FalhaDoAgente(Exception):
    pass


def invocar(etapa, entrada):
    nome, versao = AGENTES[etapa]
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
        and parecer.get("status") in ("ajustes_necessarios", "pronto_para_revisao_humana")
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


class Orquestrador(BaseAgent):
    def run(self, messages=None, *, stream=False, session=None, **kwargs):
        async def responder():
            if session is None:
                return "Abra uma conversa com histórico para acompanhar o roteiro e as aprovações."
            texto = messages if isinstance(messages, str) else ""
            if isinstance(messages, Message):
                texto = messages.text
            elif isinstance(messages, (list, tuple)):
                texto = next((m.text for m in reversed(messages) if m.role == "user"), "")
            if not texto or not texto.strip():
                return "Envie o briefing do vídeo ou sua pergunta sobre a etapa atual."
            estado = session.state.setdefault("video", {})
            try:
                return await asyncio.to_thread(conduzir, estado, texto.strip())
            except FalhaDoAgente as erro:
                acao = "Envie `TENTAR NOVAMENTE` para retomar." if estado.get("fase") == "diretor" else "Envie novamente a solicitação para retomar."
                return f"A etapa ficou pendente. {erro} {acao}"

        async def resposta_completa():
            return AgentResponse(messages=[Message(role="assistant", contents=[Content.from_text(await responder())])])

        async def resposta_incremental():
            yield AgentResponseUpdate(role="assistant", contents=[Content.from_text(await responder())])

        if stream:
            return ResponseStream(resposta_incremental(), finalizer=AgentResponse.from_updates)
        return resposta_completa()


if __name__ == "__main__":
    ResponsesHostServer(Orquestrador(name="Video-orquestrador"), history_source="agent").run()
'@

    $dependencias = @'
agent-framework-foundry-hosting==1.0.0b261112
azure-identity>=1.24,<2
'@

    $implantacao = @'
import hashlib
import io
from pathlib import Path
import sys
import time
from zipfile import ZIP_DEFLATED, ZipFile

from azure.ai.projects import AIProjectClient
from azure.ai.projects.models import CodeConfiguration, HostedAgentDefinition, ProtocolVersionRecord
from azure.identity import AzureCliCredential


endpoint, roteiro, diretor, revisor = sys.argv[1:]
nome = "Video-orquestrador"
origem = Path(__file__).resolve().parent
arquivo = io.BytesIO()
with ZipFile(arquivo, "w", ZIP_DEFLATED) as pacote:
    for item in ("main.py", "requirements.txt"):
        pacote.write(origem / item, arcname=item)
codigo = arquivo.getvalue()

with AzureCliCredential() as credencial, AIProjectClient(endpoint=endpoint, credential=credencial) as projeto:
    for agente, versao in (("video-roteirista", roteiro), ("Video-diretor", diretor), ("Video-revisor", revisor)):
        definicao = projeto.agents.get_version(agent_name=agente, agent_version=versao)
        if definicao.name != agente or definicao.version != versao:
            raise SystemExit(f"A versão solicitada não foi localizada: {agente}:{versao}")
        print(f"Agente confirmado: {agente}:{versao}", flush=True)

    criado = projeto.agents.create_version_from_code(
        agent_name=nome,
        definition=HostedAgentDefinition(
            cpu="1",
            memory="2Gi",
            code_configuration=CodeConfiguration(
                runtime="python_3_13", entry_point=["python", "main.py"],
                dependency_resolution="remote_build",
            ),
            protocol_versions=[ProtocolVersionRecord(protocol="responses", version="2.0.0")],
            environment_variables={
                "VIDEO_VERSAO_ROTEIRISTA": roteiro,
                "VIDEO_VERSAO_DIRETOR": diretor,
                "VIDEO_VERSAO_REVISOR": revisor,
                "PYTHONNOUSERSITE": "1",
            },
        ),
        code=("video-orquestrador.zip", codigo, "application/zip"),
        code_zip_sha256=hashlib.sha256(codigo).hexdigest(),
        description="Orquestra roteiro, aprovação, direção de mídia e revisão em um único chat.",
    )
    print(f"Versão criada: {nome}:{criado.version}. Aguardando ativação.", flush=True)
    prazo = time.monotonic() + 900
    status_anterior = None
    while time.monotonic() < prazo:
        atual = projeto.agents.get_version(agent_name=nome, agent_version=criado.version)
        status = atual["status"]
        if status != status_anterior:
            print(f"Status: {status}", flush=True)
            status_anterior = status
        if status == "active":
            print(f"Agente ativo: {nome}:{criado.version}. Abra o Playground no Foundry.", flush=True)
            break
        if status == "failed":
            raise SystemExit(f"Falha na implantação: {atual.get('error')}")
        time.sleep(5)
    else:
        raise SystemExit(f"A versão {criado.version} foi criada. Confira a ativação no Foundry.")
'@

    $utf8 = [System.Text.UTF8Encoding]::new($false)
    [IO.File]::WriteAllText((Join-Path $pasta 'main.py'), $agente, $utf8)
    [IO.File]::WriteAllText((Join-Path $pasta 'requirements.txt'), $dependencias, $utf8)
    $publicador = Join-Path $pasta 'implantar.py'
    [IO.File]::WriteAllText($publicador, $implantacao, $utf8)

    $venv = Join-Path $pasta 'venv'
    $windows = [Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT
    if ($windows -and (Get-Command py -CommandType Application -ErrorAction SilentlyContinue)) {
        py -3 -m venv $venv
    } elseif ($windows -and (Get-Command python -CommandType Application -ErrorAction SilentlyContinue)) {
        python -m venv $venv
    } elseif (Get-Command python3 -CommandType Application -ErrorAction SilentlyContinue) {
        python3 -m venv $venv
    } elseif (Get-Command python -CommandType Application -ErrorAction SilentlyContinue) {
        python -m venv $venv
    } else {
        throw 'Instale o Python 3 para executar este script.'
    }
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao preparar o ambiente Python do deploy.' }

    $python = if ($windows) { Join-Path $venv 'Scripts\python.exe' } else { Join-Path $venv 'bin/python' }
    & $python -m pip install 'azure-ai-projects>=2.3.0,<3' 'azure-identity>=1.24,<2'
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar o SDK do Azure.' }
    & $python $publicador $projeto $VersaoRoteirista $VersaoDiretor $VersaoRevisor
    if ($LASTEXITCODE -ne 0) { throw 'O deploy não concluiu. Confira o resultado acima.' }
}
