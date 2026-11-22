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
    for item in ("main.py", "fluxo.py", "requirements.txt"):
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
    $origem = Join-Path $PSScriptRoot 'orquestrador'
    foreach ($arquivo in 'main.py', 'fluxo.py') {
        Copy-Item -LiteralPath (Join-Path $origem $arquivo) -Destination $pasta
    }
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
