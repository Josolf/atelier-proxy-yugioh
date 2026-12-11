$ErrorActionPreference = 'Stop'
$projectPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$launcherPath = Join-Path $projectPath 'Atelier Proxy.cmd'
$iconPath = Join-Path $PSScriptRoot 'atelier.ico'
if (!(Test-Path -LiteralPath $launcherPath)) { throw 'Atelier Proxy.cmd est introuvable dans le dossier de l''application.' }
$programsPath = [Environment]::GetFolderPath('Programs')
$shortcutPath = Join-Path $programsPath 'Atelier Proxy.lnk'
$shellObject = New-Object -ComObject WScript.Shell
$shortcut = $shellObject.CreateShortcut($shortcutPath)
# Remplace aussi l'ancien raccourci vers « Atelier Proxy.exe » de ce dossier.
$ours = @($launcherPath, (Join-Path $projectPath 'Atelier Proxy.exe'))
if ((Test-Path -LiteralPath $shortcutPath) -and ($ours -notcontains $shortcut.TargetPath)) { throw 'Un autre raccourci Atelier Proxy existe déjà. Il est conservé.' }
$shortcut.TargetPath = $launcherPath
$shortcut.WorkingDirectory = $projectPath
$shortcut.Description = 'Atelier Proxy Yu-Gi-Oh! - decks et impression A4'
$shortcut.IconLocation = "$iconPath,0"
$shortcut.Save()
Write-Output "Raccourci installe : $shortcutPath"
