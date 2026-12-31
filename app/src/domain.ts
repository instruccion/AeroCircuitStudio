import type { dia } from '@joint/core'

export type PhysicalDomain = 'electrical_power' | 'electrical_signal' | 'electronic' | 'hydraulic' | 'pneumatic' | 'fuel' | 'mechanical' | 'thermal' | 'control' | 'data'
export type PortDirection = 'inout' | 'input' | 'output'
export type ValidationStatus = 'unvalidated' | 'validated' | 'unknown'
export type SymbolLevel = 1 | 2 | 3

export interface PortDefinition {
  id: string
  label: string
  domain: PhysicalDomain
  direction: PortDirection
  x?: number
  y?: number
  interfaceId?: string
}

export interface SymbolDefinition {
  id: string
  name: string
  category: string
  subcategory: string
  domain: PhysicalDomain
  ports: PortDefinition[]
  svgPath: string
  properties: Record<string, string | number | boolean | null>
  behaviorModelRef: string | null
  validationStatus: ValidationStatus
  definitionRevisionId?: string
  definitionVersion?: string
  width?: number
  height?: number
  definitionSnapshot?: unknown
  level?: SymbolLevel
  variantId?: string
  catalogComponentId?: string
  ata?: string[]
  portPositions?: Record<string, { x: number; y: number }>
  svgParts?: Array<{ id: string; d: string; offsetX: number; offsetY: number; transform?: string; stroke?: { width: number; color: string; dash: 'solid' | 'dashed' | 'dotted'; lineCap: 'butt' | 'square' | 'round'; lineJoin: 'miter' | 'round' | 'bevel'; opacity?: number; fill?: string; fillOpacity?: number; dashLength?: number; dashGap?: number; markerStart?: 'none' | 'arrow' | 'circle' | 'square'; markerEnd?: 'none' | 'arrow' | 'circle' | 'square'; markerSize?: number } }>
  svgDefaultStroke?: { width: number; color: string; dash: 'solid' | 'dashed' | 'dotted'; lineCap: 'butt' | 'square' | 'round'; lineJoin: 'miter' | 'round' | 'bevel' }
}

export interface ComponentInstance {
  id: string
  definitionId: string
  tag: string
  x: number
  y: number
  rotation: number
  propertyOverrides: Record<string, string | number | boolean | null>
  definitionRevisionId?: string
  definitionVersion?: string
  symbolLevel?: SymbolLevel
  symbolVariantId?: string
  mirrorX?: boolean
  mirrorY?: boolean
  deviceInstanceId?: string
  symbolUseId?: string
  representationRole?: string
  representationId?: string
}

export function findRelatedDeviceInstances(
  instances: readonly ComponentInstance[],
  deviceInstanceId?: string,
): ComponentInstance[] {
  if (!deviceInstanceId) return []
  return instances.filter((item) => item.deviceInstanceId === deviceInstanceId)
}

export interface PortEndpoint { elementId: string; portId: string }
export interface WireConnection {
  id: string
  source: PortEndpoint
  target: PortEndpoint
  domain: PhysicalDomain
  interfaceId?: string
  route: 'orthogonal'
}
export interface JunctionDefinition { id: string; domain: PhysicalDomain; explicit: true }
export interface SheetDefinition { id: string; name: string; drawingLevel?: SymbolLevel; pageSize: { width: number; height: number } }
export interface TechnicalReference { documentId: string | null; page: number | null; region: string | null; note: string }
export interface BehaviorModelReference { id: string | null; version: string | null; kind: 'logical' | 'physical' | 'unknown'; validationStatus: ValidationStatus }

export interface ProjectDocument {
  schemaVersion: 1
  drawingLevel?: SymbolLevel
  id: string
  title: string
  sheets: SheetDefinition[]
  activeSheetId: string
  graph: ReturnType<dia.Graph['toJSON']>
  sheetGraphs?: Record<string, ReturnType<dia.Graph['toJSON']>>
  componentInstances: ComponentInstance[]
  sheetComponentInstances?: Record<string, ComponentInstance[]>
  connections: WireConnection[]
  sheetConnections?: Record<string, WireConnection[]>
  technicalReferences: TechnicalReference[]
}

