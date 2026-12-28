# EDMS Doc Downloader - Chrome Web Store Clean ZIP Packager
# Packages ONLY runtime files required by Chrome (excludes docs, native-host scripts, git, etc.)

$ErrorActionPreference = 'Stop'
$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$manifestPath = Join-Path -Path $rootDir -ChildPath 'manifest.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$version = [string]$manifest.version

$distDir = Join-Path -Path $rootDir -ChildPath 'dist'
$stageDir = Join-Path -Path $distDir -ChildPath "stage-$version"
$zipPath = Join-Path -Path $distDir -ChildPath "edms-doc-downloader-v$version.zip"

if (Test-Path -LiteralPath $stageDir) { Remove-Item -LiteralPath $stageDir -Recurse -Force }
if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
New-Item -ItemType Directory -Path $stageDir -Force | Out-Null

# Whitelist only runtime files required by Chrome Web Store
$includeFiles = @(
    'manifest.json',
    'background.js',
    'content-panel.js'
)
foreach ($file in $includeFiles) {
    $src = Join-Path -Path $rootDir -ChildPath $file
    if (-not (Test-Path -LiteralPath $src -PathType Leaf)) {
        throw "Missing required runtime file: $file"
    }
    Copy-Item -LiteralPath $src -Destination (Join-Path -Path $stageDir -ChildPath $file)
}

$iconsSrc = Join-Path -Path $rootDir -ChildPath 'icons'
if (Test-Path -LiteralPath $iconsSrc -PathType Container) {
    Copy-Item -LiteralPath $iconsSrc -Destination (Join-Path -Path $stageDir -ChildPath 'icons') -Recurse
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stageDir, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)
Remove-Item -LiteralPath $stageDir -Recurse -Force

$zipInfo = Get-Item -LiteralPath $zipPath
Write-Host "Packaged successfully: $zipPath ($([Math]::Round($zipInfo.Length / 1KB, 2)) KB)" -ForegroundColor Green
