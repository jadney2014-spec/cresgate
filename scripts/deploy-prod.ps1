$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
if (-not (Test-Path "app\.env.prod")) { throw 'Falta o arquivo app\.env.prod (valores do firebaseConfig do projeto de PRODUCAO).' }
$rc = Get-Content .firebaserc -Raw | ConvertFrom-Json
if (-not $rc.projects.prod) { throw 'Falta o projeto prod. Rode: powershell -ExecutionPolicy Bypass -File scripts\set-prod.ps1 -Id SEU-ID-DE-PRODUCAO' }
$pid2 = ((Get-Content "app\.env.prod") | Where-Object { $_ -like 'EXPO_PUBLIC_FIREBASE_PROJECT_ID=*' }) -replace '^[^=]+=', ''
if ($pid2.Trim() -ne $rc.projects.prod) { throw "O PROJECT_ID do .env.prod ($pid2) nao bate com o projeto prod do .firebaserc ($($rc.projects.prod))." }
Write-Host ("Vai publicar em PRODUCAO: " + $rc.projects.prod) -ForegroundColor Yellow
$ok = Read-Host 'Digite PRODUCAO para confirmar'
if ($ok -ne 'PRODUCAO') { Write-Host 'Cancelado.'; return }
Copy-Item "app\.env.prod" "app\.env.local" -Force
try {
  Set-Location (Join-Path $root 'app')
  npx expo export --platform web --clear
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o site.' }
  Set-Location $root
  $hit = Get-ChildItem "app\dist" -Recurse -Filter *.js | Select-String -SimpleMatch $pid2.Trim() -List | Select-Object -First 1
  if (-not $hit) { throw 'O site gerado nao usou as chaves de producao. Cancelado por seguranca.' }
  Copy-Item "app\public\*" "app\dist\" -Recurse -Force -ErrorAction SilentlyContinue
  firebase deploy --only "firestore,hosting" --project prod
} finally {
  Set-Location $root
  if (Test-Path "app\.env.local") { Remove-Item "app\.env.local" -Force }
}