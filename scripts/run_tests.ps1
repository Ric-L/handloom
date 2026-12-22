# One-command automated test runner for d:\handloom
$ErrorActionPreference = "Stop"

Write-Host "`n=== [1/4] Backend Vet & Unit Tests ===" -ForegroundColor Cyan
Push-Location (Join-Path $PSScriptRoot "..\backend")
go vet ./...
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
go test -count=1 ./...
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "`n=== [2/4] Frontend TypeScript Check ===" -ForegroundColor Cyan
Push-Location (Join-Path $PSScriptRoot "..\frontend")
npx tsc --noEmit
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "`n=== [3/4] Frontend Automated Tests ===" -ForegroundColor Cyan
npm test
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "`n=== [4/4] Live E2E Smoke Tests (skips cleanly if servers are stopped) ===" -ForegroundColor Cyan
npm run test:e2e
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "`nALL AUTOMATED TESTS PASSED." -ForegroundColor Green
