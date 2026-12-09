<#
  CurbCut - one-click setup for Windows (Windows PowerShell 5.1 or newer).

  Start it by double-clicking setup-windows.cmd in the project folder.
  Safe to run again: steps that are already done are skipped.

  Options (pass them to setup-windows.cmd or deploy-windows.cmd):
    -DeployOnly     update an existing setup: npm install, forge deploy, upgrade the installation
    -Site <host>    use this Atlassian site instead of your Forge demo site (example: mysite.atlassian.net)
    -Environment    Forge environment to deploy and install: production (default) or development
    -AppName <name> name used when the app is registered (default: CurbCut)
    -NoInstall      register and deploy only; do not create a demo site or install the app anywhere
                    (used by marketplace-windows.cmd for the Marketplace copy of the app)
    -DeveloperSpaceId <id>  register into this Developer Space without asking

  Your Atlassian API token is typed only into Forge's own prompt. This script never reads it,
  never stores it and never writes it to the log. Interactive steps are not logged at all.
#>
[CmdletBinding()]
param(
    [switch]$DeployOnly,
    [string]$Site = '',
    [ValidateSet('production', 'development')]
    [string]$Environment = 'production',
    [string]$AppName = 'CurbCut',
    [switch]$NoInstall,
    [string]$DeveloperSpaceId = ''
)

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object -TypeName System.Text.UTF8Encoding -ArgumentList $false } catch { }
$OutputEncoding = New-Object -TypeName System.Text.UTF8Encoding -ArgumentList $false

$NodeMajor     = 24
$MinForgeCli   = [version]'16.0.0'
$PlaceholderId = '00000000-0000-0000-0000-000000000000'
$TokenUrl      = 'https://go.atlassian.com/forge-cli-api-token'
$ForgeEnv      = $Environment
$WindowTitle   = 'CurbCut setup'

$Root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $Root

