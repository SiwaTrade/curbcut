@echo off
rem CurbCut - deploy code updates. Double-click this file after Claude sends new code.
rem Runs npm install, forge deploy and, if the app's permissions changed, forge install --upgrade.
setlocal
title CurbCut deploy
cd /d "%~dp0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-windows.ps1" -DeployOnly %*
set "EXITCODE=%ERRORLEVEL%"
echo.
pause
exit /b %EXITCODE%
