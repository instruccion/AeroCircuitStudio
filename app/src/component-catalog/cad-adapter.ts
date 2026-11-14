import { availableSymbolVariants, currentRevision } from './catalog'
import type { ComponentRecord } from './types'
import type { PhysicalDomain, SymbolDefinition } from '../domain'

const supportedDomains: readonly PhysicalDomain[] = [
  'electrical_power', 'electrical_signal', 'electronic', 'hydraulic', 'pneumatic',
  'fuel', 'mechanical', 'thermal', 'control', 'data',
]

function graphicPath(graphic: ReturnType<typeof availableSymbolVariants>[number]): string {
  const primitives = graphic.primitives.flatMap((primitive) => {
    const points = primitive.points
    if (primitive.type === 'line' && points.length >= 4) return [`M ${points[0]} ${points[1]} L ${points[2]} ${points[3]}`]
    if (primitive.type === 'polyline' && points.length >= 4) return [`M ${points[0]} ${points[1]} ${points.slice(2).reduce((path, value, index) => index % 2 === 0 ? `${path} L ${value}` : `${path} ${value}`, '')}`]
    if (primitive.type === 'rect' && points.length >= 4) return [`M ${points[0]} ${points[1]} h ${points[2]} v ${points[3]} h ${-points[2]} Z`]
    if (primitive.type === 'circle' && points.length >= 3) {
      const radius = points[2] / 2
      const cx = points[0] + radius
      const cy = points[1] + radius
      return [`M ${cx - radius} ${cy} a ${radius} ${radius} 0 1 0 ${radius * 2} 0 a ${radius} ${radius} 0 1 0 ${-radius * 2} 0`]
    }
    return []
  })
  return [graphic.path, ...primitives].filter(Boolean).join(' ')
}

/** Build independent CAD representations from one catalog identity and its revision variants. */
export function catalogRecordToSymbols(record: ComponentRecord): SymbolDefinition[] {
  const revision = currentRevision(record)
  const domain = revision.domains.find((value): value is PhysicalDomain => supportedDomains.includes(value as PhysicalDomain)) ?? 'electrical_signal'
  return availableSymbolVariants(revision).map((graphic) => ({
    id: `${record.id}::L${graphic.level}`,
    catalogComponentId: record.id,
    name: revision.name,
    category: revision.domains.join(', '),
    subcategory: revision.family,
    domain,
    ata: revision.ata,
    level: graphic.level,
    variantId: graphic.variantId,
    ports: revision.ports.map((port) => ({
      id: port.id,
      label: port.label,
      domain: port.domain,
      interfaceId: port.interfaceId,
      direction: port.direction === 'input' ? 'input' : port.direction === 'output' ? 'output' : 'inout',
      x: port.x,
      y: port.y,
    })),
    portPositions: graphic.portPositions,
    svgPath: graphicPath(graphic),
    width: graphic.width,
    height: graphic.height,
    properties: Object.fromEntries(revision.parameters.map((parameter) => [parameter.name, parameter.nominal])),
    behaviorModelRef: revision.behavior.modelId,
    validationStatus: revision.validation.physics === 'validated' ? 'validated' : 'unvalidated',
    definitionRevisionId: revision.revisionId,
    definitionVersion: revision.version,
    definitionSnapshot: { ...revision, symbol: graphic },
  }))
}
