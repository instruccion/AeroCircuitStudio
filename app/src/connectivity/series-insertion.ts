import type { ComponentPort } from '../component-catalog/types'
import type { PhysicalDomain, PortEndpoint, WireConnection } from '../domain'
import { dia, shapes } from '@joint/core'

export type SeriesInsertionResult =
  | { status: 'ready'; wires: [WireConnection, WireConnection]; selectedPorts: [ComponentPort, ComponentPort] }
  | { status: 'ambiguous'; candidates: Array<[ComponentPort, ComponentPort]> }
  | { status: 'rejected'; code: string; explanation: string }

export function isSimpleLineCandidate(commands: string[], vertexCount: number, dropDistance: number, tolerance: number): boolean {
  return vertexCount === 0 && commands.length === 2 && commands[0]?.toUpperCase() === 'M' && commands[1]?.toUpperCase() === 'L' && dropDistance <= tolerance
}

export interface SeriesInsertionRequest {
  wire: WireConnection
  allWires: WireConnection[]
  componentId: string
  ports: ComponentPort[]
  secondWireId: string
  selectedPortIds?: [string, string]
  segmentIsSimple: boolean
}

function compatible(port: ComponentPort, wireDomain: PhysicalDomain): boolean {
  return port.domain === wireDomain
    && (port.direction === 'passive' || port.direction === 'bidirectional' || port.direction === 'not_applicable')
}

function endpoint(elementId: string, portId: string): PortEndpoint { return { elementId, portId } }

/** Plans a series insertion from semantic IDs only. It does not mutate a graph or catalogue. */
export function planSeriesInsertion(request: SeriesInsertionRequest): SeriesInsertionResult {
  const { wire, allWires, componentId, ports } = request
  if (!request.segmentIsSimple) return { status: 'rejected', code: 'COMPLEX_SEGMENT', explanation: 'Solo se admite un tramo recto sin vértices.' }
  if (wire.source.portId === 'junction' || wire.target.portId === 'junction') return { status: 'rejected', code: 'JUNCTION_ENDPOINT', explanation: 'No se inserta sobre un tramo conectado a una unión explícita.' }
  const sharing = allWires.filter((candidate) => candidate.id !== wire.id && [candidate.source, candidate.target].some((port) =>
    (port.elementId === wire.source.elementId && port.portId === wire.source.portId)
    || (port.elementId === wire.target.elementId && port.portId === wire.target.portId)))
  if (sharing.length) return { status: 'rejected', code: 'BRANCH_TOPOLOGY', explanation: 'El cable pertenece a una derivación; la inserción automática requiere una conexión aislada.' }
  if (componentId === wire.source.elementId || componentId === wire.target.elementId) return { status: 'rejected', code: 'INSTANCE_COLLISION', explanation: 'La nueva instancia debe tener una identidad propia.' }
  if (!wire.interfaceId) return { status: 'rejected', code: 'WIRE_INTERFACE_UNSPECIFIED', explanation: 'El cable no conserva su tipo de interfaz; no se infiere una compatibilidad solo por dominio.' }
  const candidates: Array<[ComponentPort, ComponentPort]> = []
  for (let firstIndex = 0; firstIndex < ports.length; firstIndex += 1) for (let secondIndex = firstIndex + 1; secondIndex < ports.length; secondIndex += 1) {
    const first = ports[firstIndex]!
    const second = ports[secondIndex]!
    if (!compatible(first, wire.domain) || !compatible(second, wire.domain) || first.interfaceId !== wire.interfaceId || second.interfaceId !== wire.interfaceId) continue
    candidates.push([first, second])
  }
  const chosen: Array<[ComponentPort, ComponentPort]> = request.selectedPortIds
    ? candidates.flatMap(([first, second]) => {
      const [selectedFirst, selectedSecond] = request.selectedPortIds!
      if (first.id === selectedFirst && second.id === selectedSecond) return [[first, second]]
      if (first.id === selectedSecond && second.id === selectedFirst) return [[second, first]]
      return []
    })
    : candidates
  if (chosen.length === 0) return { status: 'rejected', code: 'NO_COMPATIBLE_PORT_PAIR', explanation: 'No existe un par de puertos pasivos/bidireccionales del mismo dominio que el cable.' }
  if (chosen.length > 1) return { status: 'ambiguous', candidates: chosen }
  const [first, second] = chosen[0]!
  const left: WireConnection = { ...wire, source: { ...wire.source }, target: endpoint(componentId, first.id) }
  const right: WireConnection = { ...wire, id: request.secondWireId, source: endpoint(componentId, second.id), target: { ...wire.target } }
  return { status: 'ready', wires: [left, right], selectedPorts: [first, second] }
}

/** Replaces one JointJS link with a component and two links, preserving the original ID on the first leg. */
export function applySeriesInsertion(graph: dia.Graph, originalLinkId: string, component: dia.Element, result: Extract<SeriesInsertionResult, { status: 'ready' }>): void {
  const original = graph.getCell(originalLinkId)
  if (!original?.isLink()) throw new Error('El cable objetivo ya no existe en el lienzo.')
  const originalJson = original.toJSON()
  const [first, second] = result.wires
  const firstJson: dia.Cell.JSON = { ...structuredClone(originalJson), id: first.id, source: { id: first.source.elementId, port: first.source.portId }, target: { id: first.target.elementId, port: first.target.portId }, vertices: [] }
  const secondJson: dia.Cell.JSON = { ...structuredClone(originalJson), id: second.id, source: { id: second.source.elementId, port: second.source.portId }, target: { id: second.target.elementId, port: second.target.portId }, vertices: [] }
  const firstLink = new shapes.standard.Link(firstJson)
  const secondLink = new shapes.standard.Link(secondJson)
  const before = graph.toJSON()
  graph.startBatch('series-insertion')
  try {
    original.remove()
    graph.addCells([component, firstLink, secondLink])
  } catch (error) {
    graph.fromJSON(before)
    throw error
  } finally {
    graph.stopBatch('series-insertion')
  }
}

