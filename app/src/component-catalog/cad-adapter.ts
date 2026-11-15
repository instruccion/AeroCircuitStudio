import { availableSymbolVariants, currentRevision } from './catalog'
import type { ComponentRecord } from './types'
import type { PhysicalDomain, SymbolDefinition } from '../domain'
import { DEFAULT_GRAPHIC_STROKE, splitSvgSubpaths } from './vector-geometry'
import type { SvgPathSubpath } from './types'
import { graphicGroupMatrix, groupPathForChild } from './vector-groups'
import { multiplySvgMatrices, parseSvgMatrix, serializeSvgMatrix } from './vector-geometry'

const supportedDomains: readonly PhysicalDomain[] = [
  'electrical_power', 'electrical_signal', 'electronic', 'hydraulic', 'pneumatic',
  'fuel', 'mechanical', 'thermal', 'control', 'data',
]

function graphicPath(graphic: ReturnType<typeof availableSymbolVariants>[number]): string {
  return graphicParts(graphic).map((part) => part.d).join(' ')
}

function graphicParts(graphic: ReturnType<typeof availableSymbolVariants>[number]): SvgPathSubpath[] {
  const paths = graphic.pathSubpaths ?? splitSvgSubpaths(graphic.path) ?? []
  const groupedTransform = (type: 'primitive' | 'path', id: string, childTransform?: string): string | undefined => {
    const chain = groupPathForChild(graphic, type, id)
    let matrix = [1, 0, 0, 1, 0, 0] as [number, number, number, number, number, number]
    for (const group of [...chain].reverse()) matrix = multiplySvgMatrices(graphicGroupMatrix(group), matrix)
    if (childTransform) matrix = multiplySvgMatrices(matrix, parseSvgMatrix(childTransform) ?? [1, 0, 0, 1, 0, 0])
    return chain.length || childTransform ? serializeSvgMatrix(matrix) : undefined
  }
  const effectiveStroke = (type: 'primitive' | 'path', id: string, stroke?: SvgPathSubpath['stroke']): NonNullable<SvgPathSubpath['stroke']> => ({
    ...DEFAULT_GRAPHIC_STROKE,
    ...graphic.defaultStroke,
    ...groupPathForChild(graphic, type, id).reduce<NonNullable<SvgPathSubpath['stroke']>>((style, group) => ({ ...style, ...group.style }), DEFAULT_GRAPHIC_STROKE),
    ...stroke,
  })
  const parts = paths.map((part) => ({ ...part, stroke: effectiveStroke('path', part.id, part.stroke), transform: groupedTransform('path', part.id, part.transform) }))
  const primitives = graphic.primitives.flatMap((primitive, index) => {
    const rawPoints = primitive.points
    const points = primitive.rotation && primitive.type === 'polyline' && primitive.regularPolygon
      ? (() => { const xs = rawPoints.filter((_, pointIndex) => pointIndex % 2 === 0), ys = rawPoints.filter((_, pointIndex) => pointIndex % 2 === 1), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, radians = primitive.rotation! * Math.PI / 180; return rawPoints.map((_, pointIndex) => { const x = rawPoints[pointIndex - pointIndex % 2]! - cx, y = rawPoints[pointIndex - pointIndex % 2 + 1]! - cy; return pointIndex % 2 === 0 ? cx + x * Math.cos(radians) - y * Math.sin(radians) : cy + x * Math.sin(radians) + y * Math.cos(radians) }) })()
      : rawPoints
    let d: string | null = null
    if (primitive.type === 'line' && points.length >= 4) d = `M ${points[0]} ${points[1]} L ${points[2]} ${points[3]}`
    else if (primitive.type === 'polyline' && points.length >= 4) d = `M ${points[0]} ${points[1]} ${points.slice(2).reduce((path, value, pointIndex) => pointIndex % 2 === 0 ? `${path} L ${value}` : `${path} ${value}`, '')}${primitive.closed ? ' Z' : ''}`
    else if (primitive.type === 'rect' && points.length >= 4) d = `M ${points[0]} ${points[1]} h ${points[2]} v ${points[3]} h ${-points[2]} Z`
    if (primitive.type === 'circle' && points.length >= 3) {
      const rx = (primitive.ellipse ? points[2] : points[2]) / 2
      const ry = (primitive.ellipse ? points[3] : points[2]) / 2
      const cx = points[0] + rx
      const cy = points[1] + ry
      d = `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`
    }
    return d ? [{ id: `primitive-${index}`, d, offsetX: 0, offsetY: 0, transform: groupedTransform('primitive', primitive.id, primitive.transform), stroke: effectiveStroke('primitive', primitive.id, primitive.stroke) }] : []
  })
  // JointJS cells render independent path parts, so apply the vector group matrix
  // and inherited style to each part while keeping the catalog geometry editable.
  return [...parts, ...primitives]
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
    svgParts: graphicParts(graphic),
    svgDefaultStroke: graphic.defaultStroke ?? DEFAULT_GRAPHIC_STROKE,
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
