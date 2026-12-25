$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
if (Test-Path "app\.env.local") { Remove-Item "app\.env.local" -Force }
Remove-Item "app\dist" -Recurse -Force -ErrorAction SilentlyContinue
Set-Location (Join-Path $root 'app')
npx expo export --platform web --clear
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o site.' }
Set-Location $root
if (-not (Test-Path "app\dist\index.html")) { throw 'O site nao foi gerado (falta app\dist\index.html). Nada foi publicado.' }
Copy-Item "app\public\*" "app\dist\" -Recurse -Force -ErrorAction SilentlyContinue
$rc = Get-Content .firebaserc -Raw | ConvertFrom-Json
$dev = $rc.projects.dev
if (-not $dev) { throw 'Falta o projeto dev no .firebaserc.' }
firebase deploy --only "firestore,hosting" --project $dev