@echo off
rem CurbCut - one-click setup. Double-click this file.
rem It runs scripts\setup-windows.ps1 with PowerShell for this window only
rem (no system-wide policy is changed). Safe to run again.
setlocal
title CurbCut setup
cd /d "%~dp0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-windows.ps1" %*
set "EXITCODE=%ERRORLEVEL%"
echo.
pause
exit /b %EXITCODE%
