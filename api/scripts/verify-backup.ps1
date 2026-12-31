param([Parameter(Mandatory = $true)][string]$ManifestPath)
$ErrorActionPreference = 'Stop'
$manifestItem = Get-Item -LiteralPath $ManifestPath -ErrorAction Stop
$manifest = Get-Content -LiteralPath $manifestItem.FullName -Raw | ConvertFrom-Json
if ($manifest.schemaVersion -ne 1 -or $manifest.origin.database -ne 'aerocircuit_studio_test' -or [int]$manifest.origin.port -ne 3307 -or $manifest.dumpMode -ne 'single-database-positional-no-drop' -or [int]$manifest.triggerCount -ne 17 -or @($manifest.triggerNames).Count -ne 17 -or @($manifest.tableNames).Count -eq 0) { throw 'Manifiesto incompatible con DB-03 de ensayo o inventario estructural incompleto.' }
if ($manifest.result -ne 'success') { throw 'El manifiesto no registra un respaldo exitoso.' }
foreach ($artifact in $manifest.artifacts) {
  if ([IO.Path]::IsPathRooted([string]$artifact.name) -or ([string]$artifact.name).Contains('..') -or ([string]$artifact.name) -match '[\\/]') { throw 'Nombre de artefacto no válido en el manifiesto.' }
  $path = Join-Path $manifestItem.DirectoryName ([string]$artifact.name)
  $item = Get-Item -LiteralPath $path -ErrorAction Stop
  $hash = Get-FileHash -LiteralPath $path -Algorithm SHA256
  if ($item.Length -ne [long]$artifact.byteLength -or $hash.Hash.ToLowerInvariant() -ne [string]$artifact.sha256) { throw "Integridad fallida para $($artifact.name)." }
  if ([string]$artifact.name -eq 'aerocircuit_studio_test.sql') {
    $sql = [IO.File]::ReadAllText($path)
    if ($sql -match '(?im)^\s*(?:/\*![0-9]*\s*)?(?:CREATE\s+(?:DATABASE|SCHEMA)|DROP\s+\w+|TRUNCATE\b|USE\s+[`"\w])') { throw 'El dump contiene instrucciones CREATE DATABASE/SCHEMA, DROP, USE o TRUNCATE prohibidas para restauración aislada.' }
    if ($sql -notmatch '(?im)^\s*CREATE\s+TABLE\b') { throw 'El dump no contiene estructura CREATE TABLE esperada.' }
    $triggerCount = [regex]::Matches($sql, '(?i)\bTRIGGER\s+[`"a-z0-9_]').Count
    if ($triggerCount -ne 17) { throw "El dump contiene $triggerCount definiciones de trigger; se esperaban 17." }
    foreach ($triggerName in $manifest.triggerNames) { if ($sql -notmatch ("(?i)\bTRIGGER\s+[`"]?" + [regex]::Escape([string]$triggerName) + "[`"]?\s")) { throw "El dump no contiene la definición del trigger $triggerName." } }
    foreach ($tableName in $manifest.tableNames) { if ($sql -notmatch ("(?im)^\s*CREATE\s+TABLE\s+[`"]?" + [regex]::Escape([string]$tableName) + "[`"]?\s")) { throw "El dump no contiene la tabla $tableName." } }
    Write-Output ("SQL safety OK: sin CREATE DATABASE, DROP, TRUNCATE ni USE; tablas={0}, triggers=17." -f @($manifest.tableNames).Count)
  }
  Write-Output ("OK {0} bytes={1} sha256={2}" -f $artifact.name, $item.Length, $hash.Hash.ToLowerInvariant())
}
