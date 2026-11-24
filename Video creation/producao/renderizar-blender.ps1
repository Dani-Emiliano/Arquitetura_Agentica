param(
    [Parameter(Mandatory = $true)]
    [string]$Cena,
    [Parameter(Mandatory = $true)]
    [string]$Saida,
    [string]$Blender
)

$ErrorActionPreference = 'Stop'
$cenaArquivo = Get-Item -LiteralPath $Cena
if ($cenaArquivo.PSIsContainer -or $cenaArquivo.Extension -ne '.blend') {
    throw 'Informe um arquivo .blend existente.'
}

$saidaArquivo = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Saida)
if ([IO.Path]::GetExtension($saidaArquivo) -ne '.mp4' -or (Test-Path -LiteralPath $saidaArquivo)) {
    throw 'Informe um caminho .mp4 que ainda nao existe.'
}
$pasta = Split-Path -Parent $saidaArquivo
if (-not (Test-Path -LiteralPath $pasta -PathType Container)) {
    throw 'A pasta de destino precisa existir.'
}

if (-not $Blender) {
    $comando = Get-Command -Name 'blender.exe' -CommandType Application -ErrorAction SilentlyContinue
    $portatil = Join-Path $env:LOCALAPPDATA 'Programs\blender-5.3.0-windows-x64\blender.exe'
    if ($comando) {
        $Blender = $comando.Source
    } elseif (Test-Path -LiteralPath $portatil -PathType Leaf) {
        $Blender = $portatil
    } else {
        throw 'Blender nao encontrado. Informe -Blender com o caminho para blender.exe.'
    }
}
$executavel = (Get-Command -Name $Blender -CommandType Application -ErrorAction Stop).Source
$temporario = Join-Path $pasta ("render-" + [guid]::NewGuid())
$configuracao = @'
import bpy
scene = bpy.context.scene
if scene.camera is None:
    raise ValueError("A cena precisa de uma camera ativa.")
scene.render.image_settings.media_type = "VIDEO"
scene.render.ffmpeg.format = "MPEG4"
scene.render.ffmpeg.codec = "H264"
scene.render.use_file_extension = True
'@

New-Item -ItemType Directory -Path $temporario | Out-Null
try {
    $script = Join-Path $temporario 'configurar-render.py'
    [IO.File]::WriteAllText($script, $configuracao)
    & $executavel --background --disable-autoexec $cenaArquivo.FullName --python-exit-code 1 --python $script -o (Join-Path $temporario 'previa_') -a
    if ($LASTEXITCODE -ne 0) {
        throw "O Blender terminou com codigo $LASTEXITCODE."
    }
    $videos = @(Get-ChildItem -LiteralPath $temporario -File -Filter '*.mp4')
    if ($videos.Count -ne 1 -or $videos[0].Length -eq 0) {
        throw 'O Blender nao produziu exatamente um MP4 com conteudo.'
    }
    [IO.File]::Move($videos[0].FullName, $saidaArquivo)
    Write-Host "MP4: $saidaArquivo"
} finally {
    Get-ChildItem -LiteralPath $temporario -File | Remove-Item -Force
    Remove-Item -LiteralPath $temporario
}
