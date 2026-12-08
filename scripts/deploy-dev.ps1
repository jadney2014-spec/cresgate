$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
if (Test-Path "app\.env.local") { Remove-Item "app\.env.local" -Force }
Set-Location (Join-Path $root 'app')
npx expo export --platform web --clear
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o site.' }
Set-Location $root
Copy-Item "app\public\*" "app\dist\" -Recurse -Force -ErrorAction SilentlyContinue
firebase deploy --only "firestore,hosting" --project dev