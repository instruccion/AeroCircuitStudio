import Ajv2020 from 'ajv/dist/2020.js'
import schema from './schema.json'
import type { ComponentCatalog, ComponentDomain, ComponentPort, ComponentRecord, ComponentRevision, ConnectionInterfaceDefinition, SymbolDefinition } from './types'
import { validateParameterDefinition } from './editing'
import { parseSvgMatrix, splitSvgSubpaths } from './vector-geometry'

export const CATALOG_STORAGE_KEY = 'aerocircuit.component-catalog.v1'
export const CATALOG_UPDATED_EVENT = 'aerocircuit:component-catalog-updated'
export const CONNECTION_INTERFACES: ConnectionInterfaceDefinition[] = [
  { id: 'electrical_conductor_dc', domain: 'electrical_power', label: 'Conductor eléctrico DC', requiredProperties: ['voltageClass', 'conductorCount'], description: 'Interfaz declarada para conductores de potencia DC.' },
  { id: 'electrical_conductor_ac', domain: 'electrical_power', label: 'Conductor eléctrico AC', requiredProperties: ['voltageClass', 'phaseCount', 'frequency'], description: 'Interfaz declarada para conductores de potencia AC.' },
  { id: 'electrical_signal_analog', domain: 'electrical_signal', label: 'Señal eléctrica analógica', requiredProperties: ['signalRange', 'reference'], description: 'Interfaz declarada para señal analógica.' },
  { id: 'electrical_signal_discrete', domain: 'electrical_signal', label: 'Señal eléctrica discreta', requiredProperties: ['logicConvention'], description: 'Interfaz declarada para señal discreta.' },
  { id: 'data_bus', domain: 'data', label: 'Bus de comunicación', requiredProperties: ['protocol', 'channel'], description: 'Interfaz de datos sin protocolo preasignado.' },
  { id: 'hydraulic_line', domain: 'hydraulic', label: 'Línea hidráulica', requiredProperties: ['fluid', 'pressureRange', 'flowRange', 'temperatureRange'], description: 'Interfaz declarada para transferencia hidráulica.' },
  { id: 'pneumatic_line', domain: 'pneumatic', label: 'Línea neumática', requiredProperties: ['medium', 'pressureRange', 'flowRange', 'temperatureRange'], description: 'Interfaz declarada para transferencia neumática.' },
  { id: 'fuel_line', domain: 'fuel', label: 'Línea de combustible', requiredProperties: ['fluid', 'pressureRange', 'flowRange', 'temperatureRange'], description: 'Interfaz declarada para transferencia de combustible.' },
  { id: 'mechanical_linear', domain: 'mechanical', label: 'Acoplamiento mecánico lineal', requiredProperties: ['displacement', 'force', 'velocity'], description: 'Interfaz mecánica lineal.' },
  { id: 'mechanical_rotational', domain: 'mechanical', label: 'Acoplamiento mecánico rotativo', requiredProperties: ['angle', 'torque', 'angularVelocity'], description: 'Interfaz mecánica rotativa.' },
  { id: 'thermal_interface', domain: 'thermal', label: 'Interfaz térmica', requiredProperties: ['temperature', 'heatFlow'], description: 'Interfaz de transferencia térmica.' },
  { id: 'control_logic', domain: 'control', label: 'Relación lógica de control', requiredProperties: ['signal'], description: 'Relación lógica o interlock.' },
]
const ajv = new Ajv2020({ allErrors: true, strict: false })
const validateCatalog = ajv.compile<ComponentCatalog>(schema)