$LogDir = Join-Path $Root 'logs'
if (-not (Test-Path -LiteralPath $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }
$Mode = 'setup'
if ($DeployOnly) { $Mode = 'deploy' }
$LogFile = Join-Path $LogDir ('{0}-{1}.txt' -f $Mode, (Get-Date -Format 'yyyyMMdd-HHmmss'))
$script:LastCode = 0

# ------------------------------------------------------------------ output and log

function Write-Log {
    param([string]$Text = '', [string]$Color = 'Gray')
    Write-Host $Text -ForegroundColor $Color
    try { Add-Content -LiteralPath $LogFile -Value $Text -Encoding UTF8 } catch { }
}
function Write-Step {
    param([string]$Text)
    Write-Log ''
    Write-Log ('==> ' + $Text) 'Cyan'
}
function Write-Ok {
    param([string]$Text)
    Write-Log ('    [OK] ' + $Text) 'Green'
}
function Write-Warn {
    param([string]$Text)
    Write-Log ('    [!] ' + $Text) 'Yellow'
}
function Write-Info {
    param([string]$Text)
    Write-Log ('    ' + $Text) 'Gray'
}
function Write-Ask {
    param([string]$Text)
    Write-Log ('    ' + $Text) 'White'
}

function Reset-Title {
    try { $Host.UI.RawUI.WindowTitle = $WindowTitle } catch { }
}

function Stop-Setup {
    param([string]$Message, [int]$Code = 1)
    Reset-Title
    Write-Log ''
    Write-Log ('[GAGAL] ' + $Message) 'Red'
    Write-Log ''
    Write-Log ('Log lengkap: ' + $LogFile) 'Yellow'
    Write-Log 'Kembali ke chat Claude dan tulis: setup gagal. Claude bisa membaca log ini.' 'Yellow'
    exit $Code
}

# ------------------------------------------------------------------ running commands

# Non-interactive command: output is shown and written to the log.
function Invoke-Logged {
    param([string]$Exe, [string[]]$ArgList = @(), [switch]$Quiet)
    Write-Log ('    > ' + [IO.Path]::GetFileNameWithoutExtension($Exe) + ' ' + ($ArgList -join ' ')) 'DarkGray'
    $lines = New-Object -TypeName 'System.Collections.Generic.List[string]'
    & $Exe @ArgList 2>&1 | ForEach-Object {
        if ($_ -is [System.Management.Automation.ErrorRecord]) { $line = ('' + $_.Exception.Message).TrimEnd() }
        else { $line = ('' + $_).TrimEnd() }
        $lines.Add($line)
        if (-not $Quiet) { Write-Log ('      ' + $line) 'Gray' }
    }
    $code = $LASTEXITCODE
    Reset-Title
    if ($Quiet -and $code -ne 0) {
        foreach ($l in $lines) { Write-Log ('      ' + $l) 'Gray' }
    }
    return New-Object -TypeName PSObject -Property @{ ExitCode = $code; Output = ($lines -join "`n") }
}

# Interactive command: runs in this console window with a real keyboard, nothing is logged
# (this is where you type your email and token). The exit code goes to $script:LastCode.
function Invoke-Interactive {
    param([string]$Exe, [string[]]$ArgList = @())
    Write-Log ('    > ' + [IO.Path]::GetFileNameWithoutExtension($Exe) + ' ' + ($ArgList -join ' ') + '   [interaktif, tidak dicatat]') 'DarkGray'
    $parts = @()
    foreach ($a in $ArgList) {
        if ($a -match '[\s"&|<>^]') { $parts += ('"' + ($a -replace '"', '""') + '"') } else { $parts += $a }
    }
    $shell = $env:ComSpec
    if (-not $shell) { $shell = 'cmd.exe' }
    $psi = New-Object -TypeName System.Diagnostics.ProcessStartInfo
    $psi.FileName = $shell
    $psi.Arguments = '/d /s /c ""' + $Exe + '" ' + ($parts -join ' ') + '"'
    $psi.UseShellExecute = $false
    $psi.WorkingDirectory = $Root
    # Make sure Forge shows its questions here, even if it wrongly thinks an AI agent is typing.
    $psi.EnvironmentVariables['FORGE_NON_INTERACTIVE'] = 'off'
    $proc = [System.Diagnostics.Process]::Start($psi)
    $proc.WaitForExit()
    $script:LastCode = $proc.ExitCode
    Reset-Title
    Write-Log ('      selesai (exit code ' + $script:LastCode + ')') 'DarkGray'
}

# ------------------------------------------------------------------ helpers

function Update-SessionPath {
    $current = @($env:Path -split ';' | Where-Object { $_ })
    $extra = @()
    foreach ($scope in @('Machine', 'User')) {
        $value = [Environment]::GetEnvironmentVariable('Path', $scope)
        if ($value) { $extra += @($value -split ';' | Where-Object { $_ }) }
    }
    if ($env:ProgramFiles) { $extra += (Join-Path $env:ProgramFiles 'nodejs') }
    if ($env:APPDATA) { $extra += (Join-Path $env:APPDATA 'npm') }
    foreach ($dir in $extra) {
        if ($current -notcontains $dir) { $current += $dir }
    }
    $env:Path = ($current -join ';')
}

function Get-NodeVersion {
    $node = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $node) { return $null }
    $raw = '' + (& $node.Path --version 2>$null | Select-Object -First 1)
    if ($raw -match 'v(\d+)\.(\d+)\.(\d+)') {
        return [version]('{0}.{1}.{2}' -f $Matches[1], $Matches[2], $Matches[3])
    }
    return $null
}

function Test-NodeOk {
    param($Version)
    if ($null -eq $Version) { return $false }
    if ($Version.Major -eq 22) { return ($Version -ge [version]'22.23.4') }
    if ($Version.Major -eq 24) { return ($Version -ge [version]'24.22.1') }
    return $false
}

