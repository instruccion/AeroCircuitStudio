import { describe, expect, it, vi } from 'vitest'
import type { Pool } from 'mysql2/promise'
import { assertMigrationMayStart, executeMigration, MigrationExecutionError, MigrationStateError, migrationChecksum } from './migrationRunner.js'

function mockPool(queryImpl: (sql: string) => Promise<unknown> = async () => [[], []]) {
  return {
    query: vi.fn(queryImpl),
    execute: vi.fn(async () => [{ affectedRows: 1 }, []]),
  } as unknown as Pool & { query: ReturnType<typeof vi.fn>; execute: ReturnType<typeof vi.fn> }
}

describe('migrationRunner', () => {
  it('calcula SHA-256 sobre los bytes originales y detecta cambios', () => {
    const original = Buffer.from('-- migración\r\nCREATE TABLE t (id INT);', 'utf8')
    const changed = Buffer.from('-- migración\nCREATE TABLE t (id INT);', 'utf8')
    expect(migrationChecksum(original)).toMatch(/^[a-f0-9]{64}$/)
    expect(migrationChecksum(original)).not.toBe(migrationChecksum(changed))
  })

  it('rechaza esquema existente sin registro y checksum alterado antes de ejecutar', async () => {
    expect(assertMigrationMayStart(0, undefined, 'abc', '0001_test.sql')).toBe('NOT_STARTED')
    expect(assertMigrationMayStart(1, 'abc', 'abc', '0001_test.sql')).toBe('APPLIED')
    expect(() => assertMigrationMayStart(23, undefined, 'abc', '0001_test.sql')).toThrow(MigrationStateError)
    expect(() => assertMigrationMayStart(1, 'old', 'new', '0001_test.sql')).toThrow(MigrationStateError)
    const pool = mockPool()
    const guardedRun = async () => {
      assertMigrationMayStart(23, undefined, 'abc', '0001_test.sql')
      await executeMigration(pool, '0001_test.sql', 'abc', 'CREATE TABLE unsafe (id INT);')
    }
    await expect(guardedRun()).rejects.toThrow('no se ejecutará')
    expect(pool.query).not.toHaveBeenCalled()
  })

  it('ejecuta cada sentencia por separado y no registra una migración incompleta', async () => {
    const pool = mockPool(async (sql) => {
      if (sql.startsWith('CREATE TRIGGER')) throw Object.assign(new Error('private SQL detail'), { code: 'ER_PARSE_ERROR' })
      return [[], []]
    })
    let failure: unknown
    try {
      await executeMigration(pool, '0001_test.sql', 'abc123', "-- comment ;\nCREATE TABLE t (id INT);\nCREATE TRIGGER trg BEFORE INSERT ON t FOR EACH ROW SET @x='a;b';")
    } catch (error) {
      failure = error
    }
    expect(failure).toBeInstanceOf(MigrationExecutionError)
    expect(failure).toMatchObject({ migration: '0001_test.sql', statement: 2, checksum: 'abc123', state: 'PARTIAL_OR_UNTRACKED', databaseErrorCode: 'ER_PARSE_ERROR' })
    expect((failure as Error).message).not.toContain('private SQL detail')
    expect(pool.query).toHaveBeenCalledTimes(2)
    expect(pool.execute).not.toHaveBeenCalled()
  })

  it('registra checksum únicamente después de terminar todas las sentencias', async () => {
    const pool = mockPool()
    await expect(executeMigration(pool, '0001_test.sql', 'abc123', '-- only a comment;\nCREATE TABLE t (id INT);')).resolves.toBe(1)
    expect(pool.query).toHaveBeenCalledTimes(1)
    expect(pool.execute).toHaveBeenCalledWith('INSERT INTO schema_migrations (version,checksum_sha256) VALUES (?,?)', ['0001_test.sql', 'abc123'])
  })
})