const interfaces: Record<string, { domain: ComponentDomain; role: string }> = {
  electrical_conductor_dc: { domain: 'electrical_power', role: 'pasivo' },
  electrical_signal_discrete: { domain: 'electrical_signal', role: 'señal' },
  pneumatic_line: { domain: 'pneumatic', role: 'fluido' },
  hydraulic_line: { domain: 'hydraulic', role: 'fluido' },
  mechanical_rotational: { domain: 'mechanical', role: 'acoplamiento' },
  electrical_semiconductor: { domain: 'electronic', role: 'semiconductor' },
}
function port(id: string, label: string, x: number, y: number, interfaceId: string): ComponentPort {
  const info = interfaces[interfaceId] ?? interfaces.electrical_conductor_dc
  return { id, name: label, label, x, y, domain: info.domain, interfaceId, role: info.role, direction: 'passive', causality: 'unknown', referenceConvention: { positiveFlow: null, positiveEffort: null }, variables: [], constraints: {}, multiplicity: { min: 0, max: null }, validation: 'not_validated' }
}
function symbol(path: string): SymbolDefinition { return { width: 90, height: 80, path, level: 3, primitives: [], mirrorX: false, mirrorY: false } }
function revision(id: string, name: string, family: string, domain: ComponentDomain, path: string, ports: ComponentPort[], ata: string[] = [], domains: ComponentDomain[] = [domain]): ComponentRecord {
  const item: ComponentRevision = { revisionId: `${id}@0.1.0`, revision: 1, version: '0.1.0', createdAt: '2026-11-14T00:00:00.000Z', lifecycle: 'draft', code: id.toUpperCase().replaceAll('.', '-'), name, family, domains, ata, manufacturer: null, manufacturerReference: null, symbol: symbol(path), symbolVariants: [], ports, parameters: [], behavior: { modelId: null, version: null, kind: 'unknown', states: [], commands: [], observations: [], validation: 'unknown' }, failures: [], applicability: [], validation: { graphics: 'draft', connectivity: 'draft', physics: 'unknown', references: [] } }
  return { id, currentRevisionId: item.revisionId, revisions: [item] }
}
function withDemonstrationBehavior(record: ComponentRecord, modelId: string, states: string[], commands: string[]): ComponentRecord {
  const current = record.revisions[0]
  if (current) current.behavior = { modelId, version: '1.0.0', kind: 'logical', states, commands, observations: ['operational_state'], validation: 'not_validated' }
  return record
}
const line = 'M 14 40 H 25 L 31 30 L 39 50 L 47 30 L 55 50 L 61 40 H 76'
const switchPath = 'M 14 40 H 32 M 55 40 H 76 M 32 40 L 54 25'
const momentaryButtonPath = 'M 14 40 H 32 M 58 40 H 76 M 32 40 H 42 M 48 40 H 58 M 45 40 V 18 M 38 18 H 52'
const coil = 'M 14 40 H 25 C 25 15 40 15 40 40 C 40 65 55 65 55 40 H 76'

