import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import type { RowDataPacket } from 'mysql2/promise'
import { parseConfig } from '../config/env.js'
import { assertMariaDb, createPool } from '../db/pool.js'
import { migrationChecksum } from '../migrations/migrationRunner.js'
import { parseSqlStatements } from '../migrations/sqlParser.js'

export interface TriggerDefinition {
  schema: 'aerocircuit_studio_test'
  name: string
  table: string
  event: 'INSERT' | 'UPDATE' | 'DELETE'
  timing: 'BEFORE'
  sql: string
}

const revisionTable = 'component_revisions'
const childTables = [
  ['representation', 'component_representations'],
  ['terminal', 'component_terminals'],
  ['terminal_position', 'component_terminal_positions'],
  ['state', 'component_operational_states'],
  ['transition', 'component_state_transitions'],
] as const
const signal = "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only draft revision payload may be mutated';"

function trigger(name: string, table: string, event: TriggerDefinition['event'], body: string): TriggerDefinition {
  const sql = `CREATE TRIGGER ${name} BEFORE ${event} ON ${table} FOR EACH ROW\nBEGIN\n${body}\nEND`
  return { schema: 'aerocircuit_studio_test', name, table, event, timing: 'BEFORE', sql }
}

export const PARTIAL_0001_TRIGGERS: TriggerDefinition[] = [
  trigger('trg_revision_immutable_update', revisionTable, 'UPDATE', `  IF BINARY OLD.lifecycle <> BINARY 'draft' THEN\n    ${signal}\n  END IF;`),
  trigger('trg_revision_immutable_delete', revisionTable, 'DELETE', `  IF BINARY OLD.lifecycle <> BINARY 'draft' THEN\n    ${signal}\n  END IF;`),
  ...childTables.flatMap(([prefix, table]) => [
    trigger(`trg_${prefix}_immutable_update`, table, 'UPDATE', `  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft')\n     OR NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN\n    ${signal}\n  END IF;`),
    trigger(`trg_${prefix}_immutable_delete`, table, 'DELETE', `  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = OLD.revision_id AND BINARY lifecycle = BINARY 'draft') THEN\n    ${signal}\n  END IF;`),
  ]),
  ...childTables.map(([prefix, table]) => trigger(`trg_${prefix}_immutable_insert`, table, 'INSERT', `  IF NOT EXISTS (SELECT 1 FROM component_revisions WHERE revision_id = NEW.revision_id AND BINARY lifecycle = BINARY 'draft') THEN\n    ${signal}\n  END IF;`)),
]

export const ORIGINAL_0001_CHECKSUM = '1f7d8bcd3da25d1a3ca3168484a3bb0b9bc18835630368bd92be0b55398c8444'
export const SNAPSHOT_PATH = new URL('../../recovery/0001-partial-schema-snapshot.json', import.meta.url)
export const REPAIR_SQL_PATH = new URL('../../recovery/0001-partial-trigger-recovery.sql', import.meta.url)
export const ORIGINAL_MIGRATION_PATH = new URL('../../migrations/0001_core_schema.sql', import.meta.url)

export interface RecoverySnapshot {
  database: string
  mariadbVersion: string
  port: number
  hostname: string
  sourceMigration: string
  sourceSha256: string
  counts: { tables: number; columns: number; primaryKeys: number; foreignKeys: number; uniqueConstraints: number; indexesIncludingMariaDbForeignKeySupport: number; checksIncludingMariaDbJsonValidation: number; schemaMigrationRows: number; dataRows: number }
  showCreateTableSha256: Record<string, string>
}

export interface RecoveryObservation {
  database: string
  version: string
  port: number
  hostname: string
  tableHashes: Record<string, string>
  tableCount: number
  columnCount: number
  primaryKeys: number
  foreignKeys: number
  uniqueConstraints: number
  indexCount: number
  checkCount: number
  migrationRows: number
  rowCounts: Record<string, number>
  triggers: Array<Pick<TriggerDefinition, 'schema' | 'name' | 'table' | 'event' | 'timing'> & { actionStatement: string }>
}

