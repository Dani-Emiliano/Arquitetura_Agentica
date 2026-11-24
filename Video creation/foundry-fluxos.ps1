# foundry-fluxos.ps1 - fluxos dos 2 agentes. Uso: . ./foundry-fluxos.ps1
#   New-FoundryImage          -Ideia "..." [-OutFile x.jpg]
#   New-FoundryVideoFromImage -Imagem x.jpg -Movimento "..." [-OutFile y.mp4]

$script:Cfg = Get-Content (Join-Path $PSScriptRoot "agentes-foundry.json") -Raw | ConvertFrom-Json

function Get-AzToken($resource) {
    $t = & az account get-access-token --resource $resource --query accessToken -o tsv
    if ($LASTEXITCODE -ne 0) { throw "Nao consegui token para $resource" }
    return $t
}

function Invoke-FoundryAgent {
    # Executa um agente (assistants API) e devolve o texto da resposta.
    param([Parameter(Mandatory)][string]$AgentId, [Parameter(Mandatory)][string]$Mensagem)
    $ep = $script:Cfg.projectEndpoint
    $h = @{ Authorization = "Bearer $(Get-AzToken 'https://ai.azure.com')" }
    $json = { param($o) , [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $o -Depth 6)) }
    $ct = "application/json; charset=utf-8"
    $thread = Invoke-RestMethod -Method Post -Uri "$ep/threads?api-version=v1" -Headers $h -ContentType $ct -Body (& $json @{})
    Invoke-RestMethod -Method Post -Uri "$ep/threads/$($thread.id)/messages?api-version=v1" -Headers $h -ContentType $ct `
        -Body (& $json @{ role = "user"; content = $Mensagem }) | Out-Null
    $run = Invoke-RestMethod -Method Post -Uri "$ep/threads/$($thread.id)/runs?api-version=v1" -Headers $h -ContentType $ct `
        -Body (& $json @{ assistant_id = $AgentId })
    $fim = (Get-Date).AddSeconds(120)
    while ($run.status -in @("queued", "in_progress")) {
        if ((Get-Date) -gt $fim) { throw "Timeout aguardando o agente." }
        Start-Sleep -Seconds 2
        $run = Invoke-RestMethod -Uri "$ep/threads/$($thread.id)/runs/$($run.id)?api-version=v1" -Headers $h
    }
    if ($run.status -ne "completed") { throw "Agente terminou com status $($run.status): $($run.last_error | ConvertTo-Json -Compress)" }
    $msgs = Invoke-RestMethod -Uri "$ep/threads/$($thread.id)/messages?api-version=v1&order=desc&limit=1" -Headers $h
    return ($msgs.data[0].content | Where-Object { $_.type -eq "text" } | Select-Object -First 1).text.value
}

function ConvertFrom-AgentJson([string]$texto) {
    $m = [regex]::Match($texto, '\{.*\}', 'Singleline')
    if (-not $m.Success) { throw "O agente nao devolveu JSON: $texto" }
    return $m.Value | ConvertFrom-Json
}

