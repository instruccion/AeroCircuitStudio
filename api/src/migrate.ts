import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import type { RowDataPacket } from 'mysql2/promise'
import { parseConfig } from './config/env.js'
import { createPool, assertMariaDb } from './db/pool.js'
import { assertMigrationMayStart, executeMigration, migrationChecksum, MigrationExecutionError, MigrationStateError } from './migrations/migrationRunner.js'
import { parseSqlStatements } from './migrations/sqlParser.js'

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'status'
  if (!['status', 'up'].includes(command)) throw new Error(`Comando desconocido: ${command}`)
  const config = parseConfig(process.env)
  const pool = createPool(config, 'migration')
  const migrationDirectory = fileURLToPath(new URL('../migrations/', import.meta.url))

  try {
    const server = await assertMariaDb(pool, config.requiredMariaDbMajorMinor, config.requiredMariaDbHostname, config.dbPort)
    const [modeRows] = await pool.query<RowDataPacket[]>('SELECT @@sql_mode AS sql_mode')
    const sqlMode = String(modeRows[0]?.sql_mode ?? '')
    const backslashEscapes = !sqlMode.split(',').includes('NO_BACKSLASH_ESCAPES')
    const files = (await readdir(migrationDirectory)).filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name)).sort()
    const [tableRows] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE()")
    const tableCount = Number(tableRows[0]?.count ?? 0)
    const [ledgerRows] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'schema_migrations'")
    const ledgerExists = Number(ledgerRows[0]?.count ?? 0) === 1
    const appliedRows = ledgerExists
      ? (await pool.query<RowDataPacket[]>('SELECT version, checksum_sha256 FROM schema_migrations ORDER BY version'))[0]
      : []
    const applied = new Map(appliedRows.map((row) => [String(row.version), String(row.checksum_sha256)]))
    const fileChecksums = new Map<string, string>()
    for (const file of files) fileChecksums.set(file, migrationChecksum(await readFile(join(migrationDirectory, file))))

    if (command === 'status') {
      const statuses = files.map((file) => {
        const expected = fileChecksums.get(file)!
        const recorded = applied.get(file)
        return {
          migration: file,
          checksum: expected,
          status: recorded === undefined
            ? (tableCount === 0 ? 'NOT_STARTED' : 'PARTIAL_OR_UNTRACKED')
            : (recorded === expected ? 'APPLIED' : 'CHECKSUM_MISMATCH'),
        }
      })
      console.log(JSON.stringify({ database: config.dbName, engine: 'MariaDB', version: server.version, hostname: server.hostname, port: server.port, tables: tableCount, ledgerExists, migrations: statuses }, null, 2))
      return
    }

    for (const file of files) {
      const checksum = fileChecksums.get(file)!
      const recorded = applied.get(file)
      const state = assertMigrationMayStart(tableCount, recorded, checksum, file)
      if (state === 'APPLIED') {
        console.log(`APPLIED ${file} SHA256=${checksum}`)
        continue
      }

      const source = await readFile(join(migrationDirectory, file), 'utf8')
      const statements = parseSqlStatements(source, { backslashEscapes })
      const allowed = statements.every(({ sql }) => /^\s*(?:CREATE\s+TABLE|CREATE\s+TRIGGER|ALTER\s+TABLE\s+[^;]+?\s+ADD\b)/i.test(sql))
      if (!allowed) throw new Error(`${file}: contiene una operación que no está permitida para la migración inicial aditiva.`)
      console.log(`APPLY ${file} SHA256=${checksum} DB=${config.dbName} ENGINE=MariaDB:${server.version} HOST=${server.hostname}:${server.port}`)
      try {
        const count = await executeMigration(pool, file, checksum, source, { backslashEscapes })
        applied.set(file, checksum)
        console.log(`APPLIED ${file} SENTENCES=${count} SHA256=${checksum}`)
      } catch (error) {
        if (error instanceof MigrationExecutionError) {
          console.error(JSON.stringify({ event: 'migration_failed', migration: error.migration, statement: error.statement, checksum: error.checksum, state: error.state, errorCode: error.databaseErrorCode }))
          process.exitCode = 1
          return
        }
        if (error instanceof MigrationStateError) throw error
        throw error
      }
    }
  } finally {
    await pool.end()
  }
}

main().catch((error: unknown) => {
  if (error instanceof MigrationStateError) {
    console.error(JSON.stringify({ event: 'migration_blocked', migration: error.migration, state: error.state }))
    process.exitCode = 1
    return
  }
  console.error(JSON.stringify({ event: 'migration_command_failed', error: error instanceof Error ? error.message : 'UNKNOWN_ERROR' }))
  process.exitCode = 1
})