function Install-Node {
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    } catch { }
    Write-Info ('Mencari Node.js ' + $NodeMajor + ' LTS terbaru di nodejs.org ...')
    $index = $null
    try { $index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing }
    catch { Stop-Setup ('Tidak bisa menghubungi nodejs.org (' + $_.Exception.Message + '). Cek internet lalu jalankan lagi.') }
    $release = $null
    foreach ($item in $index) {
        if (('' + $item.version) -like ('v' + $NodeMajor + '.*')) { $release = $item; break }
    }
    if (-not $release) { Stop-Setup ('Node.js ' + $NodeMajor + ' tidak ditemukan di nodejs.org.') }
    $version = '' + $release.version
    $arch = 'x64'
    if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { $arch = 'arm64' }
    $msiName = 'node-' + $version + '-' + $arch + '.msi'
    $baseUrl = 'https://nodejs.org/dist/' + $version + '/'
    $msiPath = Join-Path $env:TEMP $msiName
    Write-Info ('Mengunduh ' + $msiName + ' (sekitar 30 MB) ...')
    $sumsResponse = $null
    try {
        Invoke-WebRequest -Uri ($baseUrl + $msiName) -OutFile $msiPath -UseBasicParsing
        $sumsResponse = Invoke-WebRequest -Uri ($baseUrl + 'SHASUMS256.txt') -UseBasicParsing
    } catch {
        Stop-Setup ('Gagal mengunduh Node.js (' + $_.Exception.Message + ').')
    }
    $sums = $sumsResponse.Content
    if ($sums -is [byte[]]) { $sums = [System.Text.Encoding]::ASCII.GetString($sums) }
    $expected = ''
    foreach ($line in (('' + $sums) -split "`n")) {
        $cols = @($line.Trim() -split '\s+')
        if ($cols.Count -ge 2 -and $cols[1] -eq $msiName) { $expected = $cols[0].ToLowerInvariant() }
    }
    $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $msiPath).Hash.ToLowerInvariant()
    if (-not $expected -or $expected -ne $actual) {
        Remove-Item -LiteralPath $msiPath -Force -ErrorAction SilentlyContinue
        Stop-Setup 'Checksum installer Node.js tidak cocok dengan nodejs.org, jadi file dihapus demi keamanan. Jalankan lagi.'
    }
    Write-Ok ('Checksum SHA-256 cocok dengan nodejs.org (' + $actual.Substring(0, 16) + '...).')
    Write-Ask '>> Windows akan meminta izin (UAC) untuk memasang Node.js: klik Yes.'
    $proc = Start-Process -FilePath 'msiexec.exe' -ArgumentList ('/i "' + $msiPath + '" /passive /norestart') -Wait -PassThru
    $code = $proc.ExitCode
    Remove-Item -LiteralPath $msiPath -Force -ErrorAction SilentlyContinue
    if ($code -eq 0 -or $code -eq 3010) { Write-Ok ('Node.js ' + $version + ' terpasang.'); return }
    if ($code -eq 1602 -or $code -eq 1223) { Stop-Setup 'Pemasangan Node.js dibatalkan (izin UAC tidak diberikan). Jalankan lagi lalu klik Yes.' }
    if ($code -eq 1618) { Stop-Setup 'Ada instalasi lain yang sedang berjalan di Windows. Tunggu sebentar lalu jalankan lagi.' }
    Stop-Setup ('Installer Node.js gagal (kode ' + $code + ').')
}

# npm install that survives a flaky connection: a stalled download is detected after 2 minutes
# (npm's default is 5), each request is retried, and the whole install is retried up to 4 times.
# Packages that already downloaded come from npm's cache, so every retry makes progress.
function Invoke-NpmInstall {
    param([string[]]$ArgList, [switch]$PreferOffline)
    $netArgs = @('--no-audit', '--no-fund', '--fetch-timeout=120000', '--fetch-retries=5',
        '--fetch-retry-mintimeout=5000', '--fetch-retry-maxtimeout=60000', '--maxsockets=8')
    if ($PreferOffline) { $netArgs += '--prefer-offline' }
    $retryable = 'EIDLETIMEOUT|ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNECTIONTIMEOUT|ERESPONSETIMEOUT|ETRANSFERTIMEOUT|EPERM|EBUSY|EACCES|socket hang up|network'
    $maxAttempts = 4
    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        if ($attempt -gt 1) {
            Write-Warn ('Koneksi ke npm tersendat. Mencoba lagi otomatis (' + $attempt + ' dari ' + $maxAttempts + '); paket yang sudah terunduh tidak diunduh ulang ...')
            Start-Sleep -Seconds 10
        }
        $result = Invoke-Logged $NpmCmd ($ArgList + $netArgs)
        if ($result.ExitCode -eq 0) { return $true }
        if ($result.Output -notmatch $retryable) { return $false }
    }
    return $false
}

function Find-ForgeCmd {
    param([string]$NpmCmd)
    $found = Get-Command forge.cmd -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { return $found.Path }
    $prefix = ('' + (& $NpmCmd prefix --global 2>$null | Select-Object -First 1)).Trim()
    if ($prefix) {
        $candidate = Join-Path $prefix 'forge.cmd'
        if (Test-Path -LiteralPath $candidate) {
            $env:Path = $env:Path + ';' + $prefix
            return $candidate
        }
    }
    return $null
}

