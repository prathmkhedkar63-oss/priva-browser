@echo off
cd /d "%~dp0"
echo Building PRIVA Mobile UI + Electron Main...
call npm.cmd run build:main
if errorlevel 1 exit /b %errorlevel%
call npm.cmd run build:mobile
if errorlevel 1 exit /b %errorlevel%
echo Launching PRIVA Mobile Preview (Real Chromium WebContentsView)...
call npx.cmd electron . --mobile-preview
