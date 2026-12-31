param([switch]$Demo)
$ErrorActionPreference = 'Stop'
# Prefer the installed runtime. Fall back to the local project tooling if needed.
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $inventoryRuntimes = @(
        (Join-Path $env:LOCALAPPDATA 'InventoryTools/node-v22.16.0'),
        (Join-Path $env:TEMP 'stockroom-node-22.22.1/node-v22.22.1-win-x64')
    )
    foreach ($inventoryRuntime in $inventoryRuntimes) {
        if (Test-Path -LiteralPath (Join-Path $inventoryRuntime 'node.exe')) {
            $env:Path = "$inventoryRuntime;$env:Path"
            break
        }
    }
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Install Node 22 LTS and reopen PowerShell.' }
$inventoryNodeVersion = [version]((& node --version).TrimStart('v'))
if ($inventoryNodeVersion -lt [version]'22.12' -or $inventoryNodeVersion.Major -ge 25) { throw 'Use Node >=22.12 and <25, as specified in package.json.' }
Push-Location -LiteralPath $PSScriptRoot
try { if ($Demo) { node scripts/dev.mjs --demo } else { node scripts/dev.mjs } } finally { Pop-Location }