export const DEFAULT_CATALOG: ComponentCatalog = {
  schemaVersion: 1, catalogId: 'aerocircuit-local', components: [
    revision('generic.dc-source', 'Fuente DC genérica', 'Fuente', 'electrical_power', 'M 14 40 H 28 M 62 40 H 76 M 28 40 A 17 17 0 1 1 27.99 40 M 39 34 H 51 M 45 28 V 40 M 39 49 H 51', [port('positive', '+', 0, 40, 'electrical_conductor_dc'), port('negative', '−', 90, 40, 'electrical_conductor_dc')], ['24']),
    revision('generic.lamp', 'Lámpara genérica', 'Indicador', 'electrical_power', 'M 14 40 H 28 M 62 40 H 76 M 45 20 A 20 20 0 1 1 44.99 20 M 31 26 L 59 54 M 59 26 L 31 54', [port('terminal-a', 'A', 0, 40, 'electrical_conductor_dc'), port('terminal-b', 'B', 90, 40, 'electrical_conductor_dc')], ['33']),
    revision('resistor', 'Resistencia genérica', 'Pasivo', 'electrical_power', line, [port('terminal-1', '1', 0, 40, 'electrical_conductor_dc'), port('terminal-2', '2', 90, 40, 'electrical_conductor_dc')], ['24']),
    withDemonstrationBehavior(revision('spst-switch', 'Interruptor SPST genérico', 'Interruptor', 'electrical_power', switchPath, [port('common', 'COM', 0, 40, 'electrical_conductor_dc'), port('normally-open', 'NO', 90, 40, 'electrical_conductor_dc')], ['24']), 'demo.interaction.spst.v1', ['open', 'closed'], ['toggle']),
    withDemonstrationBehavior(revision('generic.momentary-button', 'Pulsador momentáneo genérico (DEMO)', 'Pulsador', 'electrical_power', momentaryButtonPath, [port('terminal-a', 'A', 0, 40, 'electrical_conductor_dc'), port('terminal-b', 'B', 90, 40, 'electrical_conductor_dc')], []), 'demo.interaction.momentary-button.v1', ['released', 'pressed'], ['press', 'release']),
    revision('relay-coil', 'Bobina de relé genérica', 'Relé', 'electrical_power', coil, [port('coil-a', 'A1', 0, 40, 'electrical_conductor_dc'), port('coil-b', 'A2', 90, 40, 'electrical_conductor_dc')], ['24', '26', '32', '49']),
    revision('relay-contact-no', 'Contacto NA genérico', 'Relé', 'electrical_power', switchPath, [port('common', 'COM', 0, 40, 'electrical_conductor_dc'), port('normally-open', 'NO', 90, 40, 'electrical_conductor_dc')], ['24', '26', '32', '49']),
    revision('generic.diode', 'Diodo genérico', 'Semiconductor', 'electronic', 'M 14 40 H 34 M 56 40 H 76 M 34 25 L 56 40 L 34 55 Z M 56 24 V 56', [port('anode', 'A', 0, 40, 'electrical_semiconductor'), port('cathode', 'K', 90, 40, 'electrical_semiconductor')], ['24']),
    revision('generic.electric-motor', 'Motor eléctrico genérico', 'Motor', 'electrical_power', 'M 14 40 H 27 M 63 40 H 76 M 27 22 A 18 18 0 1 1 26.99 22 M 36 40 H 54 M 45 31 V 49', [port('terminal-a', 'A', 0, 40, 'electrical_conductor_dc'), port('terminal-b', 'B', 90, 40, 'electrical_conductor_dc'), port('shaft', 'Eje', 45, 80, 'mechanical_rotational')], [], ['electrical_power', 'mechanical']),
    revision('generic.pneumatic-valve', 'Válvula neumática genérica', 'Válvula', 'pneumatic', 'M 28 25 L 45 40 L 28 55 Z M 62 25 L 45 40 L 62 55 Z M 45 25 V 8 M 14 40 H 28 M 62 40 H 76', [port('p1', 'P1', 0, 40, 'pneumatic_line'), port('p2', 'P2', 90, 40, 'pneumatic_line')]),
    revision('generic.hydraulic-valve', 'Válvula hidráulica genérica', 'Válvula', 'hydraulic', 'M 28 25 L 45 40 L 28 55 Z M 62 25 L 45 40 L 62 55 Z M 45 25 V 8 M 14 40 H 28 M 62 40 H 76', [port('p1', 'P1', 0, 40, 'hydraulic_line'), port('p2', 'P2', 90, 40, 'hydraulic_line')], ['29']),
    revision('generic.pressure-sensor', 'Sensor de presión genérico', 'Sensor', 'hydraulic', 'M 45 18 A 22 22 0 1 1 44.99 18 M 45 40 L 58 28 M 14 40 H 23 M 67 40 H 76', [port('process', 'P', 0, 40, 'hydraulic_line'), port('signal', 'S', 90, 40, 'electrical_signal_discrete')], ['29'], ['hydraulic', 'electrical_signal']),
  ],
}

