# EDMS Doc Downloader - Chrome Native Messaging Host (Windows PowerShell)
# Handles: ping, pick_folder, open_folder, save_file (single or chunked)

$ErrorActionPreference = 'Stop'

$stdin = [System.Console]::OpenStandardInput()
$stdout = [System.Console]::OpenStandardOutput()
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-ExactBytes {
    param(
        [System.IO.Stream]$Stream,
        [int]$Count
    )
    $buffer = New-Object byte[] $Count
    $offset = 0
    while ($offset -lt $Count) {
        $read = $Stream.Read($buffer, $offset, $Count - $offset)
        if ($read -le 0) {
            return $null
        }
        $offset += $read
    }
    return $buffer
}

function Read-NativeMessage {
    $lenBytes = Read-ExactBytes -Stream $stdin -Count 4
    if ($null -eq $lenBytes) {
        return $null
    }
    $length = [System.BitConverter]::ToInt32($lenBytes, 0)
    if ($length -le 0 -or $length -gt 268435456) {
        return $null
    }
    $msgBytes = Read-ExactBytes -Stream $stdin -Count $length
    if ($null -eq $msgBytes) {
        return $null
    }
    $json = $utf8.GetString($msgBytes)
    return ConvertFrom-Json -InputObject $json
}

function Write-NativeMessage {
    param([hashtable]$Payload)
    $json = ConvertTo-Json -InputObject $Payload -Depth 6 -Compress
    $bytes = $utf8.GetBytes($json)
    $lenBytes = [System.BitConverter]::GetBytes([int]$bytes.Length)
    $stdout.Write($lenBytes, 0, 4)
    $stdout.Write($bytes, 0, $bytes.Length)
    $stdout.Flush()
}

function Sanitize-Segment {
    param(
        [string]$Raw,
        [int]$MaxLength = 110
    )
    if ([string]::IsNullOrWhiteSpace($Raw)) {
        return ''
    }
    $text = [System.Text.RegularExpressions.Regex]::Replace($Raw, '[\\/:*?"<>|\r\n\t\x00-\x1f]', '')
    $text = [System.Text.RegularExpressions.Regex]::Replace($text, '\s+', ' ').Trim()
    $text = $text.TrimEnd('.', ' ')
    if ($MaxLength -gt 0 -and $text.Length -gt $MaxLength) {
        $text = $text.Substring(0, $MaxLength).TrimEnd('.', ' ')
    }
    if ($text -match '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$') {
        $text = "${text}_doc"
    }
    return $text
}

function Get-UniqueFilePath {
    param(
        [string]$Directory,
        [string]$BaseName,
        [string]$Extension
    )
    $safeExt = if ($Extension -and $Extension -match '^\.[a-zA-Z0-9]{1,8}$') { $Extension.ToLowerInvariant() } else { '.pdf' }
    # Reserve space for '\', ' (999)', extension, and '.part' under Windows 260-char MAX_PATH
    $availableForBase = 245 - $Directory.Length - 1 - 6 - $safeExt.Length - 5
    if ($availableForBase -lt 8) {
        throw '目標資料夾路徑過長（接近 Windows 260 字元上限），請改選較淺層的母資料夾或縮短摘要'
    }
    $maxBaseLen = [Math]::Min(110, $availableForBase)
    $safeBase = Sanitize-Segment -Raw $BaseName -MaxLength $maxBaseLen
    if (-not $safeBase) {
        $safeBase = 'document'
    }

    $candidate = Join-Path -Path $Directory -ChildPath ($safeBase + $safeExt)
    $counter = 1
    while ((Test-Path -LiteralPath $candidate) -and $counter -le 999) {
        $candidate = Join-Path -Path $Directory -ChildPath ("{0} ({1}){2}" -f $safeBase, $counter, $safeExt)
        $counter += 1
    }
    return $candidate
}

function Resolve-TargetDirectory {
    param(
        [string]$ParentDir,
        [bool]$UseSubfolder,
        [string]$SubfolderName
    )
    if ([string]::IsNullOrWhiteSpace($ParentDir) -or -not (Test-Path -LiteralPath $ParentDir -PathType Container)) {
        throw '找不到目標母資料夾，請確認資料夾是否存在'
    }

    $targetDir = $ParentDir
    if ($UseSubfolder) {
        $maxSubLen = [Math]::Min(80, [Math]::Max(12, 200 - $ParentDir.Length))
        $safeSub = Sanitize-Segment -Raw $SubfolderName -MaxLength $maxSubLen
        if (-not [string]::IsNullOrWhiteSpace($safeSub)) {
            $targetDir = Join-Path -Path $ParentDir -ChildPath $safeSub
            if (-not (Test-Path -LiteralPath $targetDir -PathType Container)) {
                New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
            }
        }
    }
    return $targetDir
}