function Get-SiteHost {
    param([string]$Text)
    $m = [regex]::Match('' + $Text, '([a-z0-9][a-z0-9\-]*\.(atlassian\.net|jira\.com))', 'IgnoreCase')
    if ($m.Success) { return $m.Groups[1].Value.ToLowerInvariant() }
    return ''
}

function Find-JiraInstallation {
    param([string]$Text, [string]$SiteHostName)
    $start = $Text.IndexOf('[')
    $end = $Text.LastIndexOf(']')
    if ($start -lt 0 -or $end -le $start) { return $null }
    $items = $null
    try { $items = $Text.Substring($start, $end - $start + 1) | ConvertFrom-Json } catch { return $null }
    foreach ($item in $items) {
        $product = '' + $item.product
        $siteName = '' + $item.site
        if ($product -notmatch 'jira') { continue }
        if ($SiteHostName -and $siteName -and ($siteName -notlike ('*' + $SiteHostName + '*'))) { continue }
        return $item
    }
    return $null
}

function Read-ManifestText {
    return [IO.File]::ReadAllText((Join-Path $Root 'manifest.yml'))
}

# ------------------------------------------------------------------ start

Reset-Title
Write-Log ('CurbCut ' + $Mode + ' - ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')) 'White'
Write-Log ('Folder  : ' + $Root)
Write-Log ('Windows : ' + [Environment]::OSVersion.VersionString + ' | PowerShell ' + $PSVersionTable.PSVersion.ToString() + ' | ' + $env:PROCESSOR_ARCHITECTURE)
Write-Log ('Log     : ' + $LogFile)

if (-not (Test-Path -LiteralPath (Join-Path $Root 'manifest.yml'))) {
    Stop-Setup 'manifest.yml tidak ditemukan. Jalankan script ini dari folder proyek CurbCut.'
}

$Site = (($Site.Trim()) -replace '^https?://', '') -replace '/.*$', ''

if ($DeployOnly -and (Read-ManifestText).Contains($PlaceholderId)) {
    Write-Warn 'Setup pertama belum selesai (app belum terdaftar), jadi yang dijalankan adalah setup lengkap.'
    $DeployOnly = $false
}

if (-not $DeployOnly) {
    Write-Log ''
    if ($NoInstall) {
        Write-Log ('Script ini akan mendaftarkan app "' + $AppName + '" dari folder ini lalu men-deploy-nya ke ' + $ForgeEnv + ':') 'White'
        Write-Log '  1. Memeriksa Node.js, Forge CLI dan login Forge (yang sudah beres dilewati)' 'White'
        Write-Log ('  2. npm install, mendaftarkan app "' + $AppName + '" (app ID baru), lalu deploy') 'White'
        Write-Log '  App ini TIDAK dipasang ke site mana pun dan tidak membuat demo site.' 'White'
    } else {
        Write-Log 'Script ini akan menyiapkan CurbCut di laptop ini (langkah yang sudah beres akan dilewati):' 'White'
        Write-Log '  1. Memasang Node.js 24 LTS dari nodejs.org (sekitar 30 MB, Windows akan minta izin/UAC)' 'White'
        Write-Log '  2. Memasang Forge CLI dari npm (npm install -g @forge/cli@latest)' 'White'
        Write-Log '  3. Login Forge: KAMU yang membuat token dan memasukkannya (token tidak pernah masuk log)' 'White'
        Write-Log '  4. Membuat demo site Atlassian untuk akunmu (Jira + Confluence + Rovo)' 'White'
        Write-Log '  5. npm install, mendaftarkan app CurbCut, deploy, lalu memasangnya ke Jira' 'White'
    }
    Write-Log ''
    $answer = Read-Host 'Lanjut? Ketik Y lalu Enter'
    if (('' + $answer).Trim() -notmatch '^(y|ya|yes)$') {
        Write-Log 'Dibatalkan. Tidak ada yang diubah.' 'Yellow'
        exit 0
    }
}

# ------------------------------------------------------------------ 1. Node.js