function New-FoundryImage {
    # Fluxo 1: ideia -> agente-imagem (prompt) -> FLUX.2-pro -> arquivo de imagem
    param([Parameter(Mandatory)][string]$Ideia, [string]$OutFile = "./imagem-$(Get-Date -Format yyyyMMdd-HHmmss).jpg")
    $c = $script:Cfg
    Write-Host "[1/2] Agente de imagem gerando o prompt..." -ForegroundColor Cyan
    $p = ConvertFrom-AgentJson (Invoke-FoundryAgent -AgentId $c.agentImagemId -Mensagem $Ideia)
    Write-Host "      prompt: $($p.prompt)"
    Write-Host "[2/2] $($c.imageModel) gerando a imagem ($($p.width)x$($p.height))..." -ForegroundColor Cyan
    $h = @{ Authorization = "Bearer $(Get-AzToken 'https://cognitiveservices.azure.com')" }
    $path = ($c.imageModel -replace '\.', '-').ToLower()
    $uri = "https://$($c.foundry).openai.azure.com/providers/blackforestlabs/v1/${path}?api-version=preview"
    $body = @{ model = $c.imageDeployment; prompt = $p.prompt; width = [int]$p.width; height = [int]$p.height; output_format = "jpeg"; num_images = 1 } | ConvertTo-Json
    # O gateway do FLUX rejeita "charset=utf-8" com corpo em bytes; usar JSON simples (o prompt e em ingles/ASCII).
    $uriBody = $body
    $r = $null
    for ($t = 1; $t -le 5 -and -not $r; $t++) {
        try {
            $r = Invoke-RestMethod -Method Post -Uri $uri -Headers $h -ContentType "application/json" -Body $uriBody -TimeoutSec 180
        } catch {
            $cod = [int]$_.Exception.Response.StatusCode
            if ($cod -notin 404, 429 -or $t -eq 5) { throw }
            Write-Host "      HTTP $cod, nova tentativa em 20s ($t/5)..." -ForegroundColor Yellow
            Start-Sleep -Seconds 20
        }
    }
    $dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutFile)
    $b64 = $null; $url = $null
    if ($r.result.image_b64) { $b64 = $r.result.image_b64 }
    elseif ($r.image_b64) { $b64 = $r.image_b64 }
    elseif ($r.data -and $r.data[0].b64_json) { $b64 = $r.data[0].b64_json }
    elseif ($r.data -and $r.data[0].url) { $url = $r.data[0].url }
    elseif ($r.result.sample) { $url = $r.result.sample }
    elseif ($r.sample) { $url = $r.sample }
    elseif ($r.polling_url) {
        $fim = (Get-Date).AddSeconds(180)
        do {
            Start-Sleep -Seconds 2
            $s = Invoke-RestMethod -Uri $r.polling_url -Headers $h
            if ((Get-Date) -gt $fim) { throw "Timeout na geracao da imagem." }
        } while ($s.status -in @("Pending", "Queued", "Processing", "Running"))
        if ($s.result.sample) { $url = $s.result.sample } else { throw "Resposta inesperada: $($s | ConvertTo-Json -Depth 5)" }
    } else { throw "Resposta inesperada do modelo de imagem: $($r | ConvertTo-Json -Depth 5)" }
    if ($b64) { [IO.File]::WriteAllBytes($dest, [Convert]::FromBase64String($b64)) } else { Invoke-WebRequest -Uri $url -OutFile $dest }
    Write-Host "Imagem salva em $dest" -ForegroundColor Green
    return $dest
}

function New-VideoFromImages {
    # Fluxo sem modelo de video: imagens -> video com zoom/pan (efeito Ken Burns) e transicao suave, via ffmpeg.
    # O movimento e de camera sobre a imagem (nao e movimento gerado por IA).
    param([Parameter(Mandatory)][string[]]$Imagens, [double]$SegundosPorImagem = 3, [double]$Transicao = 0.6,
          [string]$OutFile = "./video-imagens-$(Get-Date -Format yyyyMMdd-HHmmss).mp4")
    $fps = 24; $W = 1280; $H = 720
    $n = $Imagens.Count
    $frames = [int]($SegundosPorImagem * $fps)
    $dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutFile)
    $inputs = @(); $filtros = @()
    for ($i = 0; $i -lt $n; $i++) {
        $inputs += @("-loop", "1", "-t", ($SegundosPorImagem + $Transicao).ToString([Globalization.CultureInfo]::InvariantCulture), "-i", (Resolve-Path $Imagens[$i]).Path)
        # alterna: zoom in, zoom out, pan para a direita
        $mov = switch ($i % 3) {
            0 { "z='min(1+0.0012*on,1.25)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'" }
            1 { "z='max(1.25-0.0012*on,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'" }
            2 { "z=1.2:x='(iw-iw/zoom)*on/$frames':y='ih/2-(ih/zoom/2)'" }
        }
        $filtros += "[${i}:v]scale=$($W * 2):$($H * 2):force_original_aspect_ratio=increase,crop=$($W * 2):$($H * 2),zoompan=${mov}:d=$($frames + [int]($Transicao * $fps)):s=${W}x${H}:fps=$fps,setsar=1[v$i]"
    }
    $ult = "v0"
    $inv = [Globalization.CultureInfo]::InvariantCulture
    for ($i = 1; $i -lt $n; $i++) {
        $off = ($i * $SegundosPorImagem).ToString($inv)
        $filtros += "[$ult][v$i]xfade=transition=fade:duration=$($Transicao.ToString($inv)):offset=$((($i * $SegundosPorImagem) - 0).ToString($inv))[x$i]"
        $ult = "x$i"
    }
    $total = ($n * $SegundosPorImagem).ToString($inv)
    $fc = ($filtros -join ";")
    & ffmpeg -y -loglevel error @inputs -filter_complex $fc -map "[$ult]" -t $total -c:v libx264 -pix_fmt yuv420p -crf 18 -r $fps $dest
    if ($LASTEXITCODE -ne 0) { throw "ffmpeg falhou ao montar o video." }
    Write-Host "Video salvo em $dest ($total s, $n imagem(ns))" -ForegroundColor Green
    return $dest
}