export function normalizeTriggerSql(sql: string): string {
  return sql.toLowerCase().replace(/`/g, '').replace(/\s+/g, ' ').replace(/\s*([(),;])\s*/g, '$1').trim().replace(/;?\s*end\s*;?$/, ' end')
}

export function assertSchemaSnapshot(observed: RecoveryObservation, snapshot: RecoverySnapshot): void {
  if (observed.database !== snapshot.database || observed.version !== snapshot.mariadbVersion || observed.port !== snapshot.port || observed.hostname !== snapshot.hostname) throw new Error('La instancia no coincide con la instantánea autorizada.')
  const expectedTables = Object.keys(snapshot.showCreateTableSha256).sort()
  const actualTables = Object.keys(observed.tableHashes).sort()
  if (JSON.stringify(actualTables) !== JSON.stringify(expectedTables) || observed.tableCount !== snapshot.counts.tables) throw new Error('El conjunto de tablas difiere de la instantánea; no se repara.')
  for (const table of expectedTables) if (observed.tableHashes[table] !== snapshot.showCreateTableSha256[table]) throw new Error(`SHOW CREATE TABLE difiere para ${table}; no se repara.`)
  const counts = snapshot.counts
  if (observed.columnCount !== counts.columns || observed.primaryKeys !== counts.primaryKeys || observed.foreignKeys !== counts.foreignKeys || observed.uniqueConstraints !== counts.uniqueConstraints || observed.indexCount !== counts.indexesIncludingMariaDbForeignKeySupport || observed.checkCount !== counts.checksIncludingMariaDbJsonValidation) throw new Error('Las columnas o restricciones difieren de la instantánea; no se repara.')
  if (counts.schemaMigrationRows !== 0 || counts.dataRows !== 0) throw new Error('La instantánea no describe una base vacía sin registrar; no se repara.')
}

export function assertRecoveryPreconditions(observed: RecoveryObservation, snapshot: RecoverySnapshot, definitions = PARTIAL_0001_TRIGGERS): void {
  assertSchemaSnapshot(observed, snapshot)
  const expectedTables = Object.keys(snapshot.showCreateTableSha256).sort()
  if (observed.migrationRows !== 0 || JSON.stringify(Object.keys(observed.rowCounts).sort()) !== JSON.stringify(expectedTables) || Object.values(observed.rowCounts).some((count) => count !== 0)) throw new Error('Se detectaron filas o faltan conteos; no se repara automáticamente.')
  const names = new Set(observed.triggers.map(({ name }) => name))
  const existing = definitions.filter(({ name }) => names.has(name)).map(({ name }) => name)
  if (existing.length) throw new Error(`Ya existen triggers de recuperación: ${existing.join(', ')}.`)
  if (observed.triggers.length) throw new Error('La instantánea esperaba cero triggers; se requiere revisar cualquier objeto adicional.')
}

export function assertRecoveredTriggers(actual: RecoveryObservation['triggers'], expected = PARTIAL_0001_TRIGGERS): void {
  if (actual.length !== expected.length) throw new Error(`Se esperaban ${expected.length} triggers y se encontraron ${actual.length}.`)
  const byName = new Map(actual.map((item) => [item.name, item]))
  for (const definition of expected) {
    const found = byName.get(definition.name)
    if (!found || found.schema !== definition.schema || found.table !== definition.table || found.event !== definition.event || found.timing !== definition.timing || normalizeTriggerSql(found.actionStatement) !== normalizeTriggerSql(definition.sql.slice(definition.sql.indexOf('FOR EACH ROW') + 'FOR EACH ROW'.length))) {
      throw new Error(`La definición real de ${definition.name} no coincide con la definición aprobada.`)
    }
  }
}

export function draftMutationAllowed(lifecycle: string): boolean {
  return lifecycle === 'draft'
}

export function revisionLifecycleUpdateAllowed(oldLifecycle: string, _newLifecycle: string): boolean {
  return oldLifecycle === 'draft'
}

function hash(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex')
}

export function schemaFingerprint(observed: RecoveryObservation): string {
  const tableHashes = Object.fromEntries(Object.keys(observed.tableHashes).sort().map((name) => [name, observed.tableHashes[name]]))
  const rowCounts = Object.fromEntries(Object.keys(observed.rowCounts).sort().map((name) => [name, observed.rowCounts[name]]))
  return hash(JSON.stringify({ database: observed.database, version: observed.version, port: observed.port, hostname: observed.hostname, tableHashes, tableCount: observed.tableCount, columnCount: observed.columnCount, primaryKeys: observed.primaryKeys, foreignKeys: observed.foreignKeys, uniqueConstraints: observed.uniqueConstraints, indexCount: observed.indexCount, checkCount: observed.checkCount, rowCounts }))
}

async function loadSnapshot(): Promise<RecoverySnapshot> {
  return JSON.parse(await readFile(SNAPSHOT_PATH, 'utf8')) as RecoverySnapshot
}

async function inspect(pool: ReturnType<typeof createPool>, snapshot: RecoverySnapshot): Promise<RecoveryObservation> {
  const [identityRows] = await pool.query<RowDataPacket[]>('SELECT DATABASE() AS database_name, VERSION() AS version, @@port AS port, @@hostname AS hostname')
  const identity = identityRows[0] as RowDataPacket & { database_name: string; version: string; port: number; hostname: string }
  const [tableRows] = await pool.query<RowDataPacket[]>("SELECT TABLE_NAME, TABLE_TYPE, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME")
  const tableHashes: Record<string, string> = {}
  const rowCounts: Record<string, number> = {}
  for (const row of tableRows) {
    const table = String(row.TABLE_NAME)
    const [createRows] = await pool.query<RowDataPacket[]>(`SHOW CREATE TABLE \`${table.replaceAll('`', '``')}\``)
    const createSql = String((createRows[0] as RowDataPacket & { 'Create Table': string })['Create Table'])
    tableHashes[table] = hash(createSql)
    const [countRows] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS count FROM \`${table.replaceAll('`', '``')}\``)
    rowCounts[table] = Number((countRows[0] as RowDataPacket & { count: number }).count)
  }
  const [columnRows] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()')
  const [constraintRows] = await pool.query<RowDataPacket[]>("SELECT CONSTRAINT_TYPE, COUNT(DISTINCT TABLE_NAME, CONSTRAINT_NAME) AS count FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() GROUP BY CONSTRAINT_TYPE")
  const constraintCount = (kind: string) => Number((constraintRows.find((row) => row.CONSTRAINT_TYPE === kind) as (RowDataPacket & { count: number }) | undefined)?.count ?? 0)
  const [indexRows] = await pool.query<RowDataPacket[]>("SELECT COUNT(DISTINCT TABLE_NAME, INDEX_NAME) AS count FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()")
  const [triggerRows] = await pool.query<RowDataPacket[]>('SELECT TRIGGER_SCHEMA, TRIGGER_NAME, EVENT_OBJECT_TABLE, EVENT_MANIPULATION, ACTION_TIMING, ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME')
  const [migrationRows] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM schema_migrations')
  const [checkRows] = await pool.query<RowDataPacket[]>("SELECT COUNT(DISTINCT TABLE_NAME, CONSTRAINT_NAME) AS count FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK'")
  return {
    database: identity.database_name,
    version: identity.version,
    port: Number(identity.port),
    hostname: identity.hostname,
    tableHashes,
    tableCount: tableRows.length,
    columnCount: Number((columnRows[0] as RowDataPacket & { count: number }).count),
    primaryKeys: constraintCount('PRIMARY KEY'),
    foreignKeys: constraintCount('FOREIGN KEY'),
    uniqueConstraints: constraintCount('UNIQUE'),
    indexCount: Number((indexRows[0] as RowDataPacket & { count: number }).count),
    checkCount: Number((checkRows[0] as RowDataPacket & { count: number }).count),
    migrationRows: Number((migrationRows[0] as RowDataPacket & { count: number }).count),
    rowCounts,
    triggers: triggerRows.map((row) => ({ schema: String(row.TRIGGER_SCHEMA) as TriggerDefinition['schema'], name: String(row.TRIGGER_NAME), table: String(row.EVENT_OBJECT_TABLE), event: String(row.EVENT_MANIPULATION) as TriggerDefinition['event'], timing: String(row.ACTION_TIMING) as TriggerDefinition['timing'], actionStatement: String(row.ACTION_STATEMENT) })),
  }
}

