# EDMS Doc Downloader - Native Messaging Host Installer (HKCU, no admin required)

$ErrorActionPreference = 'Stop'
$hostName = 'com.edms.doc_downloader.host'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$hostBatPath = Join-Path -Path $scriptDir -ChildPath 'host.bat'
$manifestPath = Join-Path -Path $scriptDir -ChildPath "$hostName.json"

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  公文命名與批次下載助手 - 本機檔案總管整合安裝程式' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''
Write-Host '安裝完成後，使用「自選母資料夾」下載時：'
Write-Host '  1. 可直接開啟 Windows 檔案總管並反白定位至下載檔案（同「在資料夾中顯示」）'
Write-Host '  2. 選擇資料夾與存檔無需每次重新授權瀏覽器權限'
Write-Host ''
Write-Host '請先開啟 chrome://extensions/（或 edge://extensions/），'
Write-Host '複製「公文命名與批次下載助手」的 32 碼擴充功能 ID（或在擴充面板點「複製套件 ID」）。'
Write-Host ''

$extId = ''
while ($true) {
    $inputId = Read-Host '請貼上擴充功能 ID（32 碼英文字母 a-p）'
    $trimmed = ($inputId -replace '\s+', '').ToLowerInvariant()
    if ($trimmed -match '^[a-p]{32}$') {
        $extId = $trimmed
        break
    }
    Write-Host '格式不正確：擴充功能 ID 應為 32 碼小寫英文字母 (a-p)，請重新輸入。' -ForegroundColor Yellow
}

# Remove Zone.Identifier if extracted from a downloaded zip
Get-ChildItem -Path $scriptDir -File | ForEach-Object {
    Unblock-File -Path $_.FullName -ErrorAction SilentlyContinue
}

$manifestObj = [ordered]@{
    name            = $hostName
    description     = 'EDMS Doc Downloader Native File Explorer Host'
    path            = $hostBatPath
    type            = 'stdio'
    allowed_origins = @(
        "chrome-extension://$extId/"
    )
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$jsonText = ConvertTo-Json -InputObject $manifestObj -Depth 4
[System.IO.File]::WriteAllText($manifestPath, $jsonText, $utf8NoBom)

$regPaths = @(
    "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$hostName",
    "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$hostName"
)

foreach ($regPath in $regPaths) {
    if (-not (Test-Path -LiteralPath $regPath)) {
        New-Item -Path $regPath -Force | Out-Null
    }
    Set-ItemProperty -Path $regPath -Name '(Default)' -Value $manifestPath
}

Write-Host ''
Write-Host '安裝成功！' -ForegroundColor Green
Write-Host "  Host Manifest : $manifestPath"
Write-Host "  Host Script   : $hostBatPath"
Write-Host "  Extension ID  : $extId"
Write-Host ''
Write-Host '請回到公文系統頁面，重新開啟「公文命名與批次下載助手」面板即可使用。' -ForegroundColor Green
Write-Host ''
