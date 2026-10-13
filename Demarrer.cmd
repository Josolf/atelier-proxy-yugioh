@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  if exist "%~dp0runtime\node.exe" (
    set "PATH=%~dp0runtime;%PATH%"
  ) else if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" (
    set "PATH=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin;%PATH%"
  ) else (
    echo Installez Node.js 24 puis relancez ce fichier.
    pause
    exit /b 1
  )
)
if not exist "node_modules\express\package.json" (
  echo Installez les dependances avec npm ci puis executez npm run build.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Compilez l'application avec npm run build avant de la lancer.
  pause
  exit /b 1
)
echo Atelier Proxy - http://localhost:3000
echo Gardez cette fenetre ouverte pendant l'utilisation.
node server/index.mjs --production
pause
