import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { parseSqlStatements } from '../migrations/sqlParser.js'
import {
  assertRecoveredTriggers,
  assertRecoveryPreconditions,
  draftMutationAllowed,
  normalizeTriggerSql,
  ORIGINAL_0001_CHECKSUM,
  PARTIAL_0001_TRIGGERS,
  revisionLifecycleUpdateAllowed,
  schemaFingerprint,
  type RecoveryObservation,
  type RecoverySnapshot,
} from './partial0001.js'

function recoveryInputs() {
  const snapshot: RecoverySnapshot = {
    database: 'aerocircuit_studio_test',
    mariadbVersion: '11.4.9-MariaDB',
    port: 3307,
    hostname: 'synthetic-test-host',
    sourceMigration: '0001_core_schema.sql',
    sourceSha256: ORIGINAL_0001_CHECKSUM,
    counts: { tables: 2, columns: 4, primaryKeys: 2, foreignKeys: 1, uniqueConstraints: 0, indexesIncludingMariaDbForeignKeySupport: 3, checksIncludingMariaDbJsonValidation: 0, schemaMigrationRows: 0, dataRows: 0 },
    showCreateTableSha256: { component_definitions: 'synthetic-definition-hash', libraries: 'synthetic-library-hash' },
  }
  const tableHashes = { ...snapshot.showCreateTableSha256 }
  const rowCounts = Object.fromEntries(Object.keys(tableHashes).map((table) => [table, 0]))
  const observed: RecoveryObservation = {
    database: snapshot.database,
    version: snapshot.mariadbVersion,
    port: snapshot.port,
    hostname: snapshot.hostname,
    tableHashes,
    tableCount: snapshot.counts.tables,
    columnCount: snapshot.counts.columns,
    primaryKeys: snapshot.counts.primaryKeys,
    foreignKeys: snapshot.counts.foreignKeys,
    uniqueConstraints: snapshot.counts.uniqueConstraints,
    indexCount: snapshot.counts.indexesIncludingMariaDbForeignKeySupport,
    checkCount: snapshot.counts.checksIncludingMariaDbJsonValidation,
    migrationRows: 0,
    rowCounts,
    triggers: [],
  }
  return { snapshot, observed }
}

describe('recovery for partial 0001', () => {
  it('mantiene el SHA original y manifiesta 10 triggers fuente, dos guardas de revisión y cinco guardas INSERT', async () => {
    const source = await readFile(new URL('../../migrations/0001_core_schema.sql', import.meta.url))
    const repair = await readFile(new URL('../../recovery/0001-partial-trigger-recovery.sql', import.meta.url), 'utf8')
    expect((await import('node:crypto')).createHash('sha256').update(source).digest('hex')).toBe(ORIGINAL_0001_CHECKSUM)
    expect(PARTIAL_0001_TRIGGERS).toHaveLength(17)
    expect(PARTIAL_0001_TRIGGERS.every(({ schema }) => schema === 'aerocircuit_studio_test')).toBe(true)
    expect(PARTIAL_0001_TRIGGERS.filter(({ event }) => event === 'INSERT')).toHaveLength(5)
    const parsed = parseSqlStatements(repair)
    expect(parsed).toHaveLength(17)
    expect(repair).not.toMatch(/\b(?:DROP|TRUNCATE|OR\s+REPLACE)\b/i)
    for (const definition of PARTIAL_0001_TRIGGERS) expect(parsed.some(({ sql }) => normalizeTriggerSql(sql) === normalizeTriggerSql(definition.sql))).toBe(true)
  })

  it('define solo draft como mutable y bloquea los demás estados', () => {
    expect(draftMutationAllowed('draft')).toBe(true)
    expect(draftMutationAllowed('published')).toBe(false)
    expect(draftMutationAllowed('review')).toBe(false)
    expect(draftMutationAllowed('DRAFT')).toBe(false)
    expect(draftMutationAllowed('unknown')).toBe(false)
  })

  it('permite draft a published, pero bloquea published a draft', () => {
    expect(revisionLifecycleUpdateAllowed('draft', 'published')).toBe(true)
    expect(revisionLifecycleUpdateAllowed('published', 'draft')).toBe(false)
    expect(revisionLifecycleUpdateAllowed('published', 'published')).toBe(false)
    const definition = PARTIAL_0001_TRIGGERS.find(({ name }) => name === 'trg_revision_immutable_update')!
    expect(normalizeTriggerSql(definition.sql)).toContain("binary old.lifecycle <> binary 'draft'")
  })

  it('acepta la instantánea exacta, pero falla cerrada ante tabla alterada, trigger presente, fila o ledger', async () => {
    const { snapshot, observed } = await recoveryInputs()
    expect(() => assertRecoveryPreconditions(observed, snapshot)).not.toThrow()
    const otherDatabase = structuredClone(observed)
    otherDatabase.database = 'aerocircuit_studio'
    expect(() => assertRecoveryPreconditions(otherDatabase, snapshot)).toThrow(/instancia no coincide/)
    const withExistingTrigger = structuredClone(observed)
    withExistingTrigger.triggers.push({ schema: 'aerocircuit_studio_test', name: PARTIAL_0001_TRIGGERS[0]!.name, table: PARTIAL_0001_TRIGGERS[0]!.table, event: 'UPDATE', timing: 'BEFORE', actionStatement: 'SIGNAL' })
    expect(() => assertRecoveryPreconditions(withExistingTrigger, snapshot)).toThrow(/Ya existen triggers/)
    const withData = structuredClone(observed)
    withData.rowCounts.component_definitions = 1
    expect(() => assertRecoveryPreconditions(withData, snapshot)).toThrow(/filas/)
    const withLedger = structuredClone(observed)
    withLedger.migrationRows = 1
    expect(() => assertRecoveryPreconditions(withLedger, snapshot)).toThrow(/filas/)
    const changedTable = structuredClone(observed)
    changedTable.tableHashes.libraries = 'changed'
    expect(() => assertRecoveryPreconditions(changedTable, snapshot)).toThrow(/SHOW CREATE TABLE/)
  })

  it('verifica los 17 nombres, tablas, eventos, timing y cuerpos de trigger', () => {
    const actual = PARTIAL_0001_TRIGGERS.map((definition) => ({
      schema: definition.schema,
      name: definition.name,
      table: definition.table,
      event: definition.event,
      timing: definition.timing,
      actionStatement: definition.sql.slice(definition.sql.indexOf('FOR EACH ROW') + 'FOR EACH ROW'.length),
    }))
    expect(() => assertRecoveredTriggers(actual)).not.toThrow()
    expect(() => assertRecoveredTriggers(actual.map((trigger) => trigger.name === 'trg_terminal_immutable_insert' ? { ...trigger, actionStatement: 'BEGIN SIGNAL SQLSTATE \'45000\'; END' } : trigger))).toThrow(/no coincide/)
    expect(normalizeTriggerSql(actual[0]!.actionStatement)).toContain("binary old.lifecycle <> binary 'draft'")
  })

  it('produce la misma huella del esquema antes y después sin depender del orden de las filas', async () => {
    const { observed } = await recoveryInputs()
    const reordered = structuredClone(observed)
    reordered.tableHashes = Object.fromEntries(Object.entries(reordered.tableHashes).reverse())
    reordered.rowCounts = Object.fromEntries(Object.entries(reordered.rowCounts).reverse())
    expect(schemaFingerprint(reordered)).toBe(schemaFingerprint(observed))
  })
})
