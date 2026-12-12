<#
  CurbCut - create or update the Marketplace copy of the app (Windows PowerShell 5.1 or newer).

  Start it by double-clicking marketplace-windows.cmd in the project folder.

  Why a copy: once an app is submitted for a Marketplace listing, its installation link stops
  working. The app in this folder keeps its installation link (for testers and the Codegeist
  judges). The copy has its own app ID and is the one listed on the Atlassian Marketplace.
  Both run exactly the same code.

  Every run copies the current code of this folder into the sibling folder <folder>-marketplace,
  keeping the copy's own app ID. The first run registers the copy as a new app; every run then
  deploys it to production. The copy is never installed on a site by this script.

  Options:
    -AppName <name>   name of the copy when it is registered (default: CurbCut Accessibility)
#>
[CmdletBinding()]
param(
    [string]$AppName = 'CurbCut Accessibility'
)

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object -TypeName System.Text.UTF8Encoding -ArgumentList $false } catch { }

$PlaceholderId = '00000000-0000-0000-0000-000000000000'
$IdPattern     = 'ari:cloud:ecosystem::app/[0-9a-fA-F\-]+'
$Utf8NoBom     = New-Object -TypeName System.Text.UTF8Encoding -ArgumentList $false

$Source = Split-Path -Parent $PSScriptRoot
$Target = Join-Path (Split-Path -Parent $Source) ((Split-Path -Leaf $Source) + '-marketplace')

function Stop-Copy {
    param([string]$Message)
    Write-Host ''
    Write-Host ('[GAGAL] ' + $Message) -ForegroundColor Red
    Write-Host 'Kembali ke chat Claude dan tulis: marketplace gagal (sertakan screenshot jendela ini).' -ForegroundColor Yellow
    exit 1
}

function Get-AppUuid {
    param([string]$ManifestPath)
    if (-not (Test-Path -LiteralPath $ManifestPath)) { return '' }
    $m = [regex]::Match([IO.File]::ReadAllText($ManifestPath), $IdPattern)
    if (-not $m.Success) { return '' }
    return $m.Value.Substring($m.Value.LastIndexOf('/') + 1).ToLowerInvariant()
}

# The Developer Space to register the copy in. Only answered automatically when the account
# has exactly one Developer Space; otherwise Forge asks.
function Get-OnlyDeveloperSpaceId {
    $forge = Get-Command forge.cmd -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $forge) { return '' }
    $text = ''
    try { $text = (& $forge.Path 'developer-spaces' 'list' '--json' '--non-interactive' 2>$null | Out-String) } catch { return '' }
    $start = $text.IndexOf('[')
    $end = $text.LastIndexOf(']')
    if ($start -lt 0 -or $end -le $start) { return '' }
    $spaces = $null
    try { $spaces = @($text.Substring($start, $end - $start + 1) | ConvertFrom-Json) } catch { return '' }
    if ($spaces.Count -ne 1) { return '' }
    $id = '' + $spaces[0].id
    if ($id -match '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') { return $id }
    return ''
}

try { $Host.UI.RawUI.WindowTitle = 'CurbCut Marketplace copy' } catch { }
Write-Host ('CurbCut - salinan app untuk Atlassian Marketplace - ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')) -ForegroundColor White
Write-Host ('Folder asli   : ' + $Source)
Write-Host ('Folder salinan: ' + $Target)

if ((Split-Path -Leaf $Source) -like '*-marketplace') {
    Stop-Copy 'Jalankan marketplace-windows.cmd dari folder CurbCut yang asli, bukan dari folder salinannya.'
}
$sourceManifest = Join-Path $Source 'manifest.yml'
if (-not (Test-Path -LiteralPath $sourceManifest)) { Stop-Copy 'manifest.yml tidak ditemukan di folder ini.' }
$sourceId = Get-AppUuid $sourceManifest
if (-not $sourceId -or $sourceId -eq $PlaceholderId) {
    Stop-Copy 'App CurbCut yang asli belum terdaftar. Jalankan setup-windows.cmd dulu.'
}

$targetManifest = Join-Path $Target 'manifest.yml'
$targetId = Get-AppUuid $targetManifest
# A folder copied by hand still carries the original app ID: treat it as not registered yet.
if ($targetId -eq $sourceId) { $targetId = '' }
$registered = [bool]($targetId -and $targetId -ne $PlaceholderId)
if ($registered) {
    Write-Host ('App salinan sudah terdaftar (app/' + $targetId + '): kodenya diperbarui lalu di-deploy.')
} else {
    Write-Host 'App salinan belum terdaftar: akan didaftarkan sebagai app baru.'
    $targetId = $PlaceholderId
}

Write-Host ''
Write-Host '==> Menyalin kode ke folder salinan (pertama kali bisa 1-3 menit) ...' -ForegroundColor Cyan
# Only changed files are copied and nothing in the copy is deleted. The original manifest is
# written separately below, so the copy keeps its own app ID.
$roboArgs = @($Source, $Target, '/E',
    '/XD', (Join-Path $Source 'logs'), (Join-Path $Source '.git'), (Join-Path $Source 'docs'),
    '/XF', $sourceManifest, (Join-Path $Source 'marketplace-windows.cmd'),
    '/MT:16', '/R:2', '/W:2', '/NFL', '/NDL', '/NJH', '/NJS', '/NP')
& robocopy.exe @roboArgs | Out-Null
$rc = $LASTEXITCODE
if ($rc -ge 8) { Stop-Copy ('Gagal menyalin file (robocopy kode ' + $rc + ').') }

$manifestText = [IO.File]::ReadAllText($sourceManifest)
$manifestText = [regex]::Replace($manifestText, $IdPattern, ('ari:cloud:ecosystem::app/' + $targetId))
[IO.File]::WriteAllText($targetManifest, $manifestText, $Utf8NoBom)
Write-Host '    [OK] Kode tersalin.' -ForegroundColor Green

$childArgs = @('-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass',
    '-File', (Join-Path $Target 'scripts\setup-windows.ps1'),
    '-NoInstall', '-Environment', 'production', '-AppName', $AppName)
if ($registered) {
    $childArgs += '-DeployOnly'
} else {
    $spaceId = Get-OnlyDeveloperSpaceId
    if ($spaceId) { $childArgs += @('-DeveloperSpaceId', $spaceId) }
}
& "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" @childArgs
$code = $LASTEXITCODE
try { $Host.UI.RawUI.WindowTitle = 'CurbCut Marketplace copy' } catch { }
if ($code -ne 0) {
    Write-Host ''
    Write-Host 'Kembali ke chat Claude dan tulis: marketplace gagal. Claude bisa membaca log di folder salinan.' -ForegroundColor Yellow
    exit $code
}

Write-Host ''
Write-Host ('App salinan: ari:cloud:ecosystem::app/' + (Get-AppUuid $targetManifest)) -ForegroundColor White
Write-Host 'Kembali ke chat Claude dan tulis: marketplace selesai' -ForegroundColor Yellow
exit 0