function New-FoundryVideoFromImage {
    # Fluxo 2: imagem + movimento -> agente-imagem-para-video (prompt) -> modelo Fal imagem-para-video -> .mp4
    param([Parameter(Mandatory)][string]$Imagem, [Parameter(Mandatory)][string]$Movimento,
          [string]$OutFile = "./video-$(Get-Date -Format yyyyMMdd-HHmmss).mp4")
    $c = $script:Cfg
    if (-not $c.videoDisponivel) {
        throw "Modelo de video ($($c.videoModel)) ainda nao implantado: assinatura sem quota. Apos aprovar, rode setup-foundry-agentes.ps1 de novo."
    }
    Write-Host "[1/2] Agente de video gerando o prompt de movimento..." -ForegroundColor Cyan
    $p = ConvertFrom-AgentJson (Invoke-FoundryAgent -AgentId $c.agentVideoId -Mensagem "Movimento desejado: $Movimento")
    Write-Host "      prompt: $($p.prompt)"
    Write-Host "[2/2] $($c.videoModel) animando a imagem..." -ForegroundColor Cyan
    $h = @{ Authorization = "Bearer $(Get-AzToken 'https://cognitiveservices.azure.com')" }
    $bytes = [IO.File]::ReadAllBytes((Resolve-Path $Imagem))
    $mime = if ($Imagem -match '\.png$') { "image/png" } else { "image/jpeg" }
    $dataUri = "data:$mime;base64,$([Convert]::ToBase64String($bytes))"
    # Host da Fal no seu recurso: cognitiveservices.azure.com. O caminho do modelo (ltx/2.5-fast) e o nome do
    # endpoint de imagem-para-video ainda precisam ser confirmados no card do deployment, apos a quota.
    $base = "https://$($c.foundry).cognitiveservices.azure.com/providers/falai/v1/ltx/2.5-fast"
    $body = @{ model = $c.videoDeployment; prompt = $p.prompt; image_url = $dataUri; duration = [int]$p.duration; resolution = $p.resolution } | ConvertTo-Json
    $job = Invoke-RestMethod -Method Post -Uri "$base/image-to-video" -Headers $h -ContentType "application/json; charset=utf-8" `
        -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 120
    $id = $job.request_id
    $fim = (Get-Date).AddSeconds(900)
    do {
        Start-Sleep -Seconds 5
        $st = Invoke-RestMethod -Uri "$base/requests/$id/status" -Headers $h -TimeoutSec 60
        Write-Host "  status: $($st.status)"
        if ($st.status -in @("FAILED", "CANCELED", "CANCELLED", "ERROR")) { throw "Geracao falhou: $($st | ConvertTo-Json -Depth 5)" }
        if ((Get-Date) -gt $fim) { throw "Timeout de 15 min." }
    } while ($st.status -ne "COMPLETED")
    $res = Invoke-RestMethod -Uri "$base/requests/$id" -Headers $h -TimeoutSec 60
    $dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutFile)
    Invoke-WebRequest -Uri $res.video.url -Headers $h -OutFile $dest -TimeoutSec 300
    Write-Host "Video salvo em $dest" -ForegroundColor Green
    return $dest
}