async function main(): Promise<void> {
  if (!process.argv.includes('--execute-db-02-2-recovery')) throw new Error('La recuperación no se ejecuta sin el argumento explícito --execute-db-02-2-recovery.')
  const config = parseConfig(process.env)
  const pool = createPool(config, 'migration')
  try {
    await assertMariaDb(pool, config.requiredMariaDbMajorMinor, config.requiredMariaDbHostname, config.dbPort)
    const snapshot = await loadSnapshot()
    const migrationBytes = await readFile(ORIGINAL_MIGRATION_PATH)
    if (migrationChecksum(migrationBytes) !== ORIGINAL_0001_CHECKSUM || snapshot.sourceSha256 !== ORIGINAL_0001_CHECKSUM) throw new Error('El checksum original 0001 cambió; recuperación detenida.')
    const repairSql = await readFile(REPAIR_SQL_PATH, 'utf8')
    const parsedRepair = parseSqlStatements(repairSql)
    if (parsedRepair.length !== PARTIAL_0001_TRIGGERS.length) throw new Error('El script de recuperación no coincide con el manifiesto de triggers.')
    for (const definition of PARTIAL_0001_TRIGGERS) {
      if (!parsedRepair.some(({ sql }) => normalizeTriggerSql(sql) === normalizeTriggerSql(definition.sql))) throw new Error(`El SQL de ${definition.name} no coincide con el manifiesto.`)
    }

    const before = await inspect(pool, snapshot)
    assertRecoveryPreconditions(before, snapshot)
    for (const definition of PARTIAL_0001_TRIGGERS) {
      // Una sentencia DDL por query; sin multipleStatements y sin OR REPLACE.
      await pool.query(definition.sql)
    }

    const after = await inspect(pool, snapshot)
    assertSchemaSnapshot(after, snapshot)
    assertRecoveredTriggers(after.triggers)
    if (Object.values(after.rowCounts).some((count) => count !== 0) || after.migrationRows !== 0) throw new Error('La verificación final detectó filas inesperadas; no se registra 0001.')

    const recoveryChecksum = migrationChecksum(repairSql)
    const evidence = {
      result: 'verified',
      sourceMigration: snapshot.sourceMigration,
      sourceSha256: ORIGINAL_0001_CHECKSUM,
      recoveryScriptSha256: recoveryChecksum,
      preflightSchemaSha256: schemaFingerprint(before),
      postflightSchemaSha256: schemaFingerprint(after),
      checksPassed: { tableDefinitionsUnchanged: true, triggerNamesEventsTimingsAndBodies: true, zeroDataRows: true, migrationLedgerPreviouslyEmpty: true },
      policy: { mutableLifecycle: 'draft', immutableLifecycle: 'any non-draft', supplementalInsertGuards: 5 },
      triggers: PARTIAL_0001_TRIGGERS.map(({ schema, name, table, event, timing, sql }) => ({ schema, name, table, event, timing, definitionSha256: hash(sql) })),
      rowCounts: after.rowCounts,
      reconciledAt: new Date().toISOString(),
    }
    const connection = await pool.getConnection()
    try {
      await connection.beginTransaction()
      await connection.execute('INSERT INTO schema_migrations (version,checksum_sha256) VALUES (?,?)', [snapshot.sourceMigration, ORIGINAL_0001_CHECKSUM])
      await connection.execute('INSERT INTO change_history (aggregate_type,aggregate_id,action,occurred_at,correlation_id,change_json) VALUES (?,?,?,?,?,?)', ['schema-migration', snapshot.sourceMigration, 'reconcile-partial-0001', new Date(), randomUUID(), JSON.stringify(evidence)])
      await connection.commit()
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
    console.log(JSON.stringify({ status: 'reconciled', migration: snapshot.sourceMigration, sourceSha256: ORIGINAL_0001_CHECKSUM, recoverySha256: recoveryChecksum, triggerCount: PARTIAL_0001_TRIGGERS.length, audit: 'change_history', result: 'verified' }, null, 2))
  } finally {
    await pool.end()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error: unknown) => {
    console.error(JSON.stringify({ status: 'recovery_stopped', error: error instanceof Error ? error.message : 'UNKNOWN_ERROR' }))
    process.exitCode = 1
  })
}
