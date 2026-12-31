import type { ComponentRecord, ComponentRevision, SymbolDefinition } from './types'
import type { RevisionPayload, SyntheticComponentDraft } from './mariadb-test-client'

export interface PersistedRevision {
  revision_id: string
  revision_number: number
  version_label: string
  lifecycle: string
  metadata: Record<string, unknown>
  representations: Array<{ representation_id: string; symbol_level: 1 | 2 | 3; variant_id: string; width: number; height: number; geometry: Record<string, unknown> }>
  terminals: Array<{ terminal_id: string; properties: Record<string, unknown> }>
  positions: Array<{ representation_id: string; terminal_id: string; x: number | string; y: number | string }>
  states: Array<{ state_id: string; label: string; state_kind: string; is_initial: number | boolean; data: Record<string, unknown> }>
  transitions: Array<{ transition_id: string; from_state_id: string; to_state_id: string; data: Record<string, unknown> }>
}

const clone = <T>(value: T): T => structuredClone(value)
const symbolVariants = (revision: ComponentRevision) => [revision.symbol, ...(revision.symbolVariants ?? [])]
const stableRepresentationId = (revisionId: string, level: number, variantId: string) => `${revisionId}::L${level}::${variantId}`

/** The complete frontend revision snapshot preserves fields the normalized DB tables do not model. */
export function toSyntheticPersistence(record: ComponentRecord, revision: ComponentRevision, expectedRowVersion?: number): SyntheticComponentDraft {
  if (revision.lifecycle !== 'draft') throw new Error('Solo se permite persistir borradores en el modo sintético.')
  const representations = symbolVariants(revision).map((symbol) => {
    const level = symbol.level ?? 3
    const variantId = (symbol as SymbolDefinition & { variantId?: string }).variantId ?? 'base'
    return {
      representationId: stableRepresentationId(revision.revisionId, level, variantId), level, variantId,
      width: symbol.width, height: symbol.height, geometry: clone(symbol) as unknown as Record<string, unknown>,
      positions: revision.ports.map((port) => ({ terminalId: port.id, ...(symbol.portPositions?.[port.id] ?? { x: port.x, y: port.y }) })),
    }
  })
  const model = revision.behavior.operationalModel
  const states = model?.positions.map((position) => ({ stateId: position.id, label: position.label, kind: position.kind, initial: position.initial, data: { frontendPosition: clone(position) } }))
    ?? revision.behavior.states.map((label, index) => ({ stateId: `state-${index + 1}`, label, kind: 'unknown', initial: index === 0, data: { frontendLabel: label } }))
  const transitions = model?.transitions.map((transition) => ({ transitionId: transition.id, fromStateId: transition.fromPositionId, toStateId: transition.toPositionId, data: { frontendTransition: clone(transition) } })) ?? []
  const payload: RevisionPayload = {
    revisionId: revision.revisionId, revisionNumber: revision.revision, versionLabel: revision.version, lifecycle: revision.lifecycle,
    metadata: { synthetic: true, testScope: 'DB-03', frontendRevision: clone(revision), frontendRecordId: record.id },
    representations,
    terminals: revision.ports.map((port) => ({ terminalId: port.id, domain: port.domain, interfaceId: port.interfaceId, direction: port.direction, roleName: port.role, properties: { frontendPort: clone(port) } })),
    states, transitions,
  }
  return { componentId: record.id, code: revision.code, ...(expectedRowVersion === undefined ? {} : { expectedRowVersion }), revision: payload }
}

export function fromSyntheticPersistence(saved: PersistedRevision): ComponentRecord {
  const snapshot = saved.metadata.frontendRevision
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error('La revisión no contiene frontendRevision; se detiene para evitar descartar campos desconocidos.')
  const revision = clone(snapshot) as ComponentRevision
  const recordId = saved.metadata.frontendRecordId
  if (typeof recordId !== 'string' || !recordId) throw new Error('La revisión no contiene una identidad frontend estable.')
  revision.revisionId = saved.revision_id
  revision.revision = Number(saved.revision_number)
  revision.version = saved.version_label
  revision.lifecycle = saved.lifecycle as ComponentRevision['lifecycle']
  const representations = saved.representations.map((representation) => ({ ...representation, geometry: clone(representation.geometry) as unknown as ComponentRevision['symbol'] }))
  const base = representations.find((item) => item.variant_id === 'base') ?? representations[0]
  if (!base) throw new Error('La revisión persistida no contiene representaciones.')
  revision.symbol = base.geometry
  revision.symbolVariants = representations.filter((item) => item !== base).map((item) => ({ ...item.geometry, level: item.symbol_level, variantId: item.variant_id }))
  revision.ports = revision.ports.map((oldPort) => {
    const persisted = saved.terminals.find((item) => item.terminal_id === oldPort.id)
    if (!persisted) throw new Error(`Falta el terminal ${oldPort.id}; se evita una recuperación parcial.`)
    const port = persisted.properties.frontendPort
    if (!port || typeof port !== 'object' || Array.isArray(port)) throw new Error(`El terminal ${oldPort.id} carece del snapshot completo.`)
    return clone(port) as typeof oldPort
  }).map((port) => {
    const position = saved.positions.find((item) => item.terminal_id === port.id && item.representation_id === base.representation_id)
    if (!position) throw new Error(`Falta posición para terminal ${port.id}; se evita una recuperación parcial.`)
    return { ...port, x: Number(position.x), y: Number(position.y) }
  })
  if (revision.behavior.operationalModel) {
    const positions = saved.states.map((state) => state.data.frontendPosition).filter((position) => position && typeof position === 'object')
    const transitions = saved.transitions.map((transition) => transition.data.frontendTransition).filter((transition) => transition && typeof transition === 'object')
    if (positions.length !== saved.states.length || transitions.length !== saved.transitions.length) throw new Error('El snapshot operacional está incompleto; se evita recuperar una versión parcial.')
    revision.behavior.operationalModel.positions = clone(positions) as typeof revision.behavior.operationalModel.positions
    revision.behavior.operationalModel.transitions = clone(transitions) as typeof revision.behavior.operationalModel.transitions
  } else if (saved.states.length) {
    const labels = saved.states.map((state) => state.data.frontendLabel)
    if (labels.some((label) => typeof label !== 'string')) throw new Error('Falta la etiqueta original de un estado operacional.')
    revision.behavior.states = labels as string[]
  }
  return { id: recordId, currentRevisionId: saved.revision_id, revisions: [revision] }
}
