@echo off
chcp 65001 >nul
set HOST_NAME=com.edms.doc_downloader.host
reg delete "HKCU\Software\Google\Chrome\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
reg delete "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
if exist "%~dp0%HOST_NAME%.json" del /f /q "%~dp0%HOST_NAME%.json"
echo 已移除「公文命名與批次下載助手」本機檔案總管整合設定。
pause
