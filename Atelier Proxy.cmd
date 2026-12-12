@echo off
setlocal
cd /d "%~dp0"
title Atelier Proxy
rem Lanceur sans EXE : node.exe est signe, Windows Smart App Control ne le bloque pas.
set "NODE="
if exist "%~dp0runtime\node.exe" set "NODE=%~dp0runtime\node.exe"
if not defined NODE for %%N in (node.exe) do set "NODE=%%~$PATH:N"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE (
  echo Node.js est introuvable.
  echo Telechargez la version portable d'Atelier Proxy, qui l'inclut, ou installez Node.js LTS depuis https://nodejs.org
  pause
  exit /b 1
)
echo Demarrage d'Atelier Proxy...
"%NODE%" "%~dp0desktop\launcher.mjs" %*
if errorlevel 1 (
  pause
  exit /b 1
)
exit /b 0
