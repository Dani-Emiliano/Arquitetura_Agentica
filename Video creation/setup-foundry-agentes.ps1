<#
.SYNOPSIS
  Ambiente Foundry com 2 fluxos de agente (sem Blender):
    1) agente-imagem            : ideia -> prompt -> FLUX.2-pro -> imagem
    2) agente-imagem-para-video : imagem + movimento -> prompt -> modelo imagem-para-video (Fal)
  Passos: login -> checagem de regiao -> resource group -> recurso Foundry + projeto -> papeis
          -> deploy do modelo de chat -> deploy do modelo de imagem -> deploy do modelo de video (se houver quota)
          -> criacao dos 2 agentes -> grava agentes-foundry.json.

.NOTES
  Pre-requisitos: Azure CLI 2.67+. Idempotente: reaproveita recurso, projeto, deployments e agentes existentes.
  O modelo de video (Fal) esta em preview e a assinatura pode ter quota 0: o script avisa e segue sem ele.

.EXAMPLE
  ./setup-foundry-agentes.ps1 -FoundryName dani-foundry-video
  . ./foundry-fluxos.ps1; New-FoundryImage -Ideia "um cozinheiro fritando um ovo"
#>

param(
    [string]$SubscriptionId   = "",
    [string]$ResourceGroup    = "rg-ia-video",
    [string]$RgLocation       = "brazilsouth",
    [string]$Location         = "eastus2",
    [string]$FoundryName      = "dani-foundry-video",
    [string]$ProjectName      = "proj-video",
    [string]$ChatModel        = "gpt-5-mini",
    [string]$ChatModelVersion = "2025-08-07",
    [string]$ChatDeployment   = "gpt-5-mini",
    [string]$ImageModel       = "FLUX.2-pro",
    [string]$ImageDeployment  = "flux-2-pro",
    [string]$VideoModel       = "Fal-LTX-2.5-Fast",
    [string]$VideoDeployment  = "ltx-fast",
    [string]$AgentImagem      = "agente-imagem",
    [string]$AgentVideo       = "agente-imagem-para-video",
    [switch]$SkipVideoDeployment
)

$ErrorActionPreference = "Stop"

function Invoke-Az {
    $out = & az @args
    if ($LASTEXITCODE -ne 0) { throw "Falhou: az $($args -join ' ')" }
    return $out
}

function Test-Az {
    # No PowerShell 5.1, stderr do az vira excecao com ErrorActionPreference=Stop; relaxamos so aqui.
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try { & az @args 1>$null 2>$null; return ($LASTEXITCODE -eq 0) }
    finally { $ErrorActionPreference = $prev }
}

function Invoke-AzTry {
    # Executa o az e devolve @{ok; saida} sem lancar excecao (para deploys que podem faltar quota).
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try { $o = & az @args 2>&1 | Out-String; return @{ ok = ($LASTEXITCODE -eq 0); saida = $o } }
    finally { $ErrorActionPreference = $prev }
}

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

# ---------------------------------------------------------------- 1. Login
Step "Login no Azure"
if (-not (Test-Az account show)) { Invoke-Az login | Out-Null }
if ($SubscriptionId) { Invoke-Az account set --subscription $SubscriptionId }
$sub = Invoke-Az account show --query "{id:id,name:name}" -o json | ConvertFrom-Json
Write-Host "Assinatura: $($sub.name) ($($sub.id))"
Invoke-Az provider register --namespace Microsoft.CognitiveServices | Out-Null

# ---------------------------------------------------------------- 2. Checagem de regiao
Step "Verificando modelos em $Location"
$catalogo = Invoke-Az cognitiveservices model list -l $Location -o json | ConvertFrom-Json
$nomes = $catalogo | ForEach-Object { $_.model.name }
if ($nomes -notcontains $ImageModel) { throw "$ImageModel nao esta disponivel em $Location." }
$videoNoCatalogo = $nomes -contains $VideoModel
Write-Host "Imagem: $ImageModel OK | Video: $VideoModel $(if ($videoNoCatalogo) {'no catalogo'} else {'AUSENTE na regiao'})"

# ---------------------------------------------------------------- 3. Resource group
Step "Resource group $ResourceGroup"
if ((Invoke-Az group exists -n $ResourceGroup) -eq "false") {
    Invoke-Az group create -n $ResourceGroup -l $RgLocation | Out-Null
}

