param(
    [Parameter(Mandatory = $true)]
    [string]$Video,
    [Parameter(Mandatory = $true)]
    [string]$Saida,
    # Trilha real (ex.: Zapsplat). Se omitida, gera uma trilha-guia provisoria de jazz.
    [string]$Audio
)

$ErrorActionPreference = 'Stop'
$videoArquivo = Get-Item -LiteralPath $Video
$saidaArquivo = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Saida)
if ([IO.Path]::GetExtension($saidaArquivo) -ne '.mp4' -or (Test-Path -LiteralPath $saidaArquivo)) {
    throw 'Informe um caminho .mp4 que ainda nao existe.'
}

$ffmpeg = (Get-Command -Name 'ffmpeg' -CommandType Application -ErrorAction Stop).Source
$duracao = [double](& (Join-Path (Split-Path $ffmpeg) 'ffprobe.exe') -v error -show_entries format=duration -of csv=p=0 $videoArquivo.FullName)
$fadeOut = [math]::Max($duracao - 0.5, 0)
$filtroFade = "afade=t=in:d=0.3,afade=t=out:st=${fadeOut}:d=0.5"

if ($Audio) {
    $audioArquivo = (Get-Item -LiteralPath $Audio).FullName
    & $ffmpeg -hide_banner -loglevel error -i $videoArquivo.FullName -i $audioArquivo -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -af $filtroFade -t $duracao $saidaArquivo
} else {
    # Dm7 (D3 F3 A3 C4) com pulso de 125 BPM
    $acorde = '0.25*sin(2*PI*146.83*t)+0.2*sin(2*PI*174.61*t)+0.2*sin(2*PI*220*t)+0.15*sin(2*PI*261.63*t)'
    $pulso = '(0.6+0.4*pow(sin(PI*t*125/60),2))'
    & $ffmpeg -hide_banner -loglevel error -i $videoArquivo.FullName -f lavfi -i "aevalsrc='($acorde)*$pulso':s=44100:d=$duracao" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -af $filtroFade $saidaArquivo
}
if ($LASTEXITCODE -ne 0) { throw "ffmpeg terminou com codigo $LASTEXITCODE." }
Write-Host "MP4 com audio: $saidaArquivo"
