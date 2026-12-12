$ErrorActionPreference = 'Stop'
$projectPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$launcherPath = Join-Path $projectPath 'desktop\launcher.mjs'
$nodePath = (Get-Command node -ErrorAction Stop).Source
$testPort = 3013
foreach ($port in $testPort..($testPort + 2)) {
    if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
        throw "Le port de test $port est deja occupe. Aucun processus n'est arrete."
    }
}
function Launch([int]$timeout) {
    $run = Start-Process -FilePath $nodePath -ArgumentList "`"$launcherPath`"",'--diagnose',"--test-port=$testPort" -WindowStyle Hidden -PassThru
    if (!$run.WaitForExit($timeout)) { throw 'Le lanceur ne termine pas son diagnostic.' }
    if ($run.ExitCode -ne 0) { throw 'Echec du lanceur. Consultez .cache/launcher-diagnostic.log.' }
}
function Owner([int]$port) { (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue).OwningProcess }
$created = @()
$blocker = $null
try {
    Launch 45000
    $first = Owner $testPort
    $created += $first
    $status = Invoke-RestMethod "http://127.0.0.1:$testPort/api/health"
    if ($status.app -ne 'atelier-proxy' -or $status.version -ne 2 -or !$status.build) { throw 'Mauvais serveur.' }
    Write-Output "PASS: demarrage a froid par le lanceur, serveur PID=$first, HTTP OK."
    Launch 15000
    if ((Owner $testPort) -ne $first) { throw 'Le lanceur a remplace un serveur a jour.' }
    Write-Output 'PASS: second lancement, reutilisation du meme serveur sans doublon.'

    # An outdated server (simulated) is stopped and replaced on the same port.
    Stop-Process -Id $first -Confirm:$false; Start-Sleep -Milliseconds 500
    $env:PORT = "$testPort"; $env:ATELIER_TEST_STALE = '1'; $env:ATELIER_NO_BROWSER = '1'
    $stale = Start-Process -FilePath 'node' -ArgumentList "`"$projectPath\server\index.mjs`"",'--production' -WorkingDirectory $projectPath -WindowStyle Hidden -PassThru
    Remove-Item Env:ATELIER_TEST_STALE, Env:PORT, Env:ATELIER_NO_BROWSER
    $created += $stale.Id
    for ($i = 0; $i -lt 60 -and !(Owner $testPort); $i++) { Start-Sleep -Milliseconds 250 }
    Launch 45000
    $replacement = Owner $testPort
    $created += $replacement
    if ($replacement -eq $stale.Id -or !$stale.HasExited) { throw 'Le serveur obsolete n''a pas ete remplace.' }
    Write-Output 'PASS: serveur obsolete arrete puis remplace automatiquement.'

    # A server from before the update ignores the stop request: the launcher
    # stops this folder's node process itself, then starts the current code.
    Stop-Process -Id $replacement -Confirm:$false; Start-Sleep -Milliseconds 500
    $env:PORT = "$testPort"; $env:ATELIER_TEST_LEGACY = '1'; $env:ATELIER_NO_BROWSER = '1'
    $old = Start-Process -FilePath 'node' -ArgumentList "`"$projectPath\server\index.mjs`"",'--production' -WorkingDirectory $projectPath -WindowStyle Hidden -PassThru
    Remove-Item Env:ATELIER_TEST_LEGACY, Env:PORT, Env:ATELIER_NO_BROWSER
    $created += $old.Id
    for ($i = 0; $i -lt 60 -and !(Owner $testPort); $i++) { Start-Sleep -Milliseconds 250 }
    if ((Owner $testPort) -ne $old.Id) { throw 'Le serveur ancienne version simule n''a pas demarre.' }
    Launch 45000
    $replacement = Owner $testPort
    $created += $replacement
    if ($replacement -eq $old.Id -or !$old.HasExited) { throw 'L''ancienne version n''a pas ete remplacee.' }
    if (!(Invoke-RestMethod "http://127.0.0.1:$testPort/api/health").build) { throw 'Le serveur relance n''est pas a jour.' }
    Write-Output 'PASS: ancienne version sans arret a distance remplacee automatiquement.'

    # A port taken by another program is skipped.
    Stop-Process -Id $replacement -Confirm:$false; Start-Sleep -Milliseconds 500
    $blocker = New-Object System.Net.HttpListener
    $blocker.Prefixes.Add("http://127.0.0.1:$testPort/")
    $blocker.Start()
    $answer = [System.Threading.Tasks.Task]::Run([Action]{
        while ($blocker.IsListening) {
            try { $ctx = $blocker.GetContext(); $b = [Text.Encoding]::UTF8.GetBytes('autre programme'); $ctx.Response.OutputStream.Write($b, 0, $b.Length); $ctx.Response.Close() } catch { }
        }
    })
    Launch 45000
    $fallback = Owner ($testPort + 1)
    if (!$fallback) { throw 'Le port suivant n''a pas ete utilise.' }
    $created += $fallback
    Write-Output "PASS: port $testPort occupe par un autre programme, serveur demarre sur $($testPort + 1)."
} finally {
    if ($blocker) { $blocker.Stop() }
    foreach ($id in $created | Select-Object -Unique) {
        $p = Get-Process -Id $id -ErrorAction SilentlyContinue
        # Only children created by this test on the initially free test ports.
        if ($p) { $p.Kill(); $p.WaitForExit() }
    }
    Write-Output 'Serveurs de test arretes. Le serveur utilisateur sur 3000 est conserve.'
}
