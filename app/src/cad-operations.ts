import { dia, shapes } from '@joint/core'
import { isPortCompatible, type PortDefinition, type SymbolDefinition, type WireConnection } from './domain'

export function createComponentCell(definition: SymbolDefinition, x: number, y: number, tag?: string, id = `component-${crypto.randomUUID()}`) {
  const partMarkup = definition.svgParts?.length ? definition.svgParts.map((_, index) => ({ tagName: 'path', selector: `vectorPart${index}` })) : undefined
  const partAttrs = definition.svgParts?.length ? Object.fromEntries(definition.svgParts.map((part, index) => {
    const stroke: NonNullable<NonNullable<SymbolDefinition['svgParts']>[number]['stroke']> = part.stroke ?? definition.svgDefaultStroke ?? { width: 2.2, color: '#172b3b', dash: 'solid' as const, lineCap: 'round' as const, lineJoin: 'round' as const }
    const offsetTransform = `translate(${part.offsetX} ${part.offsetY})`
    const transform = part.transform ? `${part.transform} ${offsetTransform}` : offsetTransform
    const dash = stroke.dash === 'solid' ? undefined : `${stroke.dashLength ?? (stroke.dash === 'dotted' ? 1 : 6)} ${stroke.dashGap ?? (stroke.dash === 'dotted' ? 3 : 4)}`
    return [`vectorPart${index}`, { d: part.d, transform, fill: stroke.fill ?? 'none', fillOpacity: stroke.fillOpacity ?? 1, stroke: stroke.color, strokeWidth: stroke.width, strokeDasharray: dash, strokeLinecap: stroke.lineCap, strokeLinejoin: stroke.lineJoin, opacity: stroke.opacity ?? 1 }]
  })) : undefined
  const visualPorts = definition.ports.map((port, index) => ({
    ...port,
    x: definition.portPositions?.[port.id]?.x ?? port.x ?? (index === 0 ? 0 : index === 1 ? definition.width ?? 90 : (definition.width ?? 90) / 2),
    y: definition.portPositions?.[port.id]?.y ?? port.y ?? (definition.height ?? 80) / 2,
  }))
  const cell = new shapes.standard.Path({
    id,
    ...(partMarkup ? { markup: partMarkup } : {}),
    position: { x, y },
    size: { width: definition.width ?? 90, height: definition.height ?? 80 },
    attrs: {
      body: { d: definition.svgPath, fill: 'none', stroke: definition.svgDefaultStroke?.color ?? '#172b3b', strokeWidth: definition.svgDefaultStroke?.width ?? 2.2, strokeLinecap: definition.svgDefaultStroke?.lineCap ?? 'round', strokeLinejoin: definition.svgDefaultStroke?.lineJoin ?? 'round' },
      ...(partAttrs ?? {}),
      label: { text: tag ?? definition.name, fill: '#334155', fontSize: 10.5, refY: (definition.height ?? 80) + 12, textAnchor: 'middle', textVerticalAnchor: 'top', fontFamily: 'Segoe UI, Arial' },
    },
    ports: {
      groups: { terminal: { position: { name: 'absolute', args: { x: 0, y: 0 } }, attrs: { portBody: { magnet: true, r: 4.5, fill: '#fff', stroke: '#0284c7', strokeWidth: 2 } }, markup: [{ tagName: 'circle', selector: 'portBody' }] } },
      items: visualPorts.map((port) => ({ id: port.id, group: 'terminal', args: { x: port.x, y: port.y }, attrs: { portBody: { magnet: true } } })),
    },
  })
  cell.set('componentData', {
    definitionId: definition.catalogComponentId ?? definition.id,
    definitionRevisionId: definition.definitionRevisionId,
    definitionVersion: definition.definitionVersion,
    symbolLevel: definition.level ?? 3,
    symbolVariantId: definition.variantId,
    definitionSnapshot: definition.definitionSnapshot,
    name: definition.name,
    category: definition.category,
    ata: definition.ata ?? [],
    domain: definition.domain,
    ports: visualPorts,
    tag: tag ?? definition.name,
    properties: definition.properties,
    propertyOverrides: {},
    validationStatus: definition.validationStatus,
    behaviorModelRef: definition.behaviorModelRef,
    mirrorX: false,
    mirrorY: false,
  })
  return cell
}