const electricalPorts: PortDefinition[] = [
  { id: 'terminal-a', label: 'A', domain: 'electrical_power', direction: 'inout' },
  { id: 'terminal-b', label: 'B', domain: 'electrical_power', direction: 'inout' },
]

export const SYMBOL_TEST_FIXTURES: SymbolDefinition[] = [
  { id: 'dc-source', name: 'Fuente DC', category: 'Eléctrica', subcategory: 'Alimentación', domain: 'electrical_power', ports: [{ ...electricalPorts[0], id: 'positive', label: '+' }, { ...electricalPorts[1], id: 'negative', label: '−' }], svgPath: 'M 14 40 H 35 M 55 40 H 76 M 35 25 V 55 M 45 31 V 49', properties: { voltage: null, polarity: 'unknown' }, behaviorModelRef: null, validationStatus: 'unvalidated', level: 3, ata: ['24'] },
  { id: 'spst-switch', name: 'Interruptor SPST', category: 'Eléctrica', subcategory: 'Control', domain: 'electrical_power', ports: [{ ...electricalPorts[0], id: 'common' }, { ...electricalPorts[1], id: 'normally-open' }], svgPath: 'M 14 40 H 32 M 55 40 H 76 M 32 40 L 54 25', properties: { state: 'unknown', contactRating: null }, behaviorModelRef: null, validationStatus: 'unvalidated', level: 3, ata: ['24'] },
  { id: 'resistor', name: 'Resistencia', category: 'Eléctrica', subcategory: 'Pasivos', domain: 'electrical_power', ports: [{ ...electricalPorts[0], id: 'terminal-1' }, { ...electricalPorts[1], id: 'terminal-2' }], svgPath: 'M 14 40 H 25 L 31 30 L 39 50 L 47 30 L 55 50 L 61 40 H 76', properties: { resistance: null, tolerance: null }, behaviorModelRef: null, validationStatus: 'unvalidated', level: 3, ata: ['24'] },
  { id: 'relay-coil', name: 'Bobina de relé', category: 'Eléctrica', subcategory: 'Relés', domain: 'electrical_power', ports: [{ ...electricalPorts[0], id: 'coil-a' }, { ...electricalPorts[1], id: 'coil-b' }], svgPath: 'M 14 40 H 25 C 25 15 40 15 40 40 C 40 65 55 65 55 40 H 76', properties: { coilVoltage: null, deviceId: null }, behaviorModelRef: null, validationStatus: 'unvalidated', level: 3, ata: ['24', '26', '32', '49'] },
  { id: 'relay-contact-no', name: 'Contacto NA', category: 'Eléctrica', subcategory: 'Relés', domain: 'electrical_power', ports: [{ ...electricalPorts[0], id: 'common' }, { ...electricalPorts[1], id: 'normally-open' }], svgPath: 'M 14 40 H 32 M 55 40 H 76 M 32 40 L 52 26', properties: { contactState: 'unknown', deviceId: null }, behaviorModelRef: null, validationStatus: 'unvalidated', level: 3, ata: ['24', '26', '32', '49'] },
  { id: 'lamp', name: 'Lámpara', category: 'Eléctrica', subcategory: 'Indicadores', domain: 'electrical_power', ports: [{ ...electricalPorts[0], id: 'terminal-a' }, { ...electricalPorts[1], id: 'terminal-b' }], svgPath: 'M 14 40 H 28 M 62 40 H 76 M 45 20 A 20 20 0 1 1 44.99 20 M 31 26 L 59 54 M 59 26 L 31 54', properties: { ratedVoltage: null, partNumber: null }, behaviorModelRef: null, validationStatus: 'unvalidated', level: 3, ata: ['33'] },
]

export const JUNCTION_ID = 'explicit-junction'

export function isPortCompatible(source: PortDefinition, target: PortDefinition): boolean {
  if (source.domain !== target.domain) return false
  if (source.interfaceId && target.interfaceId && source.interfaceId !== target.interfaceId) return false
  return source.direction === 'inout' || target.direction === 'inout' || source.direction !== target.direction
}