# ---------------------------------------------------------------- 4. Recurso Foundry + projeto
Step "Recurso Foundry $FoundryName em $Location"
if (-not (Test-Az cognitiveservices account show -n $FoundryName -g $ResourceGroup)) {
    Invoke-Az cognitiveservices account create `
        -n $FoundryName -g $ResourceGroup -l $Location `
        --kind AIServices --sku S0 --custom-domain $FoundryName `
        --allow-project-management --assign-identity --yes | Out-Null
}
Step "Projeto $ProjectName"
if (-not (Test-Az cognitiveservices account project show --name $FoundryName -g $ResourceGroup --project-name $ProjectName)) {
    Invoke-Az cognitiveservices account project create `
        --name $FoundryName -g $ResourceGroup --project-name $ProjectName -l $Location | Out-Null
}
$accountId       = Invoke-Az cognitiveservices account show -n $FoundryName -g $ResourceGroup --query id -o tsv
$resourceRoot    = "https://$FoundryName.services.ai.azure.com"
$projectEndpoint = "$resourceRoot/api/projects/$ProjectName"

# ---------------------------------------------------------------- 5. Permissoes
Step "Atribuindo papeis ao seu usuario"
$me = Invoke-Az ad signed-in-user show --query id -o tsv
$novos = $false
$papeisAtuais = @(Invoke-Az role assignment list --assignee $me --scope $accountId --query "[].roleDefinitionName" -o tsv)
foreach ($role in @("Azure AI User", "Cognitive Services User")) {
    if ($papeisAtuais -notcontains $role) {
        Invoke-AzTry role assignment create --assignee-object-id $me --assignee-principal-type User --role $role --scope $accountId | Out-Null
        $novos = $true
    }
}
if ($novos) { Write-Host "Aguardando propagacao dos papeis (60s)..."; Start-Sleep -Seconds 60 } else { Write-Host "Papeis ja atribuidos." }

# ---------------------------------------------------------------- 6. Deploy do modelo de chat (cerebro dos agentes)
Step "Deploy de $ChatModel"
if (-not (Test-Az cognitiveservices account deployment show -n $FoundryName -g $ResourceGroup --deployment-name $ChatDeployment)) {
    Invoke-Az cognitiveservices account deployment create -n $FoundryName -g $ResourceGroup `
        --deployment-name $ChatDeployment --model-name $ChatModel --model-format OpenAI --model-version $ChatModelVersion `
        --sku-name GlobalStandard --sku-capacity 10 | Out-Null
}

# ---------------------------------------------------------------- 7. Deploy do modelo de imagem
Step "Deploy de $ImageModel"
$imgVersion = Invoke-Az cognitiveservices account list-models -n $FoundryName -g $ResourceGroup `
    --query "[?name=='$ImageModel'] | [0].version" -o tsv
if (-not $imgVersion) { throw "Nao achei a versao de $ImageModel no recurso." }
$imgFormat = Invoke-Az cognitiveservices account list-models -n $FoundryName -g $ResourceGroup `
    --query "[?name=='$ImageModel'] | [0].format" -o tsv
if (-not (Test-Az cognitiveservices account deployment show -n $FoundryName -g $ResourceGroup --deployment-name $ImageDeployment)) {
    Invoke-Az cognitiveservices account deployment create -n $FoundryName -g $ResourceGroup `
        --deployment-name $ImageDeployment --model-name $ImageModel --model-format $imgFormat --model-version $imgVersion `
        --sku-name GlobalStandard --sku-capacity 5 | Out-Null
}

# ---------------------------------------------------------------- 8. Deploy do modelo de video (se houver quota)
$videoOk = $false
Step "Deploy de $VideoModel (imagem para video)"
if ($SkipVideoDeployment -or -not $videoNoCatalogo) {
    Write-Host "Pulado." -ForegroundColor Yellow
} elseif (Test-Az cognitiveservices account deployment show -n $FoundryName -g $ResourceGroup --deployment-name $VideoDeployment) {
    $videoOk = $true; Write-Host "Ja existe."
} else {
    $vv = Invoke-Az cognitiveservices account list-models -n $FoundryName -g $ResourceGroup --query "[?name=='$VideoModel'] | [0].version" -o tsv
    $r = Invoke-AzTry cognitiveservices account deployment create -n $FoundryName -g $ResourceGroup `
        --deployment-name $VideoDeployment --model-name $VideoModel --model-format "fal.ai" --model-version $vv `
        --sku-name GlobalStandard --sku-capacity 1
    if ($r.ok) { $videoOk = $true }
    elseif ($r.saida -match "InsufficientQuota") {
        Write-Host "SEM QUOTA para $VideoModel (limite 0). Peca em https://aka.ms/oai/stuquotarequest e rode de novo." -ForegroundColor Yellow
    } else { throw "Falha no deploy do video: $($r.saida)" }
}