export function assertValidCatalog(value: unknown): asserts value is ComponentCatalog {
  if (!validateCatalog(value)) throw new Error(`Catálogo JSON inválido: ${ajv.errorsText(validateCatalog.errors)}`)
  const catalog = value as ComponentCatalog
  const ids = new Set<string>()
  for (const record of catalog.components) {
    if (ids.has(record.id)) throw new Error(`ID de componente duplicado: ${record.id}`)
    ids.add(record.id)
    if (!record.revisions.some((item) => item.revisionId === record.currentRevisionId)) throw new Error(`La revisión actual de ${record.id} no existe.`)
    for (const rev of record.revisions) {
      if (rev.defaultInlinePorts) {
        const { firstPortId, secondPortId } = rev.defaultInlinePorts
        const first = rev.ports.find((port) => port.id === firstPortId)
        const second = rev.ports.find((port) => port.id === secondPortId)
        if (firstPortId === secondPortId || !first || !second || first.domain !== second.domain || first.interfaceId !== second.interfaceId || !['passive', 'bidirectional'].includes(first.direction) || !['passive', 'bidirectional'].includes(second.direction)) throw new Error(`Terminales predeterminados en línea inválidos en ${record.id}.`)
      }
      if (new Set((rev.stateVariants ?? []).map((variant) => variant.stateId)).size !== (rev.stateVariants ?? []).length || rev.stateVariants?.some((variant) => !rev.behavior.states.includes(variant.stateId))) throw new Error(`Hay una variante visual asociada a un estado inexistente o duplicado en ${record.id}.`)
      const operational = rev.behavior.operationalModel
      if (operational) {
        const positionIds = new Set(operational.positions.map((position) => position.id))
        const positionLabels = operational.positions.map((position) => position.label.trim().toLocaleLowerCase())
        if (positionIds.size !== operational.positions.length || new Set(positionLabels).size !== positionLabels.length || operational.positions.some((position) => !position.label.trim() || !rev.behavior.states.includes(position.id)) || operational.positions.filter((position) => position.initial).length !== (operational.positions.length ? 1 : 0)) throw new Error(`Las posiciones operativas son duplicadas o no corresponden a estados en ${record.id}; debe existir exactamente una posición inicial.`)
        if (operational.transitions.some((transition) => !positionIds.has(transition.fromPositionId) || !positionIds.has(transition.toPositionId) || (transition.mode === 'conditional' && !transition.condition?.trim()))) throw new Error(`La transición operativa tiene referencias inválidas o carece de condición en ${record.id}.`)
        const { minimum, maximum } = operational.continuousRange
        if (minimum !== null && maximum !== null && minimum > maximum) throw new Error(`El rango continuo está invertido en ${record.id}.`)
      }
      if (rev.parameters.some((parameter) => validateParameterDefinition(parameter).length > 0)) throw new Error(`Parámetro fuera de límites o con tipo incorrecto en ${record.id}.`)
      const workflow = rev.reviewWorkflow
      if (workflow?.stage === 'in_test' && !workflow.tester?.trim()) throw new Error(`El ensayo de ${record.id} requiere un responsable.`)
      if (workflow?.stage === 'reviewed' && (!workflow.reviewer?.trim() || workflow.evidence.length === 0)) throw new Error(`La revisión de ${record.id} requiere responsable y evidencia.`)
      if (workflow?.stage === 'approved_for_library' && (!workflow.approver?.trim() || workflow.evidence.length === 0 || workflow.externalApproval !== 'none')) throw new Error(`La aprobación interna de ${record.id} requiere responsable, evidencia y no debe presentarse como aprobación externa.`)
      const graphics = [rev.symbol, ...(rev.symbolVariants ?? []), ...(rev.stateVariants ?? []).map((variant) => variant.symbol)]
      if (new Set((rev.symbolVariants ?? []).map((variant) => variant.level)).size !== (rev.symbolVariants ?? []).length) throw new Error(`Hay variantes de nivel duplicadas en ${record.id}.`)
      for (const graphic of graphics) {
        if (!/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\-\s]*$/.test(graphic.path)) throw new Error(`Ruta SVG no permitida en ${record.id}; solo se acepta geometría path.`)
        const strokeStyles = [graphic.defaultStroke, ...(graphic.pathSubpaths ?? []).map((item) => item.stroke), ...graphic.primitives.map((item) => item.stroke)]
        if (strokeStyles.some((style) => style && (!Number.isFinite(style.width) || style.width <= 0 || style.width > 20 || !/^#[0-9a-f]{6}$/i.test(style.color) || !['solid', 'dashed', 'dotted'].includes(style.dash) || !['butt', 'square', 'round'].includes(style.lineCap) || !['miter', 'round', 'bevel'].includes(style.lineJoin) || (style.opacity !== undefined && (!Number.isFinite(style.opacity) || style.opacity < 0 || style.opacity > 1))))) throw new Error(`Propiedad de trazo inválida en ${record.id}.`)
        if (graphic.primitives.some((item) => item.transform !== undefined && !parseSvgMatrix(item.transform)) || (graphic.pathSubpaths ?? []).some((item) => item.transform !== undefined && !parseSvgMatrix(item.transform))) throw new Error(`Transformación gráfica inválida en ${record.id}.`)
        if (graphic.pathSubpaths && (new Set(graphic.pathSubpaths.map((item) => item.id)).size !== graphic.pathSubpaths.length || graphic.pathSubpaths.some((item) => !item.id || !item.d.trim() || !Number.isFinite(item.offsetX) || !Number.isFinite(item.offsetY) || !/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\-\s]*$/.test(item.d)))) throw new Error(`Subtrazados SVG inválidos en ${record.id}.`)
        if (graphic.primitives.some((item) => item.points.some((coordinate) => !Number.isFinite(coordinate)))) throw new Error(`Geometría no finita en ${record.id}.`)
        if (Object.values(graphic.portPositions ?? {}).some((position) => position.x < 0 || position.y < 0 || position.x > graphic.width || position.y > graphic.height)) throw new Error(`Terminal gráfico fuera de variante en ${record.id}.`)
        const groups = graphic.groups ?? []
        if (groups.some((group) => group.style?.opacity !== undefined && (!Number.isFinite(group.style.opacity) || group.style.opacity < 0 || group.style.opacity > 1))) throw new Error(`Opacidad de grupo inválida en ${record.id}.`)
        const groupById = new Map(groups.map((group) => [group.id, group]))
        if (groupById.size !== groups.length) throw new Error(`IDs de grupo duplicados en ${record.id}.`)
        const primitiveIds = new Set(graphic.primitives.map((item) => item.id))
        const pathIds = new Set((graphic.pathSubpaths ?? splitSvgSubpaths(graphic.path) ?? []).map((item) => item.id))
        const parentCounts = new Map<string, number>()
        for (const group of groups) {
          if (!group.name.trim() || ![group.bounds.x, group.bounds.y, group.bounds.width, group.bounds.height, group.transform.x, group.transform.y, group.transform.scaleX, group.transform.scaleY].every(Number.isFinite) || group.bounds.width <= 0 || group.bounds.height <= 0 || group.transform.scaleX <= 0 || group.transform.scaleY <= 0) throw new Error(`Grupo gráfico inválido en ${record.id}.`)
          for (const child of group.children) {
            const exists = child.type === 'group' ? groupById.has(child.id) : child.type === 'path' ? pathIds.has(child.id) : primitiveIds.has(child.id)
            if (!exists) throw new Error(`El grupo ${group.id} referencia geometría inexistente en ${record.id}.`)
            const key = `${child.type}:${child.id}`; const count = (parentCounts.get(key) ?? 0) + 1; parentCounts.set(key, count)
            if (count > 1) throw new Error(`Una figura pertenece a más de un grupo en ${record.id}.`)
          }
        }
        const visit = (id: string, trail = new Set<string>()) => {
          if (trail.has(id)) throw new Error(`La jerarquía de grupos contiene un ciclo en ${record.id}.`)
          const group = groupById.get(id); if (!group) return
          const next = new Set(trail); next.add(id)
          for (const child of group.children) if (child.type === 'group') visit(child.id, next)
        }
        groups.forEach((group) => visit(group.id))
      }
      if (new Set(rev.ports.map((item) => item.id)).size !== rev.ports.length) throw new Error(`Puertos duplicados en ${record.id}.`)
      if (rev.ports.some((item) => item.x < 0 || item.y < 0 || item.x > rev.symbol.width || item.y > rev.symbol.height)) throw new Error(`Puerto fuera de geometría en ${record.id}.`)
    }
  }
}
export interface ComponentRepository { load(): ComponentCatalog; save(catalog: ComponentCatalog): void; exportJson(catalog: ComponentCatalog): string; importJson(json: string): ComponentCatalog }
export const localComponentRepository: ComponentRepository = {
  load() {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY)
    if (!raw) return structuredClone(DEFAULT_CATALOG)
    return this.importJson(raw)
  },
  save(catalog) { assertValidCatalog(catalog); localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalog, null, 2)); window.dispatchEvent(new CustomEvent(CATALOG_UPDATED_EVENT)) },
  exportJson(catalog) { assertValidCatalog(catalog); return JSON.stringify(catalog, null, 2) },
  importJson(json) { const value: unknown = JSON.parse(json); assertValidCatalog(value); return value },
}
export function currentRevision(record: ComponentRecord): ComponentRevision { return record.revisions.find((item) => item.revisionId === record.currentRevisionId) ?? record.revisions[record.revisions.length - 1] }
export function availableSymbolVariants(revision: ComponentRevision): Array<SymbolDefinition & { variantId: string }> {
  const level = revision.symbol.level ?? 3
  const variants = revision.symbolVariants ?? []
  return [...variants.filter((item) => item.level !== level), { ...revision.symbol, level, variantId: variants.find((item) => item.level === level)?.variantId ?? `${revision.revisionId}:L${level}` }]
}
