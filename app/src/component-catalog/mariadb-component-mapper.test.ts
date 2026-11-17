import { describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, currentRevision } from './catalog'
import { fromSyntheticPersistence, toSyntheticPersistence } from './mariadb-component-mapper'
import type { ComponentRevision } from './types'

describe('MariaDB component mapping', () => {
  it('round-trips the complete revision JSON, geometry, ports and unknown fields', () => {
    for (const original of DEFAULT_CATALOG.components) {
      const record = structuredClone(original)
      const revision = currentRevision(record)
      ;(revision as ComponentRevision & { unknownFutureField: unknown }).unknownFutureField = { preserved: ['future', 17] }
      const { revision: value } = toSyntheticPersistence(record, revision, 2)
      const restored = fromSyntheticPersistence({
        revision_id: value.revisionId, revision_number: value.revisionNumber, version_label: value.versionLabel, lifecycle: value.lifecycle,
        metadata: value.metadata,
        representations: value.representations.map((item) => ({ representation_id: item.representationId, symbol_level: item.level, variant_id: item.variantId, width: item.width, height: item.height, geometry: item.geometry })),
        terminals: value.terminals.map((item) => ({ terminal_id: item.terminalId, properties: item.properties })),
        positions: value.representations.flatMap((item) => item.positions.map((position) => ({ representation_id: item.representationId, terminal_id: position.terminalId, x: position.x, y: position.y }))),
        states: value.states.map((item) => ({ state_id: item.stateId, label: item.label, state_kind: item.kind, is_initial: item.initial, data: item.data })),
        transitions: value.transitions.map((item) => ({ transition_id: item.transitionId, from_state_id: item.fromStateId, to_state_id: item.toStateId, data: item.data })),
      })
      expect(JSON.parse(JSON.stringify(restored.revisions[0]))).toEqual(JSON.parse(JSON.stringify(revision)))
      expect(restored.revisions[0]!.ports.map((port) => port.id)).toEqual(revision.ports.map((port) => port.id))
      expect(restored.revisions[0]!.symbol.path).toBe(revision.symbol.path)
    }
  })

  it('fails closed if a stored revision has no complete frontend snapshot', () => {
    expect(() => fromSyntheticPersistence({ revision_id: 'r1', revision_number: 1, version_label: '1.0', lifecycle: 'draft', metadata: {}, representations: [], terminals: [], positions: [], states: [], transitions: [] })).toThrow(/campos desconocidos/)
  })
})
