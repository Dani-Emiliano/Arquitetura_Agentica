[CmdletBinding(DefaultParameterSetName = 'Consultar')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Enviar')]
    [string]$Cena,
    [Parameter(Mandatory, ParameterSetName = 'Enviar')]
    [switch]$EscopoAutorizado,
    [Parameter(Mandatory, ParameterSetName = 'Consultar')]
    [ValidatePattern('^render-[a-f0-9]{32}$')]
    [string]$JobId,
    [Parameter(ParameterSetName = 'Consultar')]
    [string]$Saida
)

$ErrorActionPreference = 'Stop'
$grupo = 'VRO-Demand-Management'
$storage = 'vrovideorenderbr'
$batch = @('--account-name', 'vrovideorender', '--account-endpoint', 'https://vrovideorender.brazilsouth.batch.azure.com')

function Invoke-Azure {
    & az @args
    if ($LASTEXITCODE -ne 0) { throw "Azure CLI falhou: $($args[0..2] -join ' ')." }
}

if ($PSCmdlet.ParameterSetName -eq 'Consultar') {
    $tarefa = Invoke-Azure batch task show @batch --job-id $JobId --task-id blender -o json | ConvertFrom-Json
    if ($tarefa.state -eq 'completed' -and ($tarefa.executionInfo.result -ne 'success' -or $tarefa.executionInfo.exitCode -ne 0 -or $tarefa.executionInfo.failureInfo)) {
        throw "Render $JobId falhou. $($tarefa.executionInfo.failureInfo.message) Veja stderr.txt no Batch."
    }
    if ($tarefa.state -eq 'completed') {
        $blob = "$JobId/previa.mp4"
        $existe = Invoke-Azure storage blob exists --account-name $storage --auth-mode login -c previas -n $blob --query exists -o tsv
        if ($existe -ne 'true') { throw "Render $JobId terminou sem MP4 no Storage." }
        if ($Saida) {
            if ([IO.Path]::GetExtension($Saida) -ne '.mp4' -or (Test-Path -LiteralPath $Saida)) { throw 'Informe um destino MP4 que nao exista.' }
            Invoke-Azure storage blob download --account-name $storage --auth-mode login -c previas -n $blob -f $Saida --overwrite false -o none
        }
        [pscustomobject]@{ JobId = $JobId; Estado = 'completed'; Blob = $blob; Saida = $Saida }
    } else {
        if ($Saida) { throw "Render $JobId ainda esta em $($tarefa.state). Consulte mais tarde." }
        [pscustomobject]@{ JobId = $JobId; Estado = $tarefa.state }
    }
    return
}

if (-not $EscopoAutorizado) { throw 'A cena e o escopo precisam de autorizacao explicita.' }
$arquivo = Get-Item -LiteralPath $Cena
if ($arquivo.PSIsContainer -or $arquivo.Extension -ne '.blend') { throw 'Informe uma cena .blend com os recursos empacotados.' }
$job = 'render-' + [guid]::NewGuid().ToString('N')
$prefixo = "https://$storage.blob.core.windows.net"
$identidade = Invoke-Azure identity show -g $grupo -n vrovideorender-worker --query id -o tsv
$ref = @{ resourceId = $identidade }
$comando = @'
/bin/bash -c 'set -euo pipefail; /opt/blender/blender --background --disable-autoexec cena.blend --python-exit-code 1 --python-expr "import bpy; r=bpy.context.scene.render; r.image_settings.media_type=\"VIDEO\"; r.ffmpeg.format=\"MPEG4\"; r.ffmpeg.codec=\"H264\"; r.use_file_extension=True" -o //previa_ -a; set -- previa_*.mp4; test "$#" -eq 1; test -s "$1"; mv -- "$1" previa.mp4'
'@
$task = @{
    id = 'blender'
    commandLine = $comando.Trim()
    constraints = @{ maxWallClockTime = 'PT30M'; maxTaskRetryCount = 0 }
    resourceFiles = @(@{ httpUrl = "$prefixo/cenas/$job/cena.blend"; filePath = 'cena.blend'; identityReference = $ref })
    outputFiles = @(@{
        filePattern = 'previa.mp4'
        destination = @{ container = @{ containerUrl = "$prefixo/previas"; path = "$job/previa.mp4"; identityReference = $ref } }
        uploadOptions = @{ uploadCondition = 'taskSuccess' }
    })
}

$manifesto = [IO.Path]::GetTempFileName()
try {
    [IO.File]::WriteAllText($manifesto, ($task | ConvertTo-Json -Depth 8))
    Invoke-Azure storage blob upload --account-name $storage --auth-mode login -c cenas -n "$job/cena.blend" -f $arquivo.FullName --overwrite false -o none
    Invoke-Azure batch job create @batch --id $job --pool-id blender-cpu -o none
    Write-Host "Job Batch: $job"
    Invoke-Azure batch task create @batch --job-id $job --json-file $manifesto -o none
    [pscustomobject]@{ JobId = $job; Estado = 'submitted' }
} finally {
    Remove-Item -LiteralPath $manifesto
}