# ---------------------------------------------------------------- 9. Agentes
Step "Criando os 2 agentes"
$aiToken = Invoke-Az account get-access-token --resource "https://ai.azure.com" --query accessToken -o tsv
$h = @{ Authorization = "Bearer $aiToken" }

$defs = @(
    @{ nome = $AgentImagem; instrucoes = @"
Voce transforma uma ideia do usuario em UM prompt para um modelo de imagem (FLUX.2). Responda SOMENTE com JSON valido,
sem texto fora do JSON, no formato: {"prompt":"<ingles, ate 90 palavras>","width":1344,"height":768}.
O prompt descreve: sujeito, acao, cenario, iluminacao, lente/enquadramento e estilo visual (fotografico, cinematografico).
Sem texto na imagem, sem marcas, sem pessoas reais identificaveis. width e height multiplos de 16 entre 512 e 2048.
"@ },
    @{ nome = $AgentVideo; instrucoes = @"
Voce recebe a descricao de uma imagem ja gerada e o movimento desejado, e devolve UM prompt para um modelo imagem-para-video.
Responda SOMENTE com JSON valido, sem texto fora do JSON, no formato:
{"prompt":"<ingles, ate 60 palavras, foque so em MOVIMENTO: sujeito, camera, ambiente>","duration":5,"resolution":"768P"}.
Nao reescreva a imagem; descreva apenas o que se move e como a camera se comporta. duration entre 3 e 10. Sem texto na tela.
"@ }
)
$existentes = (Invoke-RestMethod -Uri "$projectEndpoint/assistants?api-version=v1&limit=100" -Headers $h).data
$ids = @{}
foreach ($d in $defs) {
    $ex = $existentes | Where-Object { $_.name -eq $d.nome } | Select-Object -First 1
    $body = @{ model = $ChatDeployment; name = $d.nome; instructions = $d.instrucoes } | ConvertTo-Json -Depth 5
    $uri = if ($ex) { "$projectEndpoint/assistants/$($ex.id)?api-version=v1" } else { "$projectEndpoint/assistants?api-version=v1" }
    $a = Invoke-RestMethod -Method Post -Uri $uri -Headers $h -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($body))
    $ids[$d.nome] = $a.id
    Write-Host "$($d.nome): $($a.id) $(if ($ex) {'(atualizado)'} else {'(criado)'})"
}

# ---------------------------------------------------------------- 10. Config para os fluxos
$cfg = [ordered]@{
    foundry = $FoundryName; resourceGroup = $ResourceGroup; location = $Location
    projectEndpoint = $projectEndpoint; resourceRoot = $resourceRoot
    chatDeployment = $ChatDeployment
    imageModel = $ImageModel; imageDeployment = $ImageDeployment
    videoModel = $VideoModel; videoDeployment = $VideoDeployment; videoDisponivel = $videoOk
    agentImagemId = $ids[$AgentImagem]; agentVideoId = $ids[$AgentVideo]
}
$cfgPath = Join-Path $PSScriptRoot "agentes-foundry.json"
$cfg | ConvertTo-Json | Set-Content -Path $cfgPath -Encoding UTF8
Step "Pronto"
Write-Host @"
Recurso : $FoundryName ($Location)
Projeto : $projectEndpoint
Chat    : $ChatDeployment
Imagem  : $ImageDeployment ($ImageModel v$imgVersion)
Video   : $(if ($videoOk) { "$VideoDeployment ($VideoModel)" } else { 'PENDENTE (sem quota)' })
Agentes : $AgentImagem, $AgentVideo
Config  : $cfgPath

Para usar:
  . "$PSScriptRoot\foundry-fluxos.ps1"
  New-FoundryImage -Ideia "um cozinheiro fritando um ovo numa cozinha moderna"
"@
