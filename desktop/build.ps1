$ErrorActionPreference = 'Stop'
$projectPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$compilerPath = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compilerPath)) { throw 'Compilateur .NET Framework introuvable.' }
Add-Type -AssemblyName System.Drawing
$bitmap = New-Object Drawing.Bitmap 64,64
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = 'AntiAlias'
$graphics.Clear([Drawing.Color]::Transparent)
$blue = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(35,87,160))
$white = New-Object Drawing.SolidBrush ([Drawing.Color]::White)
$line = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(35,87,160)),2
$graphics.FillRectangle($white,10,9,34,46)
$graphics.DrawRectangle($line,10,9,34,46)
$graphics.FillRectangle($blue,20,5,34,49)
$graphics.DrawRectangle([Drawing.Pens]::White,24,9,26,41)
$icon = [Drawing.Icon]::FromHandle($bitmap.GetHicon())
$stream = [IO.File]::Create((Join-Path $PSScriptRoot 'atelier.ico'))
try { $icon.Save($stream) } finally { $stream.Dispose(); $graphics.Dispose(); $bitmap.Dispose(); $blue.Dispose(); $white.Dispose(); $line.Dispose() }
& $compilerPath /nologo /target:winexe /reference:System.Windows.Forms.dll /reference:System.Management.dll "/win32icon:$PSScriptRoot\atelier.ico" "/out:$projectPath\Atelier Proxy.exe" "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE -ne 0) { throw 'Compilation du lanceur impossible.' }