/** Reflects only graphical anchors. Port identity and technical compatibility remain unchanged. */
export function reflectPortLayout(ports: PortDefinition[], width: number, height: number, mirrorX: boolean, mirrorY: boolean): PortDefinition[] {
  return ports.map((port) => ({ ...port, x: mirrorX ? width - (port.x ?? 0) : port.x, y: mirrorY ? height - (port.y ?? 0) : port.y }))
}

export function filterSymbolDefinitions(symbols: SymbolDefinition[], filters: { level: SymbolLevel; ata: string; category: string; query: string }): SymbolDefinition[] {
  const query = filters.query.trim().toLowerCase()
  return symbols.filter((item) => (item.level ?? 3) === filters.level
    && (filters.category === 'Todas' || item.subcategory === filters.category)
    && (filters.ata === 'Todas' || (filters.ata === 'Sin ATA' ? !item.ata?.length : (item.ata ?? []).includes(filters.ata)))
    && `${item.name} ${item.category} ${item.subcategory} ${item.domain} ${item.id} ${item.catalogComponentId ?? ''} ${(item.ata ?? []).join(' ')}`.toLowerCase().includes(query))
}

export interface Network { id: string; endpoints: PortEndpoint[]; wireIds: string[]; junctionIds: string[] }

export function removeCellsAndIncidentWires(graph: dia.Graph, cellIds: string[]): void {
  for (const id of cellIds) {
    const cell = graph.getCell(id)
    if (!cell) continue
    if (cell.isElement()) graph.getConnectedLinks(cell).forEach((link) => link.remove())
    cell.remove()
  }
}

/** Builds electrical connectivity only from links sharing endpoint identity; visual intersections do not enter this model. */
export function deriveNetworks(connections: WireConnection[]): Network[] {
  const parent = new Map<string, string>()
  const find = (key: string): string => {
    const current = parent.get(key) ?? key
    if (current === key) return key
    const root = find(current)
    parent.set(key, root)
    return root
  }
  const union = (a: string, b: string) => parent.set(find(a), find(b))
  const endpointKey = (endpoint: PortEndpoint): string => JSON.stringify([endpoint.elementId, endpoint.portId])
  for (const connection of connections) union(endpointKey(connection.source), endpointKey(connection.target))
  const groups = new Map<string, Network>()
  for (const connection of connections) {
    const sourceKey = endpointKey(connection.source)
    const root = find(sourceKey)
    const group = groups.get(root) ?? { id: `net:${root}`, endpoints: [], wireIds: [], junctionIds: [] }
    for (const endpoint of [connection.source, connection.target]) {
      if (!group.endpoints.some((item) => item.elementId === endpoint.elementId && item.portId === endpoint.portId)) group.endpoints.push(endpoint)
      if (endpoint.portId === 'junction' && !group.junctionIds.includes(endpoint.elementId)) group.junctionIds.push(endpoint.elementId)
    }
    group.wireIds.push(connection.id)
    groups.set(root, group)
  }
  return [...groups.values()]
}

export function createBlankProject(): Omit<ProjectDocument, 'graph'> {
  const sheetId = crypto.randomUUID()
  return {
    schemaVersion: 1,
    drawingLevel: 3,
    id: crypto.randomUUID(),
    title: 'Nuevo esquema',
    sheets: [{ id: sheetId, name: 'Hoja 1', pageSize: { width: 1600, height: 1000 } }],
    activeSheetId: sheetId,
    componentInstances: [],
    connections: [],
    technicalReferences: [],
  }
}

export function parseProjectJson(json: string): ProjectDocument {
  return parseProjectJsonInternal(json, true)
}

