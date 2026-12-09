@echo off
rem CurbCut - create or update the Marketplace copy of the app (same code, its own app ID).
rem The app in this folder keeps its installation link; the copy is the one listed on Marketplace.
setlocal
title CurbCut Marketplace copy
cd /d "%~dp0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\marketplace-copy.ps1" %*
set "EXITCODE=%ERRORLEVEL%"
echo.
pause
exit /b %EXITCODE%