Write-Step '1/7  Node.js'
Update-SessionPath
$nodeVersion = Get-NodeVersion
if (Test-NodeOk $nodeVersion) {
    Write-Ok ('Node.js v' + $nodeVersion + ' sudah terpasang.')
} elseif ($nodeVersion -and $nodeVersion.Major -gt $NodeMajor) {
    Write-Warn ('Node.js v' + $nodeVersion + ' terpasang. Forge resmi mendukung 22.x dan 24.x; kita coba lanjut dengan versi ini.')
} elseif ($DeployOnly) {
    Stop-Setup 'Node.js belum siap. Jalankan setup-windows.cmd dulu.'
} else {
    if ($nodeVersion) {
        Write-Info ('Node.js v' + $nodeVersion + ' terlalu lama untuk Forge CLI; akan dipasang Node.js ' + $NodeMajor + ' LTS.')
    } else {
        Write-Info 'Node.js belum terpasang.'
    }
    Install-Node
    Update-SessionPath
    $nodeVersion = Get-NodeVersion
    if (-not $nodeVersion) {
        Stop-Setup 'Node.js sudah dipasang tetapi belum terbaca. Tutup jendela ini lalu jalankan setup-windows.cmd sekali lagi.'
    }
    Write-Ok ('Node.js v' + $nodeVersion + ' siap.')
}

$NodeExe = (Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Path
$NpmCmd = Join-Path (Split-Path -Parent $NodeExe) 'npm.cmd'
if (-not (Test-Path -LiteralPath $NpmCmd)) {
    $npmFound = Get-Command npm.cmd -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $npmFound) { Stop-Setup 'npm tidak ditemukan. Pasang ulang Node.js lalu jalankan lagi.' }
    $NpmCmd = $npmFound.Path
}

# ------------------------------------------------------------------ 2. Forge CLI

Write-Step '2/7  Forge CLI'
$ForgeCmd = Find-ForgeCmd $NpmCmd
$needInstall = $true
if ($ForgeCmd) {
    $ver = Invoke-Logged $ForgeCmd @('--version')
    $m = [regex]::Match($ver.Output, '(\d+)\.(\d+)\.(\d+)')
    if ($m.Success -and ([version]$m.Value -ge $MinForgeCli)) {
        $needInstall = $false
        Write-Ok ('Forge CLI ' + $m.Value + ' sudah terpasang.')
    } else {
        Write-Info 'Forge CLI versi lama; akan diperbarui.'
    }
}
if ($needInstall) {
    if ($DeployOnly) { Stop-Setup 'Forge CLI belum siap. Jalankan setup-windows.cmd dulu.' }
    Write-Info 'Memasang Forge CLI dari npm (1-3 menit) ...'
    Remove-Item -Path Env:\NODE_ENV -ErrorAction SilentlyContinue
    if (-not (Invoke-NpmInstall @('install', '--global', '@forge/cli@latest'))) {
        Stop-Setup 'Gagal memasang Forge CLI (npm install -g @forge/cli@latest). Cek koneksi internet lalu jalankan lagi.'
    }
    Update-SessionPath
    $ForgeCmd = Find-ForgeCmd $NpmCmd
    if (-not $ForgeCmd) { Stop-Setup 'Forge CLI terpasang tetapi belum terbaca. Tutup jendela ini lalu jalankan lagi.' }
    $null = Invoke-Logged $ForgeCmd @('--version')
    Write-Ok 'Forge CLI terpasang.'
}
# Needed so Forge commands can run without questions. This turns OFF sending CLI usage analytics
# to Atlassian; change it any time with: forge settings set usage-analytics true
$null = Invoke-Logged $ForgeCmd @('settings', 'set', 'usage-analytics', 'false')

# ------------------------------------------------------------------ 3. Login

