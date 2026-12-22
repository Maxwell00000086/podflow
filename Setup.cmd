@echo off
rem Maxwell POD Studio - per-machine check and interactive build
setlocal
cd /d "%~dp0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0tools\setup.ps1" -Interactive
set "rc=%errorlevel%"
pause
exit /b %rc%