/** Create a component centered on a canvas anchor, clamped to the visible paper bounds. */
export function createComponentAtAnchor(
  definition: SymbolDefinition,
  anchor: { x: number; y: number },
  bounds: { width: number; height: number },
  tag?: string,
  id?: string,
) {
  const width = definition.width ?? 90
  const height = definition.height ?? 80
  const position = {
    x: Math.min(Math.max(anchor.x - width / 2, 0), Math.max(bounds.width - width, 0)),
    y: Math.min(Math.max(anchor.y - height / 2, 0), Math.max(bounds.height - height, 0)),
  }
  return createComponentCell(definition, position.x, position.y, tag, id)
}

/** Extract a semantic wire only when both graphical endpoints identify compatible ports or explicit junctions. */
export function connectionFromLink(graph: dia.Graph, link: dia.Link): WireConnection | null {
  const source = link.get('source') as { id?: unknown; port?: unknown }
  const target = link.get('target') as { id?: unknown; port?: unknown }
  if (typeof source?.id !== 'string' || typeof target?.id !== 'string' || source.id === target.id) return null
  const sourceCell = graph.getCell(source.id)
  const targetCell = graph.getCell(target.id)
  if (!sourceCell || !targetCell) return null
  const sourceJunction = sourceCell.get('junctionData') as { explicit?: unknown; domain?: unknown } | undefined
  const targetJunction = targetCell.get('junctionData') as { explicit?: unknown; domain?: unknown } | undefined
  const sourcePortId = typeof source.port === 'string' ? source.port : undefined
  const targetPortId = typeof target.port === 'string' ? target.port : undefined
  const sourceData = sourceCell.get('componentData') as { ports?: PortDefinition[] } | undefined
  const targetData = targetCell.get('componentData') as { ports?: PortDefinition[] } | undefined
  const sourcePort = sourceData?.ports?.find((port) => port.id === sourcePortId)
  const targetPort = targetData?.ports?.find((port) => port.id === targetPortId)
  const sourceIsJunction = sourceJunction?.explicit === true && sourcePortId === 'junction'
  const targetIsJunction = targetJunction?.explicit === true && targetPortId === 'junction'
  if (!(sourceIsJunction || sourcePort) || !(targetIsJunction || targetPort)) return null
  if (sourceIsJunction && targetIsJunction && sourceJunction?.domain !== targetJunction?.domain) return null
  if (sourceIsJunction && targetPort && sourceJunction?.domain !== targetPort.domain) return null
  if (targetIsJunction && sourcePort && targetJunction?.domain !== sourcePort.domain) return null
  if (!sourceIsJunction && !targetIsJunction && (!sourcePort || !targetPort || !isPortCompatible(sourcePort, targetPort))) return null
  const domain = sourcePort?.domain ?? targetPort?.domain ?? (sourceJunction?.domain as WireConnection['domain'] | undefined) ?? (targetJunction?.domain as WireConnection['domain'] | undefined)
  if (!domain) return null
  const interfaceId = sourcePort?.interfaceId ?? targetPort?.interfaceId
  if (!sourceIsJunction && !targetIsJunction && sourcePort?.interfaceId && targetPort?.interfaceId && sourcePort.interfaceId !== targetPort.interfaceId) return null
  return {
    id: String(link.id),
    source: { elementId: source.id, portId: sourcePortId! },
    target: { elementId: target.id, portId: targetPortId! },
    domain,
    interfaceId,
    route: 'orthogonal',
  }
}