function parseProjectJsonInternal(json: string, validateSheets: boolean): ProjectDocument {
  const value: unknown = JSON.parse(json)
  if (!value || typeof value !== 'object') throw new Error('El archivo no contiene un proyecto válido.')
  assertSafeGraphValue(value)
  const candidate = value as Partial<ProjectDocument>
  if (candidate.schemaVersion !== 1 || (candidate.drawingLevel !== undefined && ![1, 2, 3].includes(candidate.drawingLevel)) || typeof candidate.title !== 'string' || !Array.isArray(candidate.sheets) || !candidate.graph || !Array.isArray(candidate.graph.cells)) {
    throw new Error('Formato de proyecto incompatible o incompleto (se requiere schemaVersion 1).')
  }
  if (!candidate.sheets.length || candidate.sheets.some((sheet) => !sheet || typeof sheet.id !== 'string' || typeof sheet.name !== 'string' || (sheet.drawingLevel !== undefined && ![1, 2, 3].includes(sheet.drawingLevel))) || !candidate.sheets.some((sheet) => sheet.id === candidate.activeSheetId)) {
    throw new Error('El proyecto debe contener hojas válidas y una hoja activa existente.')
  }
  const componentInstances = Array.isArray(candidate.componentInstances) ? candidate.componentInstances : []
  const connections = Array.isArray(candidate.connections) ? candidate.connections : []
  const componentIds = new Set<string>()
  for (const item of componentInstances) {
    if (!item || typeof item.id !== 'string' || typeof item.definitionId !== 'string' || !Number.isFinite(item.x) || !Number.isFinite(item.y) || !Number.isFinite(item.rotation) || item.rotation % 90 !== 0) {
      throw new Error('El proyecto contiene una instancia de componente inválida.')
    }
    if (componentIds.has(item.id)) throw new Error('El proyecto contiene identificadores de componente duplicados.')
    componentIds.add(item.id)
  }
  const junctionIds = new Set<string>()
  const linkIds = new Set<string>()
  const componentCellDefinitions = new Map<string, unknown>()
  for (const rawCell of candidate.graph.cells as unknown[]) {
    if (!rawCell || typeof rawCell !== 'object') throw new Error('El grafo contiene una celda inválida.')
    const cell = rawCell as Record<string, unknown>
    if (typeof cell.id !== 'string' || !['standard.Path', 'standard.Rectangle', 'standard.Circle', 'standard.Link'].includes(String(cell.type))) throw new Error('El grafo contiene un tipo de celda no permitido.')
    assertSafeGraphValue(cell)
    if (cell.type === 'standard.Path' || cell.type === 'standard.Rectangle') {
      if (cell.componentData && typeof (cell.componentData as { definitionId?: unknown }).definitionId === 'string') componentCellDefinitions.set(cell.id, (cell.componentData as { definitionId: string }).definitionId)
      else if (cell.type !== 'standard.Path' || !['horizontal', 'vertical'].includes(String((cell.guideData as { axis?: unknown } | undefined)?.axis))) throw new Error('El proyecto contiene geometría sin definición ni guía reconocida.')
    }
    if (cell.type === 'standard.Circle' && (cell.junctionData as { explicit?: unknown } | undefined)?.explicit === true) junctionIds.add(cell.id)
    if (cell.type === 'standard.Link') linkIds.add(cell.id)
  }
  for (const snapshot of Object.values(candidate.sheetGraphs ?? {})) {
    if (!snapshot || !Array.isArray(snapshot.cells)) throw new Error('El proyecto contiene una hoja con un grafo inválido.')
    for (const rawCell of snapshot.cells as unknown[]) {
      if (!rawCell || typeof rawCell !== 'object' || !['standard.Path', 'standard.Rectangle', 'standard.Circle', 'standard.Link'].includes(String((rawCell as Record<string, unknown>).type))) {
        throw new Error('Una hoja contiene un tipo de celda no permitido.')
      }
    }
  }
  if (componentCellDefinitions.size !== componentIds.size || [...componentCellDefinitions].some(([id, definitionId]) => !componentIds.has(id) || componentInstances.find((item) => item.id === id)?.definitionId !== definitionId)) {
    throw new Error('Las instancias y sus representaciones gráficas no coinciden.')
  }
  const connectionIds = new Set<string>()
  for (const connection of connections) {
    const endpointValid = (endpoint: PortEndpoint): boolean => {
      if (!endpoint || typeof endpoint.elementId !== 'string' || typeof endpoint.portId !== 'string') return false
      if (junctionIds.has(endpoint.elementId)) return endpoint.portId === 'junction'
      const instance = componentInstances.find((component) => component.id === endpoint.elementId)
      const cell = (candidate.graph?.cells as Array<Record<string, unknown>> | undefined)?.find((raw) => raw.id === endpoint.elementId)
      const componentData = cell?.componentData as { definitionId?: string; ports?: PortDefinition[] } | undefined
      return Boolean(instance && componentData?.definitionId === instance.definitionId && componentData.ports?.some((port) => port.id === endpoint.portId))
    }
    if (!connection || typeof connection.id !== 'string' || connectionIds.has(connection.id) || !linkIds.has(connection.id) || connection.route !== 'orthogonal' || !endpointValid(connection.source) || !endpointValid(connection.target)) {
      throw new Error('El proyecto contiene una conexión incompatible con sus terminales.')
    }
    connectionIds.add(connection.id)
  }
  if (connectionIds.size !== linkIds.size) throw new Error('Las conexiones semánticas y los cables gráficos no coinciden.')
  const sheetIds = new Set(candidate.sheets.map((sheet) => sheet.id))
  for (const map of [candidate.sheetGraphs, candidate.sheetConnections, candidate.sheetComponentInstances]) {
    if (map && Object.keys(map).some((sheetId) => !sheetIds.has(sheetId))) throw new Error('El proyecto contiene datos asociados a una hoja inexistente.')
  }
  const normalizedSheetGraphs = { ...(candidate.sheetGraphs ?? {}) }
  const normalizedSheetInstances = { ...(candidate.sheetComponentInstances ?? {}) }
  const normalizedSheetConnections = { ...(candidate.sheetConnections ?? {}) }
  for (const sheet of validateSheets ? candidate.sheets : []) {
    const sheetGraph = normalizedSheetGraphs[sheet.id] ?? (sheet.id === candidate.activeSheetId ? candidate.graph : { cells: [] })
    const sheetInstances = normalizedSheetInstances[sheet.id] ?? (sheet.id === candidate.activeSheetId ? componentInstances : [])
    const sheetWires = normalizedSheetConnections[sheet.id] ?? (sheet.id === candidate.activeSheetId ? connections : [])
    normalizedSheetGraphs[sheet.id] = sheetGraph
    normalizedSheetInstances[sheet.id] = sheetInstances
    normalizedSheetConnections[sheet.id] = sheetWires
    parseProjectJsonInternal(JSON.stringify({
      ...candidate,
      graph: sheetGraph,
      componentInstances: sheetInstances,
      connections: sheetWires,
      activeSheetId: sheet.id,
      sheetGraphs: undefined,
      sheetComponentInstances: undefined,
      sheetConnections: undefined,
    }), false)
  }
  return {
    ...candidate,
    componentInstances,
    connections,
    sheetGraphs: normalizedSheetGraphs,
    sheetComponentInstances: normalizedSheetInstances,
    sheetConnections: normalizedSheetConnections,
  } as ProjectDocument
}