Write-Step '3/7  Login Atlassian untuk Forge'
$who = Invoke-Logged $ForgeCmd @('whoami', '--non-interactive') -Quiet
if ($who.ExitCode -eq 0) {
    Write-Ok 'Sudah login.'
} elseif ($DeployOnly) {
    Stop-Setup 'Belum login ke Forge. Jalankan setup-windows.cmd dulu.'
} else {
    Write-Log ''
    Write-Ask '>> Bagian ini KAMU yang mengerjakan. Token itu rahasia: jangan kirim ke siapa pun, termasuk Claude.'
    Write-Ask '   a. Browser akan membuka halaman API token Atlassian. Login atau daftar akun Atlassian jika diminta.'
    Write-Ask '   b. Jika form token belum terbuka, klik "Create API token with scopes".'
    Write-Ask '      Nama: forge-cli. Masa berlaku (expiry): pilih yang paling panjang.'
    Write-Ask '   c. Pilih "Forge" sebagai app, biarkan scope yang direkomendasikan, klik "Create token", lalu "Copy".'
    Write-Ask '   d. Kembali ke jendela ini. Ketik email akun Atlassian-mu, tekan Enter.'
    Write-Ask '   e. Saat diminta token: tekan Ctrl+V (atau klik kanan) untuk paste, lalu Enter.'
    Write-Ask '      Token memang tidak terlihat saat di-paste. Itu normal.'
    Write-Log ''
    $null = Read-Host '   Tekan Enter untuk membuka halaman token di browser'
    try { Start-Process $TokenUrl } catch { Write-Warn ('Buka manual di browser: ' + $TokenUrl) }
    for ($try = 1; $try -le 3; $try++) {
        Invoke-Interactive $ForgeCmd @('login')
        $who = Invoke-Logged $ForgeCmd @('whoami', '--non-interactive') -Quiet
        if ($who.ExitCode -eq 0) { break }
        if ($try -lt 3) {
            Write-Warn 'Login belum berhasil. Cek lagi: email sama dengan akun Atlassian-mu, token dibuat lewat "Create API token with scopes" dengan app Forge, dan di-paste utuh.'
            $again = Read-Host '   Tekan Enter untuk mencoba lagi (atau ketik N lalu Enter untuk berhenti)'
            if (('' + $again).Trim() -match '^(n|no|tidak)$') { break }
        }
    }
    if ($who.ExitCode -ne 0) {
        Stop-Setup 'Login belum berhasil. Jalankan setup-windows.cmd lagi; pastikan token dibuat lewat "Create API token with scopes" dengan app Forge, dan email-nya sama dengan akun Atlassian-mu.'
    }
    Write-Ok 'Login berhasil.'
}

# ------------------------------------------------------------------ 4. Demo site

Write-Step '4/7  Demo site Atlassian'
$SiteHost = ''
if ($NoInstall) {
    Write-Info 'Dilewati (app ini tidak dipasang ke site).'
} elseif ($Site) {
    $SiteHost = $Site.ToLowerInvariant()
    Write-Ok ('Memakai site pilihanmu: https://' + $SiteHost)
} elseif ($DeployOnly) {
    Write-Info 'Dilewati (mode deploy).'
} else {
    Write-Info 'Memeriksa atau membuat demo site. Bisa sampai 3 menit ...'
    $prov = Invoke-Logged $ForgeCmd @('site', 'provision', '--non-interactive')
    if ($prov.ExitCode -ne 0 -and $prov.Output -match 'MISSING_INPUT|needs an answer|needs input') {
        Write-Warn 'Forge butuh jawabanmu untuk membuat demo site; dijalankan ulang secara interaktif ...'
        Invoke-Interactive $ForgeCmd @('site', 'provision')
        $prov = Invoke-Logged $ForgeCmd @('site', 'provision', '--non-interactive')
    }
    $SiteHost = Get-SiteHost $prov.Output
    if ($prov.ExitCode -ne 0) {
        Write-Warn 'Demo site belum bisa dibuat sekarang. Setup tetap lanjut; detailnya ada di log.'
    } elseif ($SiteHost) {
        Write-Ok ('Demo site: https://' + $SiteHost)
    } else {
        Write-Warn 'Demo site masih disiapkan di latar belakang. Setup tetap lanjut.'
    }
}

# ------------------------------------------------------------------ 5. Dependencies

Write-Step '5/7  Dependensi proyek (npm install)'
if (-not (Invoke-NpmInstall @('install') -PreferOffline)) {
    Stop-Setup 'npm install gagal walau sudah dicoba beberapa kali. Cek koneksi internet (atau coba hotspot HP), lalu jalankan lagi; paket yang sudah terunduh tidak diunduh ulang.'
}
Write-Ok 'Dependensi terpasang.'

# ------------------------------------------------------------------ 6. Register and deploy

