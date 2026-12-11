param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$NgArgs
)

$ErrorActionPreference = 'Stop'

$projectDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeExecutable = Join-Path $env:ProgramFiles 'nodejs\node.exe'

if (-not (Test-Path -LiteralPath $nodeExecutable)) {
  throw "No se encontró Node.js en '$nodeExecutable'. Instala Node.js o actualiza serve.ps1 con la ruta correcta."
}

Push-Location $projectDirectory
try {
  & $nodeExecutable 'node_modules/@angular/cli/bin/ng.js' serve --host 127.0.0.1 --port 4200 @NgArgs
  exit $LASTEXITCODE
}
finally {
  Pop-Location
}