function assertSafeGraphValue(value: unknown): void {
  if (typeof value === 'string') {
    if (/<\s*script\b|javascript\s*:|data\s*:\s*text\/html|url\s*\(/i.test(value)) throw new Error('El proyecto contiene contenido SVG o una URL no permitida.')
    return
  }
  if (Array.isArray(value)) { for (const item of value) assertSafeGraphValue(item); return }
  if (!value || typeof value !== 'object') return
  for (const [key, item] of Object.entries(value)) {
    if (/^(?:on[a-z]+|__proto__|prototype|constructor|namespaceURI)$/i.test(key)) throw new Error(`El proyecto contiene el atributo de gráfico no permitido "${key}".`)
    if (key === 'markup' && (!Array.isArray(item) || item.some((node) => {
      if (!node || typeof node !== 'object') return true
      const entry = node as Record<string, unknown>
      const validCircle = entry.tagName === 'circle' && typeof entry.selector === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(entry.selector)
      const validVectorPath = entry.tagName === 'path' && typeof entry.selector === 'string' && /^vectorPart\d+$/.test(entry.selector)
      return !(validCircle || validVectorPath) || Object.keys(entry).some((name) => !['tagName', 'selector'].includes(name))
    }))) throw new Error('El proyecto contiene markup SVG no permitido; solo se aceptan círculos de terminal con selector.')
    assertSafeGraphValue(item)
  }
}

export interface ImportSourceReference { fileName: string; mimeType: 'application/pdf' | 'image/*'; checksum: string; page?: number }
export interface ImportProposal { source: ImportSourceReference; reviewStatus: 'pending_human_review'; extractedElements: never[] }
export interface PlanImportAdapter { inspect(file: File): Promise<ImportProposal> }
