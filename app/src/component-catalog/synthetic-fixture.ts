import { DEFAULT_CATALOG, currentRevision } from './catalog'
import type { ComponentRecord } from './types'
import { toSyntheticPersistence } from './mariadb-component-mapper'

export function makeDb03SyntheticDraft(): ReturnType<typeof toSyntheticPersistence> {
  const record: ComponentRecord = structuredClone(DEFAULT_CATALOG.components.find((item) => item.id === 'resistor')!)
  const revision = currentRevision(record)
  const componentId = `db03-ui-synthetic-${crypto.randomUUID()}`
  record.id = componentId
  record.currentRevisionId = `${componentId}@0.1.0`
  revision.revisionId = record.currentRevisionId
  revision.code = `DB03-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
  revision.name = 'Componente sintético DB-03'
  revision.family = 'Prueba de persistencia'
  revision.lifecycle = 'draft'
  revision.manufacturer = null
  revision.manufacturerReference = null
  revision.symbol = { width: 100, height: 60, path: 'M 10 30 H 30 L 40 20 L 50 40 L 60 20 L 70 40 L 80 30 H 90', level: 3, primitives: [], mirrorX: false, mirrorY: false }
  revision.ports = revision.ports.map((port, index) => ({ ...port, id: index === 0 ? 'P1' : 'P2', name: index === 0 ? 'P1' : 'P2', label: index === 0 ? 'P1' : 'P2', x: index === 0 ? 0 : 100, y: 30 }))
  revision.symbolVariants = []
  revision.behavior = { modelId: null, version: null, kind: 'unknown', states: ['desenergizado', 'energizado'], commands: [], observations: [], validation: 'unknown' }
  return toSyntheticPersistence(record, revision)
}
