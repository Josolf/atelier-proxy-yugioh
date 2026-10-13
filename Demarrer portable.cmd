@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\node.exe" (
  echo Node portable introuvable dans le dossier runtime.
  pause
  exit /b 1
)
set "PATH=%~dp0runtime;%PATH%"
if not exist "node_modules\express\package.json" (
  echo Les dependances de l'application sont absentes.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo La version compilee de l'application est absente.
  pause
  exit /b 1
)
echo Atelier Proxy - http://localhost:3000
echo Gardez cette fenetre ouverte pendant l'utilisation.
node server/index.mjs --production
pause
