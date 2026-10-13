$ErrorActionPreference = 'Stop'
$projectPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$executablePath = Join-Path $projectPath 'Atelier Proxy.exe'
if (!(Test-Path -LiteralPath $executablePath)) { throw 'Compilez le lanceur avant de l’installer.' }
$programsPath = [Environment]::GetFolderPath('Programs')
$shortcutPath = Join-Path $programsPath 'Atelier Proxy.lnk'
$shellObject = New-Object -ComObject WScript.Shell
$shortcut = $shellObject.CreateShortcut($shortcutPath)
if ((Test-Path -LiteralPath $shortcutPath) -and $shortcut.TargetPath -ne $executablePath) { throw 'Un autre raccourci Atelier Proxy existe déjà. Il est conservé.' }
$shortcut.TargetPath = $executablePath
$shortcut.WorkingDirectory = $projectPath
$shortcut.Description = 'Atelier Proxy Yu-Gi-Oh! - decks et impression A4'
$shortcut.IconLocation = "$executablePath,0"
$shortcut.Save()
Write-Output "Raccourci installe : $shortcutPath"
