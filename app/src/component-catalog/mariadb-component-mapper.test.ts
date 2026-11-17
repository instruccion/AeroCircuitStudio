import { describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, currentRevision } from './catalog'
import { fromSyntheticPersistence, toSyntheticPersistence } from './mariadb-component-mapper'
import { makeDb03SyntheticDraft } from './synthetic-fixture'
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

  it('preserves synthetic geometry segments, groups, terminals, variants and revision metadata exactly', () => {
    const seed = makeDb03SyntheticDraft()
    const revision = structuredClone(seed.revision.metadata.frontendRevision) as ComponentRevision
    const geometry = {
      width: 120, height: 70, level: 3 as const, mirrorX: false, mirrorY: false,
      path: 'M 0 35 H 20 L 30 10 L 40 60 Z',
      primitives: [{ id: 'segment-a', type: 'polyline' as const, points: [0, 35, 20, 35, 30, 10, 40, 60], closed: true, transform: 'translate(2 3)' }],
      pathSubpaths: [{ id: 'path-a', d: 'M 5 5 L 25 5', offsetX: 1, offsetY: 2 }],
      groups: [{ id: 'group-a', name: 'synthetic body', children: [{ type: 'primitive' as const, id: 'segment-a' }], bounds: { x: 0, y: 5, width: 40, height: 55 }, transform: { x: 3, y: 4, scaleX: 1, scaleY: 1 }, kind: 'movable' as const }],
      portPositions: { P1: { x: 2, y: 35 }, P2: { x: 118, y: 35 } },
    }
    revision.symbol = geometry
    revision.symbolVariants = [{ ...structuredClone(geometry), variantId: 'synthetic-alt', level: 2 }]
    revision.ports = revision.ports.map((port, index) => ({ ...port, x: index === 0 ? 2 : 118, y: 35, label: `SYN-${index + 1}` }))
    const record = { id: seed.componentId, currentRevisionId: revision.revisionId, revisions: [revision] }
    const payload = toSyntheticPersistence(record, revision, 7).revision
    const restored = fromSyntheticPersistence({
      revision_id: payload.revisionId, revision_number: payload.revisionNumber, version_label: payload.versionLabel, lifecycle: payload.lifecycle, metadata: payload.metadata,
      representations: payload.representations.map((item) => ({ representation_id: item.representationId, symbol_level: item.level, variant_id: item.variantId, width: item.width, height: item.height, geometry: item.geometry })),
      terminals: payload.terminals.map((item) => ({ terminal_id: item.terminalId, properties: item.properties })),
      positions: payload.representations.flatMap((item) => item.positions.map((position) => ({ representation_id: item.representationId, terminal_id: position.terminalId, x: position.x, y: position.y }))),
      states: payload.states.map((item) => ({ state_id: item.stateId, label: item.label, state_kind: item.kind, is_initial: item.initial, data: item.data })),
      transitions: payload.transitions.map((item) => ({ transition_id: item.transitionId, from_state_id: item.fromStateId, to_state_id: item.toStateId, data: item.data })),
    })
    expect(restored.revisions[0]).toEqual(revision)
  })
})