Write-Step '6/7  Daftarkan dan deploy app'
if ((Read-ManifestText).Contains($PlaceholderId)) {
    if ($DeployOnly) { Stop-Setup 'App belum terdaftar. Jalankan setup-windows.cmd dulu.' }
    $regArgs = @('register', $AppName)
    Write-Ask '>> Forge akan menanyakan beberapa hal:'
    if ($DeveloperSpaceId) {
        $regArgs += @('--developer-space-id', $DeveloperSpaceId)
        Write-Ask '   - Developer Space sudah dipilihkan (sama dengan app CurbCut yang pertama).'
    } elseif ($NoInstall) {
        Write-Ask '   - Developer Space: pilih yang SAMA dengan app CurbCut yang pertama.'
    } else {
        Write-Ask '   - Developer Space: pilih yang sudah ada, atau buat baru (nama bebas, misalnya namamu).'
    }
    Write-Ask '   - Developer Terms dan Privacy Policy: baca, lalu putuskan. Harus disetujui agar app bisa didaftarkan.'
    Invoke-Interactive $ForgeCmd $regArgs
    if ((Read-ManifestText).Contains($PlaceholderId)) {
        Stop-Setup 'Pendaftaran app belum selesai (app id di manifest.yml belum berubah).'
    }
}
$appId = [regex]::Match((Read-ManifestText), 'ari:cloud:ecosystem::app/[0-9a-fA-F\-]+').Value
Write-Ok ('App terdaftar: ' + $appId)

# Full lint report in the log (forge deploy only prints a count).
$null = Invoke-Logged $ForgeCmd @('lint', '--non-interactive', '-e', $ForgeEnv)
Write-Info ('Deploy ke environment ' + $ForgeEnv + ' (2-5 menit) ...')
$dep = Invoke-Logged $ForgeCmd @('deploy', '--non-interactive', '-e', $ForgeEnv)
if ($dep.ExitCode -ne 0) {
    if ($dep.Output -match 'MISSING_INPUT|needs an answer|needs input') {
        Write-Warn 'Deploy butuh jawabanmu; dijalankan ulang secara interaktif ...'
        Invoke-Interactive $ForgeCmd @('deploy', '-e', $ForgeEnv)
        if ($script:LastCode -ne 0) { Stop-Setup 'Deploy gagal.' }
    } else {
        Stop-Setup 'Deploy gagal. Penyebabnya tercatat di log.'
    }
}
Write-Ok 'Deploy berhasil.'

# ------------------------------------------------------------------ 7. Install into Jira

Write-Step '7/7  Pasang app ke Jira'
if ($NoInstall) {
    Write-Info 'Dilewati (app ini tidak dipasang ke site).'
    Reset-Title
    Write-Log ''
    Write-Log '=================================================================' 'Green'
    Write-Log ' SELESAI' 'Green'
    Write-Log '=================================================================' 'Green'
    Write-Log (' App "' + $AppName + '" terdaftar dan ter-deploy ke ' + $ForgeEnv + ':') 'White'
    Write-Log ('   ' + $appId) 'White'
    Write-Log ' App ini tidak dipasang ke site mana pun.' 'White'
    Write-Log (' Log: ' + $LogFile) 'DarkGray'
    exit 0
}
$installArgs = @('install', '--product', 'jira', '-e', $ForgeEnv)
if ($Site) { $installArgs += @('--site', $Site) } else { $installArgs += '--demo-site' }

$existing = $null
$list = Invoke-Logged $ForgeCmd @('install', 'list', '--json', '--non-interactive', '-e', $ForgeEnv) -Quiet
if ($list.ExitCode -eq 0) { $existing = Find-JiraInstallation $list.Output $SiteHost }

# A site holds only one environment of the app. Look for the other environment, so a site
# can move from development to production (or back).
$otherEnv = 'development'
if ($ForgeEnv -eq 'development') { $otherEnv = 'production' }
$other = $null
if (-not $existing) {
    $otherList = Invoke-Logged $ForgeCmd @('install', 'list', '--json', '--non-interactive', '-e', $otherEnv) -Quiet
    if ($otherList.ExitCode -eq 0) { $other = Find-JiraInstallation $otherList.Output $SiteHost }
}

