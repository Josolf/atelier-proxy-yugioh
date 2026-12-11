@echo off
setlocal
cd /d "%~dp0"
echo === Atelier Proxy - installation ===
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Installez la version LTS depuis https://nodejs.org puis relancez Installer.cmd.
  start "" https://nodejs.org
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)"
if errorlevel 1 (
  echo Node.js 22 ou plus recent est necessaire. Mettez-le a jour depuis https://nodejs.org puis relancez.
  pause
  exit /b 1
)
echo 1/3 Installation des dependances...
call npm ci
if errorlevel 1 goto fail
echo.
echo 2/3 Ressources de rendu et compilation (premiere fois : environ 100 Mo a telecharger)...
call npm run build
if errorlevel 1 goto fail
echo.
echo 3/3 Raccourci du menu Demarrer...
powershell -NoProfile -ExecutionPolicy Bypass -File "desktop\install-shortcut.ps1"
echo.
echo Installation terminee. Lancez "Atelier Proxy" depuis le menu Demarrer.
start "" "%~dp0Atelier Proxy.cmd"
pause
exit /b 0
:fail
echo.
echo L'installation a echoue. Verifiez la connexion internet puis relancez Installer.cmd.
pause
exit /b 1
