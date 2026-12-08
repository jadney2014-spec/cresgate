param([Parameter(Mandatory=$true)][string]$Id)
$f = Join-Path (Split-Path $PSScriptRoot -Parent) '.firebaserc'
$j = Get-Content $f -Raw | ConvertFrom-Json
$dev = $j.projects.dev
$o = [ordered]@{ projects = [ordered]@{ default = $dev; dev = $dev; prod = $Id } }
[System.IO.File]::WriteAllText($f, ($o | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding $false))
Write-Host "Pronto. dev = $dev | prod = $Id" -ForegroundColor Green