if ($existing) {
    if (-not $SiteHost) { $SiteHost = Get-SiteHost ('' + $existing.site) }
    Write-Info ('Versi ' + $ForgeEnv + ' sudah terpasang di ' + $existing.site + ' (status: ' + $existing.status + ').')
    if (('' + $existing.status) -match 'Up-to-date') {
        Write-Ok 'Instalasi sudah versi terbaru.'
    } else {
        Write-Ask '>> Izin (scopes) app berubah. Forge akan menampilkannya; jawab Yes jika setuju meng-upgrade.'
        Invoke-Interactive $ForgeCmd ($installArgs + @('--upgrade'))
        if ($script:LastCode -ne 0) { Stop-Setup 'Upgrade instalasi gagal.' }
        Write-Ok 'Instalasi di-upgrade.'
    }
} else {
    if ($other) {
        $otherHost = Get-SiteHost ('' + $other.site)
        if (-not $SiteHost) { $SiteHost = $otherHost }
        Write-Log ''
        Write-Ask ('>> Di ' + $other.site + ' masih terpasang CurbCut versi ' + $otherEnv + '.')
        Write-Ask ('   Satu site hanya bisa memakai satu versi, jadi versi ' + $otherEnv + ' dicopot dulu, lalu versi ' + $ForgeEnv + ' dipasang.')
        Write-Ask '   Work item, data contoh dan hasil tes tetap ada karena tersimpan di Jira.'
        Write-Ask '   Yang hilang hanya pengaturan laporan dan catatan laporan terakhir (untuk daftar perubahan).'
        $answer = Read-Host ('   Copot versi ' + $otherEnv + ' lalu pasang versi ' + $ForgeEnv + '? Ketik Y lalu Enter')
        if (('' + $answer).Trim() -notmatch '^(y|ya|yes)$') {
            Write-Log ('Dibatalkan. Versi ' + $otherEnv + ' tetap terpasang.') 'Yellow'
            exit 0
        }
        $unArgs = @('uninstall', '-e', $otherEnv, '--site', $otherHost, '--product', 'jira')
        $un = Invoke-Logged $ForgeCmd ($unArgs + @('--non-interactive'))
        if ($un.ExitCode -ne 0 -and $un.Output -match 'MISSING_INPUT|needs an answer|needs input') {
            Write-Ask '>> Forge minta konfirmasi untuk mencopot. Jawab Yes.'
            Invoke-Interactive $ForgeCmd $unArgs
            if ($script:LastCode -ne 0) { Stop-Setup ('Gagal mencopot versi ' + $otherEnv + '.') }
        } elseif ($un.ExitCode -ne 0) {
            Stop-Setup ('Gagal mencopot versi ' + $otherEnv + '. Detailnya ada di log.')
        }
        Write-Ok ('Versi ' + $otherEnv + ' sudah dicopot.')
        Start-Sleep -Seconds 10
        $installArgs = @('install', '--product', 'jira', '-e', $ForgeEnv, '--site', $otherHost)
    }
    if ($other -or -not $DeployOnly) {
        Write-Ask '>> Forge akan menampilkan izin (scopes) yang diminta CurbCut:'
        Write-Ask '   membaca dan menulis work item Jira (read:jira-work, write:jira-work) serta penyimpanan app (storage:app).'
        Write-Ask '   Jawab Yes jika kamu setuju memasangnya ke site-mu.'
        Invoke-Interactive $ForgeCmd $installArgs
        if ($script:LastCode -ne 0) {
            Stop-Setup 'Pemasangan ke Jira belum berhasil. Jika demo site masih disiapkan, tunggu 10 menit lalu jalankan setup-windows.cmd lagi.' 2
        }
        Write-Ok ('CurbCut versi ' + $ForgeEnv + ' terpasang di Jira.')
    } else {
        Write-Warn 'Belum ada instalasi di Jira. Jalankan setup-windows.cmd untuk memasangnya.'
    }
}

if (-not $SiteHost -and -not $DeployOnly) {
    $again = Invoke-Logged $ForgeCmd @('site', 'provision', '--non-interactive') -Quiet
    $SiteHost = Get-SiteHost $again.Output
}

# ------------------------------------------------------------------ done

Reset-Title
Write-Log ''
Write-Log '=================================================================' 'Green'
Write-Log ' SELESAI' 'Green'
Write-Log '=================================================================' 'Green'
if ($SiteHost) { Write-Log (' Site Jira kamu: https://' + $SiteHost) 'White' }
Write-Log ' Coba sekarang:' 'White'
Write-Log '  1. Buka site Jira di atas (login dengan akun Atlassian yang sama).' 'White'
Write-Log '  2. Buka sebuah space, lalu pilih tab CurbCut accessibility (kalau tidak terlihat, ada di More).' 'White'
Write-Log '  3. Klik "Load sample work items" untuk memuat 9 contoh story.' 'White'
Write-Log '  4. Buka salah satu work item: bagian Accessibility (CurbCut) ada di kolom kanan.' 'White'
Write-Log ''
Write-Log ' Lalu kembali ke chat Claude dan tulis: setup selesai' 'Yellow'
Write-Log (' Log: ' + $LogFile) 'DarkGray'
exit 0
