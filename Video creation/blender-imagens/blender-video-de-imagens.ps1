<#
.SYNOPSIS
  Gera video a partir de imagens usando o Blender (camera 3D com parallax) e o ffmpeg (transicoes).
.EXAMPLE
  ./blender-video-de-imagens.ps1 -Imagens a.jpg,b.jpg,c.jpg -OutFile ..\saida-foundry\video_blender.mp4
#>
param(
    [Parameter(Mandatory)][string[]]$Imagens,
    [string]$OutFile = "./video_blender.mp4",
    [double]$SegundosPorImagem = 3,
    [double]$Transicao = 0.6,
    [int]$Fps = 24,
    [string]$Blender = (Join-Path $env:LOCALAPPDATA 'Programs\blender-5.3.0-windows-x64\blender.exe')
)
$ErrorActionPreference = "Stop"
$inv = [Globalization.CultureInfo]::InvariantCulture
if (-not (Test-Path $Blender)) { throw "Blender nao encontrado em $Blender" }
$dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutFile)
$work = Join-Path $env:TEMP ("blender-imagens-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $work | Out-Null
$imgs = $Imagens | ForEach-Object { (Resolve-Path $_).Path }

Write-Host "[1/2] Blender renderizando $($imgs.Count) cena(s)..." -ForegroundColor Cyan
$env:VID_TRANSICAO = $Transicao.ToString($inv)
$prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
$log = & $Blender -b -P (Join-Path $PSScriptRoot "video_de_imagens.py") -- $work $SegundosPorImagem.ToString($inv) $Fps @imgs 2>&1 | Out-String
$ErrorActionPreference = $prev
if ($log -notmatch "FIM $($imgs.Count)") { throw "Blender falhou:`n$($log.Substring([Math]::Max(0, $log.Length - 1500)))" }

Write-Host "[2/2] ffmpeg unindo as cenas..." -ForegroundColor Cyan
$n = $imgs.Count
$inputs = @(); $filtros = @()
for ($i = 1; $i -le $n; $i++) {
    $inputs += @("-framerate", $Fps, "-i", (Join-Path $work ("shot_{0:00}\f_%04d.png" -f $i)))
    $filtros += "[$($i - 1):v]setsar=1,format=yuv420p[v$i]"
}
$ult = "v1"
for ($i = 2; $i -le $n; $i++) {
    $off = (($i - 1) * $SegundosPorImagem).ToString($inv)
    $filtros += "[$ult][v$i]xfade=transition=fade:duration=$($Transicao.ToString($inv)):offset=${off}[x$i]"
    $ult = "x$i"
}
$filtros += "[$ult]vignette=PI/6[final]"
$total = ($n * $SegundosPorImagem).ToString($inv)
& ffmpeg -y -loglevel error @inputs -filter_complex ($filtros -join ";") -map "[final]" -t $total -c:v libx264 -pix_fmt yuv420p -crf 17 -r $Fps $dest
if ($LASTEXITCODE -ne 0) { throw "ffmpeg falhou." }
Remove-Item $work -Recurse -Force
Write-Host "Video salvo em $dest ($total s)" -ForegroundColor Green
