param(
  [Parameter(Mandatory = $true)][string]$DatabaseUser,
  [Parameter(Mandatory = $true)][string]$OptionFile,
  [string]$BackupRoot = $env:AEROCIRCUIT_BACKUP_ROOT,
  [string]$DataRoot = $env:AEROCIRCUIT_DATA_ROOT,
  [string]$MariaDbBin = 'C:\wamp64\bin\mariadb\mariadb11.4.9\bin'
)
$ErrorActionPreference = 'Stop'
$database = 'aerocircuit_studio_test'
$port = 3307
$repository = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Assert-OutsideRepository([string]$Path, [string]$Label) {
  if (-not [IO.Path]::IsPathRooted($Path)) { throw "$Label debe ser una ruta absoluta." }
  $full = [IO.Path]::GetFullPath($Path).TrimEnd('\')
  if ($full.Equals($repository, [StringComparison]::OrdinalIgnoreCase) -or $full.StartsWith($repository + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw "$Label debe estar fuera del repositorio. No se inició ninguna copia."
  }
  return $full
}

if ($DatabaseUser -match '^(?i:root)$' -or $DatabaseUser -notmatch '^[A-Za-z][A-Za-z0-9_]{0,31}$') { throw 'Usa la cuenta técnica no-root de la base de ensayo.' }
if (-not (Test-Path -LiteralPath $OptionFile -PathType Leaf)) { throw 'El archivo de opciones MariaDB protegido no existe; no se expusieron credenciales.' }
$optionPath = Assert-OutsideRepository $OptionFile 'El archivo de opciones'
if (-not $BackupRoot) { throw 'AEROCIRCUIT_BACKUP_ROOT no está configurado; no se creó ningún destino externo.' }
$backupPath = Assert-OutsideRepository $BackupRoot 'El destino de respaldos'
if (-not (Test-Path -LiteralPath $backupPath -PathType Container)) { throw 'El destino externo debe aprovisionarse y autorizarse antes de ejecutar este procedimiento.' }
if ($DataRoot) {
  $dataPath = Assert-OutsideRepository $DataRoot 'La raíz privada de datos'
  if (-not (Test-Path -LiteralPath $dataPath -PathType Container)) { throw 'La raíz privada de datos configurada no existe.' }
  if ($dataPath.Equals($backupPath, [StringComparison]::OrdinalIgnoreCase) -or $dataPath.StartsWith($backupPath + '\', [StringComparison]::OrdinalIgnoreCase) -or $backupPath.StartsWith($dataPath + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Datos y respaldos deben estar en árboles separados.' }
}
$client = Join-Path $MariaDbBin 'mariadb.exe'
$dump = Join-Path $MariaDbBin 'mariadb-dump.exe'
if (-not (Test-Path -LiteralPath $client -PathType Leaf) -or -not (Test-Path -LiteralPath $dump -PathType Leaf)) { throw 'No se encontraron los ejecutables de MariaDB 11.4.9.' }

$identity = & $client "--defaults-extra-file=$optionPath" --protocol=tcp --host=127.0.0.1 "--port=$port" "--user=$DatabaseUser" "--database=$database" --batch --skip-column-names --execute='SELECT VERSION(),@@version_comment,@@port,DATABASE()'
if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación de identidad MariaDB; no se inició el respaldo.' }
$identityParts = ([string]$identity).Trim() -split "`t"
if ($identityParts.Count -lt 4 -or $identityParts[0] -notmatch '^11\.4\.' -or $identityParts[1] -notmatch 'MariaDB' -or $identityParts[2] -ne '3307' -or $identityParts[3] -ne $database) {
  throw 'La conexión no coincide exactamente con MariaDB 11.4 y aerocircuit_studio_test en 3307; no se inició el respaldo.'
}
$triggerNames = @(& $client "--defaults-extra-file=$optionPath" --protocol=tcp --host=127.0.0.1 "--port=$port" "--user=$DatabaseUser" "--database=$database" --batch --skip-column-names --execute='SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME')
if ($LASTEXITCODE -ne 0 -or $triggerNames.Count -ne 17) { throw 'La base sintética debe contener exactamente los 17 triggers esperados; no se inició el respaldo.' }
$tableNames = @(& $client "--defaults-extra-file=$optionPath" --protocol=tcp --host=127.0.0.1 "--port=$port" "--user=$DatabaseUser" "--database=$database" --batch --skip-column-names --execute='SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE=''BASE TABLE'' ORDER BY TABLE_NAME')
if ($LASTEXITCODE -ne 0 -or $tableNames.Count -eq 0) { throw 'No se pudieron verificar las tablas de origen; no se inició el respaldo.' }

$createdAt = [DateTime]::UtcNow
$stamp = $createdAt.ToString('yyyyMMddTHHmmssZ')
$runId = [guid]::NewGuid().ToString('N')
$runDirectory = Join-Path $backupPath "db03-test-$stamp-$runId"
New-Item -ItemType Directory -Path $runDirectory | Out-Null
$artifacts = [System.Collections.Generic.List[object]]::new()
$result = 'failed'
try {
  $dumpFile = Join-Path $runDirectory 'aerocircuit_studio_test.sql'
  # The client defaults --add-drop-table to on. Keep the dump portable into an
  # empty, separately provisioned restore schema and explicitly suppress DROP.
  # Pass the schema as a positional database (never --databases/-B), which
  # avoids CREATE DATABASE/USE directives in the output.
  $dumpArguments = @("--defaults-extra-file=`"$optionPath`"", '--protocol=tcp', '--host=127.0.0.1', "--port=$port", "--user=$DatabaseUser", '--single-transaction', '--routines', '--triggers', '--events', '--hex-blob', '--skip-add-drop-database', '--skip-add-drop-table', '--skip-add-drop-trigger', $database)
  $dumpProcess = Start-Process -FilePath $dump -ArgumentList $dumpArguments -RedirectStandardOutput $dumpFile -NoNewWindow -Wait -PassThru
  if ($dumpProcess.ExitCode -ne 0) { throw 'mariadb-dump terminó con error; el manifiesto registrará el resultado fallido.' }
  $sql = [IO.File]::ReadAllText($dumpFile)
  $dumpTriggerCount = [regex]::Matches($sql, '(?i)\bTRIGGER\s+[`"a-z0-9_]').Count
  if ($dumpTriggerCount -ne 17) { throw "El dump contiene $dumpTriggerCount definiciones de trigger; se esperaban 17." }
  foreach ($triggerName in $triggerNames) { if ($sql -notmatch ("(?i)\bTRIGGER\s+[`"]?" + [regex]::Escape(([string]$triggerName).Trim()) + "[`"]?\s")) { throw "El dump no contiene la definición del trigger $triggerName." } }
  foreach ($tableName in $tableNames) { if ($sql -notmatch ("(?im)^\s*CREATE\s+TABLE\s+[`"]?" + [regex]::Escape(([string]$tableName).Trim()) + "[`"]?\s")) { throw "El dump no contiene la tabla $tableName." } }
  $hash = Get-FileHash -LiteralPath $dumpFile -Algorithm SHA256
  $artifacts.Add([pscustomobject]@{ name = 'aerocircuit_studio_test.sql'; byteLength = (Get-Item -LiteralPath $dumpFile).Length; sha256 = $hash.Hash.ToLowerInvariant() })
  if ($DataRoot) {
    $filesArchive = Join-Path $runDirectory 'private-files.zip'
    $entries = Get-ChildItem -LiteralPath $dataPath -Force
    if ($entries.Count -gt 0) {
      Compress-Archive -LiteralPath $entries.FullName -DestinationPath $filesArchive -CompressionLevel Optimal
      $fileHash = Get-FileHash -LiteralPath $filesArchive -Algorithm SHA256
      $artifacts.Add([pscustomobject]@{ name = 'private-files.zip'; byteLength = (Get-Item -LiteralPath $filesArchive).Length; sha256 = $fileHash.Hash.ToLowerInvariant() })
    }
  }
  $result = 'success'
} finally {
  $manifest = [ordered]@{
    schemaVersion = 1
    backupId = $runId
    createdAtUtc = $createdAt.ToString('o')
    result = $result
    origin = [ordered]@{ application = 'AeroCircuit Studio'; database = $database; engine = $identityParts[0]; versionComment = $identityParts[1]; host = '127.0.0.1'; port = $port }
    dumpMode = 'single-database-positional-no-drop'
    triggerCount = 17
    triggerNames = @($triggerNames | ForEach-Object { ([string]$_).Trim() })
    tableNames = @($tableNames | ForEach-Object { ([string]$_).Trim() })
    artifacts = @($artifacts)
  }
  $manifest | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $runDirectory 'manifest.json') -Encoding utf8
}
if ($result -ne 'success') { throw 'Respaldo fallido. Conserva el directorio y manifiesto para diagnóstico; no se limpió nada.' }
Write-Output (Join-Path $runDirectory 'manifest.json')
