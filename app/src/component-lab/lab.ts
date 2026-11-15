import type { InteractionEvent, RuntimeComponentState } from '../interaction/contracts'
import type { ComponentPort, ComponentRevision } from '../component-catalog/types'

export const COMPONENT_LAB_STORAGE_KEY = 'aerocircuit.component-lab.v1'
export interface LabInstance { id: string; x: number; y: number; rotation: number }
export interface LabEndpoint { instanceId: string; portId: string }
export interface LabConnection { id: string; source: LabEndpoint; target: LabEndpoint; domain: ComponentPort['domain']; interfaceId: string }
export interface ComponentLabDocument {
  schemaVersion: 1; id: string; title: string; createdAt: string; updatedAt: string
  sourceComponentId: string; sourceRevisionId: string; definitionSnapshot: ComponentRevision
  instances: LabInstance[]; connections: LabConnection[]
  runtimeStates: Record<string, RuntimeComponentState>; events: InteractionEvent[]
}

export function createComponentLab(componentId: string, revision: ComponentRevision, now = new Date().toISOString()): ComponentLabDocument {
  const labId = `lab-${crypto.randomUUID()}`
  return { schemaVersion: 1, id: labId, title: `ENSAYO — ${revision.name}`, createdAt: now, updatedAt: now, sourceComponentId: componentId, sourceRevisionId: revision.revisionId, definitionSnapshot: structuredClone(revision), instances: [{ id: `${labId}-instance-1`, x: 140, y: 150, rotation: 0 }], connections: [], runtimeStates: {}, events: [] }
}

export function validateComponentLab(value: unknown): asserts value is ComponentLabDocument {
  if (!value || typeof value !== 'object') throw new Error('El ensayo no contiene un objeto válido.')
  const lab = value as Partial<ComponentLabDocument>
  const definition = lab.definitionSnapshot as ComponentRevision | undefined
  if (lab.schemaVersion !== 1 || typeof lab.id !== 'string' || typeof lab.sourceComponentId !== 'string' || typeof lab.sourceRevisionId !== 'string' || !definition || typeof definition.revisionId !== 'string' || !definition.symbol || !Array.isArray(definition.ports) || !Array.isArray(lab.instances) || !Array.isArray(lab.connections) || !Array.isArray(lab.events) || !lab.runtimeStates || typeof lab.runtimeStates !== 'object') throw new Error('Formato de ensayo incompleto o incompatible.')
  const portIds = new Set(definition.ports.map((port) => port.id))
  if (portIds.size !== definition.ports.length || definition.ports.some((port) => !port.id || !port.domain || !port.interfaceId)) throw new Error('El snapshot del ensayo contiene terminales inválidos.')
  if (!lab.instances.length || new Set(lab.instances.map((instance) => instance.id)).size !== lab.instances.length || lab.instances.some((instance) => !instance.id || !Number.isFinite(instance.x) || !Number.isFinite(instance.y) || instance.rotation % 90 !== 0)) throw new Error('Instancias de ensayo inválidas o duplicadas.')
  const instanceIds = new Set(lab.instances.map((instance) => instance.id))
  const connectionIds = new Set<string>()
  for (const connection of lab.connections) {
    const validEndpoint = (endpoint: LabEndpoint) => Boolean(endpoint && instanceIds.has(endpoint.instanceId) && portIds.has(endpoint.portId))
    const source = validEndpoint(connection.source) ? definition.ports.find((port) => port.id === connection.source.portId) : undefined
    const target = validEndpoint(connection.target) ? definition.ports.find((port) => port.id === connection.target.portId) : undefined
    if (!connection.id || connectionIds.has(connection.id) || !source || !target || source.domain !== target.domain || source.interfaceId !== target.interfaceId || connection.domain !== source.domain || connection.interfaceId !== source.interfaceId || connection.source.instanceId === connection.target.instanceId && connection.source.portId === connection.target.portId) throw new Error('Conexión del ensayo inválida.')
    connectionIds.add(connection.id)
  }
  if (Object.entries(lab.runtimeStates).some(([id, state]) => !instanceIds.has(id) || state.instanceId !== id || state.result?.calculated !== false)) throw new Error('Hay estados de ensayo inválidos o sin instancia asociada.')
  if (lab.events.some((event) => !instanceIds.has(event.targetInstanceId) || event.physicalCalculation !== false)) throw new Error('Hay eventos de ensayo inválidos.')
}

export function connectLabPorts(lab: ComponentLabDocument, source: LabEndpoint, target: LabEndpoint): ComponentLabDocument {
  if (source.instanceId === target.instanceId && source.portId === target.portId) throw new Error('No se puede conectar un terminal consigo mismo.')
  const sourcePort = lab.definitionSnapshot.ports.find((port) => port.id === source.portId)
  const targetPort = lab.definitionSnapshot.ports.find((port) => port.id === target.portId)
  if (!sourcePort || !targetPort) throw new Error('Uno de los terminales no existe en el snapshot del ensayo.')
  if (sourcePort.domain !== targetPort.domain || sourcePort.interfaceId !== targetPort.interfaceId) throw new Error('Los dominios o interfaces declarados no coinciden.')
  if (lab.connections.some((wire) => wire.source.instanceId === source.instanceId && wire.source.portId === source.portId && wire.target.instanceId === target.instanceId && wire.target.portId === target.portId || wire.source.instanceId === target.instanceId && wire.source.portId === target.portId && wire.target.instanceId === source.instanceId && wire.target.portId === source.portId)) throw new Error('La conexión ya existe en este ensayo.')
  return { ...lab, updatedAt: new Date().toISOString(), connections: [...lab.connections, { id: `lab-wire-${crypto.randomUUID()}`, source: structuredClone(source), target: structuredClone(target), domain: sourcePort.domain, interfaceId: sourcePort.interfaceId }] }
}

export function moveLabInstance(lab: ComponentLabDocument, instanceId: string, x: number, y: number): ComponentLabDocument {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('La posición de ensayo debe ser finita.')
  return { ...lab, updatedAt: new Date().toISOString(), instances: lab.instances.map((instance) => instance.id === instanceId ? { ...instance, x, y } : instance) }
}

export interface ComponentLabRepository {
  list(): ComponentLabDocument[]; save(lab: ComponentLabDocument): void; load(id: string): ComponentLabDocument | undefined
  exportJson(lab: ComponentLabDocument): string; importJson(json: string): ComponentLabDocument
}

export const localComponentLabRepository: ComponentLabRepository = {
  list() {
    const raw = localStorage.getItem(COMPONENT_LAB_STORAGE_KEY)
    if (!raw) return []
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) throw new Error('El almacenamiento del laboratorio no es una lista válida.')
    value.forEach(validateComponentLab)
    return value
  },
  save(lab) {
    validateComponentLab(lab)
    const documents = this.list().filter((item) => item.id !== lab.id)
    localStorage.setItem(COMPONENT_LAB_STORAGE_KEY, JSON.stringify([...documents, lab]))
  },
  load(id) { return this.list().find((item) => item.id === id) },
  exportJson(lab) { validateComponentLab(lab); return JSON.stringify(lab, null, 2) },
  importJson(json) { const value: unknown = JSON.parse(json); validateComponentLab(value); return value },
}
