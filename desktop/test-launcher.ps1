$ErrorActionPreference = 'Stop'
$projectPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$launcherPath = Join-Path $projectPath 'Atelier Proxy.exe'
$testPort = 3013
if (Get-NetTCPConnection -State Listen -LocalPort $testPort -ErrorAction SilentlyContinue) {
    throw "Le port de test $testPort est deja occupe. Aucun processus n'est arrete."
}
$testServerProcess = $null
try {
    $firstLaunch = Start-Process -FilePath $launcherPath -ArgumentList '--diagnose',"--test-port=$testPort" -WindowStyle Hidden -PassThru
    if (!$firstLaunch.WaitForExit(45000)) { throw 'Le lanceur ne termine pas son diagnostic.' }
    if ($firstLaunch.ExitCode -ne 0) { throw 'Echec du demarrage a froid. Consultez .cache/launcher-diagnostic.log.' }
    $listener = Get-NetTCPConnection -State Listen -LocalPort $testPort
    $testServerProcess = Get-Process -Id $listener.OwningProcess
    $status = Invoke-RestMethod "http://127.0.0.1:$testPort/api/health"
    if ($status.app -ne 'atelier-proxy' -or $status.version -ne 2) { throw 'Mauvais serveur.' }
    Write-Output "PASS: demarrage a froid par EXE, serveur PID=$($testServerProcess.Id), HTTP OK."
    $secondLaunch = Start-Process -FilePath $launcherPath -ArgumentList '--diagnose',"--test-port=$testPort" -WindowStyle Hidden -PassThru
    if (!$secondLaunch.WaitForExit(15000)) { throw 'Le second lancement ne termine pas son diagnostic.' }
    if ($secondLaunch.ExitCode -ne 0) { throw 'Echec du second lancement.' }
    $secondListener = Get-NetTCPConnection -State Listen -LocalPort $testPort
    if ($secondListener.OwningProcess -ne $testServerProcess.Id) { throw 'Le lanceur a remplace le serveur existant.' }
    Write-Output 'PASS: second lancement, reutilisation du meme serveur sans doublon.'
} finally {
    if ($testServerProcess -and !$testServerProcess.HasExited) {
        # This is only the child we just created on the initially free test port.
        $testServerProcess.Kill()
        $testServerProcess.WaitForExit()
        Write-Output 'Serveur de test arrete. Le serveur utilisateur sur 3000 est conserve.'
    }
}