function Show-FolderPickerDialog {
    param([string]$InitialPath)

    Add-Type -AssemblyName System.Windows.Forms | Out-Null
    [System.Windows.Forms.Application]::EnableVisualStyles()

    $owner = New-Object System.Windows.Forms.Form
    $owner.TopMost = $true
    $owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
    $owner.ShowInTaskbar = $false
    $owner.Opacity = 0
    $owner.Size = New-Object System.Drawing.Size(1, 1)

    $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
    $dialog.Description = '請選擇公文下載儲存母資料夾'
    $dialog.ShowNewFolderButton = $true
    if ($InitialPath -and (Test-Path -LiteralPath $InitialPath -PathType Container)) {
        $dialog.SelectedPath = $InitialPath
    }

    $owner.Show()
    $owner.Activate()
    $result = $dialog.ShowDialog($owner)
    $selected = $dialog.SelectedPath
    $dialog.Dispose()
    $owner.Close()
    $owner.Dispose()

    if ($result -eq [System.Windows.Forms.DialogResult]::OK -and -not [string]::IsNullOrWhiteSpace($selected)) {
        return $selected
    }
    return $null
}

function Handle-OpenFolder {
    param($Message)

    $filePath = [string]$Message.filePath
    $dirPath = [string]$Message.path

    if (-not [string]::IsNullOrWhiteSpace($filePath) -and (Test-Path -LiteralPath $filePath -PathType Leaf)) {
        Start-Process -FilePath 'explorer.exe' -ArgumentList ("/select,`"$filePath`"")
        return @{
            ok = $true
            mode = 'file'
            target = $filePath
        }
    }

    if (-not [string]::IsNullOrWhiteSpace($dirPath) -and (Test-Path -LiteralPath $dirPath -PathType Container)) {
        Start-Process -FilePath 'explorer.exe' -ArgumentList ("`"$dirPath`"")
        return @{
            ok = $true
            mode = 'folder'
            target = $dirPath
        }
    }

    return @{
        ok = $false
        error = '找不到指定的資料夾或檔案，可能已被移動或刪除'
    }
}

$activeUploads = @{}

function Close-UploadSession {
    param(
        [string]$UploadId,
        [bool]$DeleteTemp = $false
    )
    if ([string]::IsNullOrWhiteSpace($UploadId) -or -not $activeUploads.ContainsKey($UploadId)) {
        return
    }
    $session = $activeUploads[$UploadId]
    $activeUploads.Remove($UploadId)
    if ($null -ne $session.stream) {
        try {
            $session.stream.Dispose()
        } catch {
            # ignore
        }
    }
    if ($DeleteTemp -and $session.tempPath -and (Test-Path -LiteralPath $session.tempPath -PathType Leaf)) {
        try {
            Remove-Item -LiteralPath $session.tempPath -Force -ErrorAction SilentlyContinue
        } catch {
            # ignore
        }
    }
}

function Handle-SaveFile {
    param($Message)

    $targetDir = Resolve-TargetDirectory -ParentDir ([string]$Message.parentDir) -UseSubfolder ([bool]$Message.useSubfolder) -SubfolderName ([string]$Message.subfolderName)
    $targetFile = Get-UniqueFilePath -Directory $targetDir -BaseName ([string]$Message.baseName) -Extension ([string]$Message.ext)
    $bytes = [System.Convert]::FromBase64String([string]$Message.base64)
    [System.IO.File]::WriteAllBytes($targetFile, $bytes)

    return @{
        ok = $true
        savedFilePath = $targetFile
        savedDirPath = $targetDir
        fileName = [System.IO.Path]::GetFileName($targetFile)
    }
}

function Handle-SaveFileStart {
    param($Message)

    $targetDir = Resolve-TargetDirectory -ParentDir ([string]$Message.parentDir) -UseSubfolder ([bool]$Message.useSubfolder) -SubfolderName ([string]$Message.subfolderName)
    $baseName = [string]$Message.baseName
    $ext = [string]$Message.ext
    $targetFile = Get-UniqueFilePath -Directory $targetDir -BaseName $baseName -Extension $ext
    $tempPath = "$targetFile.part"
    $stream = [System.IO.File]::Open($tempPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
    $uploadId = [System.Guid]::NewGuid().ToString('N')

    $activeUploads[$uploadId] = @{
        stream = $stream
        tempPath = $tempPath
        targetPath = $targetFile
        targetDir = $targetDir
        baseName = $baseName
        ext = $ext
    }

    return @{
        ok = $true
        uploadId = $uploadId
    }
}

function Handle-SaveFileChunk {
    param($Message)

    $uploadId = [string]$Message.uploadId
    if ([string]::IsNullOrWhiteSpace($uploadId) -or -not $activeUploads.ContainsKey($uploadId)) {
        return @{
            ok = $false
            error = '找不到進行中的分塊寫檔工作階段'
        }
    }

    $session = $activeUploads[$uploadId]
    $chunkBase64 = [string]$Message.base64
    if (-not [string]::IsNullOrEmpty($chunkBase64)) {
        $bytes = [System.Convert]::FromBase64String($chunkBase64)
        if ($bytes.Length -gt 0) {
            $session.stream.Write($bytes, 0, $bytes.Length)
        }
    }

    return @{ ok = $true }
}

function Handle-SaveFileFinish {
    param($Message)

    $uploadId = [string]$Message.uploadId
    if ([string]::IsNullOrWhiteSpace($uploadId) -or -not $activeUploads.ContainsKey($uploadId)) {
        return @{
            ok = $false
            error = '找不到進行中的分塊寫檔工作階段'
        }
    }

    $session = $activeUploads[$uploadId]
    $activeUploads.Remove($uploadId)
    try {
        $session.stream.Flush()
        $session.stream.Dispose()
    } catch {
        if ($session.tempPath -and (Test-Path -LiteralPath $session.tempPath -PathType Leaf)) {
            Remove-Item -LiteralPath $session.tempPath -Force -ErrorAction SilentlyContinue
        }
        throw
    }

    $finalPath = $session.targetPath
    if (Test-Path -LiteralPath $finalPath) {
        $finalPath = Get-UniqueFilePath -Directory $session.targetDir -BaseName $session.baseName -Extension $session.ext
    }
    [System.IO.File]::Move($session.tempPath, $finalPath)

    return @{
        ok = $true
        savedFilePath = $finalPath
        savedDirPath = $session.targetDir
        fileName = [System.IO.Path]::GetFileName($finalPath)
    }
}

# Main message loop
try {
    while ($true) {
        $msg = Read-NativeMessage
        if ($null -eq $msg) {
            break
        }

        $response = @{ ok = $false; error = '未知的操作類型' }
        try {
            switch ([string]$msg.action) {
                'ping' {
                    $response = @{
                        ok = $true
                        version = '1.1.0'
                        chunked = $true
                    }
                }
                'pick_folder' {
                    $picked = Show-FolderPickerDialog -InitialPath ([string]$msg.initialPath)
                    if ($picked) {
                        $response = @{
                            ok = $true
                            path = $picked
                            name = [System.IO.Path]::GetFileName($picked.TrimEnd('\', '/'))
                        }
                        if ([string]::IsNullOrWhiteSpace($response.name)) {
                            $response.name = $picked
                        }
                    } else {
                        $response = @{
                            ok = $false
                            cancelled = $true
                        }
                    }
                }
                'open_folder' {
                    $response = Handle-OpenFolder -Message $msg
                }
                'save_file' {
                    $response = Handle-SaveFile -Message $msg
                }
                'save_file_start' {
                    $response = Handle-SaveFileStart -Message $msg
                }
                'save_file_chunk' {
                    $response = Handle-SaveFileChunk -Message $msg
                }
                'save_file_finish' {
                    $response = Handle-SaveFileFinish -Message $msg
                }
                'save_file_abort' {
                    Close-UploadSession -UploadId ([string]$msg.uploadId) -DeleteTemp $true
                    $response = @{ ok = $true }
                }
                default {
                    $response = @{
                        ok = $false
                        error = "不支援的 action: $($msg.action)"
                    }
                }
            }
        } catch {
            $response = @{
                ok = $false
                error = $_.Exception.Message
            }
        }

        Write-NativeMessage -Payload $response
    }
} finally {
    foreach ($remainingId in @($activeUploads.Keys)) {
        Close-UploadSession -UploadId $remainingId -DeleteTemp $true
    }
}
