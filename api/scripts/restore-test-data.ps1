#Requires -Version 7.0
param(
  [Parameter(Mandatory = $true)][string]$ManifestPath,
  [Parameter(Mandatory = $true)][string]$DatabaseUser,
  [Parameter(Mandatory = $true)][string]$OptionFile,
  [Parameter(Mandatory = $true)][string]$TargetDatabase,
  [Parameter(Mandatory = $true)][switch]$ConfirmIsolatedRestore,
  [string]$MariaDbBin = 'C:\wamp64\bin\mariadb\mariadb11.4.9\bin'
)
$ErrorActionPreference = 'Stop'
if (-not $ConfirmIsolatedRestore) { throw 'La restauración requiere aprobación explícita con -ConfirmIsolatedRestore.' }
if ($TargetDatabase -notmatch '^aerocircuit_studio_restore_[a-z0-9_]{1,40}$' -or $TargetDatabase -eq 'aerocircuit_studio_test') { throw 'TargetDatabase debe ser un esquema aislado aerocircuit_studio_restore_*; no se admite el origen.' }
if ($DatabaseUser -match '^(?i:root)$' -or $DatabaseUser -notmatch '^[A-Za-z][A-Za-z0-9_]{0,31}$') { throw 'Usa una cuenta técnica no-root limitada al esquema aislado.' }
if (-not (Test-Path -LiteralPath $OptionFile -PathType Leaf)) { throw 'El archivo de opciones MariaDB protegido no existe.' }
$manifestItem = Get-Item -LiteralPath $ManifestPath -ErrorAction Stop
$manifest = Get-Content -LiteralPath $manifestItem.FullName -Raw | ConvertFrom-Json
if ($manifest.result -ne 'success' -or $manifest.origin.database -ne 'aerocircuit_studio_test' -or [int]$manifest.origin.port -ne 3307 -or $manifest.dumpMode -ne 'single-database-positional-no-drop' -or [int]$manifest.triggerCount -ne 17 -or @($manifest.triggerNames).Count -ne 17 -or @($manifest.tableNames).Count -eq 0) { throw 'El manifiesto no identifica un backup DB-03 verificable.' }
$verifyScript = Join-Path $PSScriptRoot 'verify-backup.ps1'
& $verifyScript -ManifestPath $manifestItem.FullName
$dumpPath = Join-Path $manifestItem.DirectoryName 'aerocircuit_studio_test.sql'
$sql = [IO.File]::ReadAllText($dumpPath)
if ($sql -match '(?im)^\s*(?:/\*![0-9]*\s*)?(?:CREATE\s+(?:DATABASE|SCHEMA)|DROP\s+\w+|TRUNCATE\b|USE\s+[`"\w])') { throw 'El dump tiene instrucciones incompatibles con una restauración aislada.' }
$client = Join-Path $MariaDbBin 'mariadb.exe'
if (-not (Test-Path -LiteralPath $client -PathType Leaf)) { throw 'No se encontró mariadb.exe 11.4.' }

function Invoke-MariaDbRead([string[]]$Arguments) {
  $output = & $client "--defaults-extra-file=$OptionFile" --protocol=tcp --host=127.0.0.1 --port=3307 "--user=$DatabaseUser" @Arguments --batch --skip-column-names
  if ($LASTEXITCODE -ne 0) { throw 'Falló la prevalidación del destino MariaDB; no se importó el dump.' }
  return ([string]$output).Trim()
}
$identity = Invoke-MariaDbRead @("--database=$TargetDatabase", '--execute=SELECT VERSION(),@@version_comment,@@port,DATABASE()')
$parts = $identity -split "`t"
if ($parts.Count -lt 4 -or $parts[0] -notmatch '^11\.4\.' -or $parts[1] -notmatch 'MariaDB' -or $parts[2] -ne '3307' -or $parts[3] -ne $TargetDatabase) { throw 'La conexión no es MariaDB 11.4/3307 en el esquema aislado indicado.' }
$objectCountSql = 'SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()) + (SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema=DATABASE()) + (SELECT COUNT(*) FROM information_schema.events WHERE event_schema=DATABASE()) + (SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema=DATABASE())'
$objectCount = [int](Invoke-MariaDbRead @("--database=$TargetDatabase", "--execute=$objectCountSql"))
if ($objectCount -ne 0) { throw 'El esquema destino tiene tablas, vistas, rutinas o eventos; se rechazó la restauración para conservar sus datos.' }

$processInfo = [Diagnostics.ProcessStartInfo]::new()
$processInfo.FileName = $client
$processInfo.UseShellExecute = $false
$processInfo.RedirectStandardInput = $true
$processInfo.RedirectStandardOutput = $true
$processInfo.RedirectStandardError = $true
foreach ($argument in @("--defaults-extra-file=$OptionFile", '--protocol=tcp', '--host=127.0.0.1', '--port=3307', "--user=$DatabaseUser", "--database=$TargetDatabase", '--binary-mode')) { $processInfo.ArgumentList.Add($argument) }
$process = [Diagnostics.Process]::new()
$process.StartInfo = $processInfo
if (-not $process.Start()) { throw 'No se pudo iniciar el cliente de restauración.' }
$stdout = $process.StandardOutput.ReadToEndAsync()
$stderr = $process.StandardError.ReadToEndAsync()
$dumpStream = [IO.File]::OpenRead($dumpPath)
try { $dumpStream.CopyTo($process.StandardInput.BaseStream) }
finally { $dumpStream.Dispose(); $process.StandardInput.Close() }
$process.WaitForExit()
if ($process.ExitCode -ne 0) { throw ("La importación falló; no se declara restauración funcional. Error: " + $stderr.GetAwaiter().GetResult()) }
$tableNames = @((Invoke-MariaDbRead @("--database=$TargetDatabase", '--execute=SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type=''BASE TABLE'' ORDER BY TABLE_NAME')) -split "`n" | Where-Object { $_ })
$expectedTableNames = @($manifest.tableNames | ForEach-Object { ([string]$_).Trim() } | Sort-Object)
$tableNames = @($tableNames | ForEach-Object { ([string]$_).Trim() } | Sort-Object)
$triggerNames = @((Invoke-MariaDbRead @("--database=$TargetDatabase", '--execute=SELECT TRIGGER_NAME FROM information_schema.triggers WHERE trigger_schema=DATABASE() ORDER BY TRIGGER_NAME')) -split "`n" | Where-Object { $_ })
$expectedTriggerNames = @($manifest.triggerNames | ForEach-Object { ([string]$_).Trim() } | Sort-Object)
$triggerNames = @($triggerNames | ForEach-Object { ([string]$_).Trim() } | Sort-Object)
if ($tableNames.Count -eq 0 -or (Compare-Object $expectedTableNames $tableNames) -or $triggerNames.Count -ne 17 -or (Compare-Object $expectedTriggerNames $triggerNames)) { throw "RESTORE_STRUCTURE_FAILED target=$TargetDatabase tables=$($tableNames.Count) triggers=$($triggerNames.Count); no se declara restauración válida." }
Write-Output ("RESTORE_STRUCTURE_OK target={0} engine={1} port=3307 tables={2} tableNames=matched triggers={3} triggerNames=matched; la comprobación funcional de componentes sintéticos aún es obligatoria." -f $TargetDatabase, $parts[0], $tableNames.Count, $triggerNames.Count)
