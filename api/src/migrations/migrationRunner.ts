import type { Pool } from 'mysql2/promise'
import { createHash } from 'node:crypto'
import { parseSqlStatements } from './sqlParser.js'

export function migrationChecksum(source: string | Buffer): string {
  return createHash('sha256').update(source).digest('hex')
}

export class MigrationExecutionError extends Error {
  constructor(
    readonly migration: string,
    readonly statement: number,
    readonly checksum: string,
    readonly databaseErrorCode: string,
    readonly state: 'NOT_EXECUTED' | 'PARTIAL_OR_UNTRACKED' | 'SCHEMA_COMPLETE_UNTRACKED',
  ) {
    super(`Falló ${migration} en sentencia ${statement}; estado ${state}. No se reintentará automáticamente.`)
    this.name = 'MigrationExecutionError'
  }
}

export class MigrationStateError extends Error {
  constructor(readonly migration: string, readonly state: 'PARTIAL_OR_UNTRACKED' | 'CHECKSUM_MISMATCH') {
    super(`${migration}: estado ${state}; se requiere revisión manual y no se ejecutará.`)
    this.name = 'MigrationStateError'
  }
}

export function assertMigrationMayStart(tableCount: number, appliedChecksum: string | undefined, expectedChecksum: string, migration: string): 'NOT_STARTED' | 'APPLIED' {
  if (appliedChecksum !== undefined) {
    if (appliedChecksum !== expectedChecksum) throw new MigrationStateError(migration, 'CHECKSUM_MISMATCH')
    return 'APPLIED'
  }
  if (tableCount > 0) throw new MigrationStateError(migration, 'PARTIAL_OR_UNTRACKED')
  return 'NOT_STARTED'
}

export async function executeMigration(pool: Pool, migration: string, checksum: string, source: string, options: { backslashEscapes?: boolean } = {}): Promise<number> {
  let statements
  try {
    statements = parseSqlStatements(source, options)
  } catch {
    throw new MigrationExecutionError(migration, 0, checksum, 'SQL_PARSE_ERROR', 'NOT_EXECUTED')
  }
  for (const statement of statements) {
    try {
      await pool.query(statement.sql)
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : 'UNKNOWN_DATABASE_ERROR'
      throw new MigrationExecutionError(migration, statement.index, checksum, code, 'PARTIAL_OR_UNTRACKED')
    }
  }
  try {
    await pool.execute('INSERT INTO schema_migrations (version,checksum_sha256) VALUES (?,?)', [migration, checksum])
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : 'UNKNOWN_DATABASE_ERROR'
    throw new MigrationExecutionError(migration, statements.length + 1, checksum, code, 'SCHEMA_COMPLETE_UNTRACKED')
  }
  return statements.length
}
