import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { ComponentPort, ComponentRevision, SymbolDefinition } from './types'
import type { GraphicStrokeStyle, SvgPathSubpath } from './types'
import { DEFAULT_GRAPHIC_STROKE, boundsContained, boundsIntersect, linearPathNodes, serializeLinearPathNodes, splitSvgSubpaths, svgDashArray } from './vector-geometry'
import { portsForRepresentation } from './operational-model'
import { copyGraphicSelection, pasteGraphicClipboard, readVectorClipboard, removeGraphicSelection, writeVectorClipboard } from './vector-clipboard'
import { applyGraphicSelectionStyle, graphicBounds, graphicSelectionStyle, groupGraphicSelection, groupPathForChild, moveGraphicSelection, resizeGraphicGroup, transformedGroupBounds, ungroupGraphic, graphicSelectionIds } from './vector-groups'
import FloatingActionsMenu from './FloatingActionsMenu'
import { selectionAfterClick } from '../selection'

type Primitive = SymbolDefinition['primitives'][number]
type Tool = 'select' | 'line' | 'rect' | 'square' | 'circle' | 'ellipse' | 'triangle' | 'polygon' | 'polyline' | 'bezier' | 'vertices' | 'terminal'
type ShapeToolDefaults = { circle: { radius: number; stroke: GraphicStrokeStyle }; ellipse: { radiusX: number; radiusY: number; stroke: GraphicStrokeStyle } }
interface Snapshot { symbol: SymbolDefinition; ports: ComponentPort[] }
interface Gesture { mode: 'draw' | 'move' | 'resize' | 'port' | 'pan' | 'path-move' | 'path-node' | 'path-segment' | 'group-move' | 'group-resize' | 'selection-move' | 'selection-resize' | 'marquee'; pointerId: number; start: { x: number; y: number }; startClient?: { x: number; y: number }; originalPan?: { x: number; y: number }; id?: string; handle?: number; original?: Primitive; originals?: Primitive[]; originalPorts?: ComponentPort[]; selected?: string[]; originalSubpaths?: SvgPathSubpath[]; originalNodes?: Array<{ x: number; y: number }>; originalSymbol?: SymbolDefinition; pendingSymbol?: SymbolDefinition; originalBounds?: { x: number; y: number; width: number; height: number } }
const clone = <T,>(value: T): T => structuredClone(value)
const snap = (value: number, enabled: boolean) => enabled ? Math.round(value / 5) * 5 : value
const markerId = (shapeId: string, edge: 'start' | 'end') => `acs-marker-${shapeId.replace(/[^a-zA-Z0-9_-]/g, '-')}-${edge}`
const strokeFieldNames: Record<keyof GraphicStrokeStyle, string> = { color: 'color', width: 'espesor', dash: 'tipo de línea', lineCap: 'extremos', lineJoin: 'uniones', opacity: 'opacidad', fill: 'relleno', fillOpacity: 'opacidad del relleno', dashLength: 'longitud del segmento', dashGap: 'separación', markerStart: 'marcador inicial', markerEnd: 'marcador final', markerSize: 'tamaño de marcador' }
const shapeBounds = (shape: Primitive) => {
  if (shape.type === 'line' || shape.type === 'polyline') { const xs = shape.points.filter((_, index) => index % 2 === 0), ys = shape.points.filter((_, index) => index % 2 === 1); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y } }
  if (shape.type === 'circle') return { x: shape.points[0]!, y: shape.points[1]!, width: shape.points[2]!, height: shape.ellipse ? shape.points[3]! : shape.points[2]! }
  if (shape.type === 'text') return { x: shape.points[0]!, y: shape.points[1]!, width: 0, height: 0 }
  return { x: shape.points[0]!, y: shape.points[1]!, width: shape.points[2]!, height: shape.points[3]! }
}
function createDrawnShape(tool: Tool, x: number, y: number, ex: number, ey: number, left: number, top: number, side: number, polygonSides = 6): Primitive {
  const right = Math.max(x, ex), bottom = Math.max(y, ey), centerX = (left + right) / 2, centerY = (top + bottom) / 2
  if (tool === 'line') return { id: 'preview', type: 'line', points: [x, y, ex, ey] }
  if (tool === 'rect') return { id: 'preview', type: 'rect', points: [left, top, right - left, bottom - top] }
  if (tool === 'square') return { id: 'preview', type: 'rect', points: [left, top, side, side] }
  if (tool === 'circle') return { id: 'preview', type: 'circle', points: [left, top, side] }
  if (tool === 'ellipse') return { id: 'preview', type: 'circle', points: [left, top, right - left, bottom - top], ellipse: true }
  if (tool === 'triangle') return { id: 'preview', type: 'polyline', points: [centerX, top, right, bottom, left, bottom], closed: true }
  if (tool === 'polygon') {
    const points = Array.from({ length: polygonSides }, (_, index) => { const angle = -Math.PI / 2 + index * Math.PI * 2 / polygonSides; return [centerX + (right - left) / 2 * Math.cos(angle), centerY + (bottom - top) / 2 * Math.sin(angle)] }).flat()
    return { id: 'preview', type: 'polyline', points, closed: true, regularPolygon: { sides: polygonSides } }
  }
  if (tool === 'bezier') {
    const count = 12, points = Array.from({ length: count + 1 }, (_, index) => { const t = index / count, u = 1 - t; return [u ** 3 * x + 3 * u * u * t * (x + (ex - x) / 3) + 3 * u * t * t * (x + 2 * (ex - x) / 3) + t ** 3 * ex, u ** 3 * y + 3 * u * u * t * y + 3 * u * t * t * ey + t ** 3 * ey] }).flat()
    return { id: 'preview', type: 'polyline', points }
  }
  return { id: 'preview', type: 'polyline', points: [x, y, ex, ey] }
}
function renderedPolygonPoints(shape: Primitive): number[] {
  if (shape.type !== 'polyline' || !shape.regularPolygon || !shape.rotation) return shape.points
  const bounds = shapeBounds(shape), cx = bounds.x + bounds.width / 2, cy = bounds.y + bounds.height / 2, radians = shape.rotation * Math.PI / 180
  return shape.points.map((value, index) => {
    const x = index % 2 === 0 ? value : shape.points[index - 1]!, y = index % 2 === 1 ? value : shape.points[index + 1]!
    return index % 2 === 0 ? cx + (x - cx) * Math.cos(radians) - (y - cy) * Math.sin(radians) : cy + (x - cx) * Math.sin(radians) + (y - cy) * Math.cos(radians)
  })
}
function editablePolygon(shape: Primitive): Primitive {
  return shape.type === 'polyline' && shape.regularPolygon
    ? { ...shape, points: renderedPolygonPoints(shape), regularPolygon: undefined, rotation: undefined }
    : shape
}
function distanceToSegment(point: { x: number; y: number }, start: { x: number; y: number }, end: { x: number; y: number }, scaleX: number, scaleY: number) {
  const dx = (end.x - start.x) * scaleX, dy = (end.y - start.y) * scaleY
  const px = (point.x - start.x) * scaleX, py = (point.y - start.y) * scaleY
  const lengthSquared = dx * dx + dy * dy
  const ratio = lengthSquared ? Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSquared)) : 0
  return Math.hypot(px - ratio * dx, py - ratio * dy)
}
function closestVertex(points: number[], point: { x: number; y: number }, scaleX: number, scaleY: number, tolerancePx: number) {
  let closest: number | null = null, distance = tolerancePx
  for (let index = 0; index < points.length / 2; index += 1) {
    const candidate = Math.hypot((points[index * 2]! - point.x) * scaleX, (points[index * 2 + 1]! - point.y) * scaleY)
    if (candidate <= distance) { closest = index; distance = candidate }
  }
  return closest
}
function closestSegment(points: number[], closed: boolean, point: { x: number; y: number }, scaleX: number, scaleY: number, tolerancePx: number) {
  const count = points.length / 2, segmentCount = closed ? count : Math.max(0, count - 1)
  let closest: number | null = null, distance = tolerancePx
  for (let index = 0; index < segmentCount; index += 1) {
    const next = (index + 1) % count
    const candidate = distanceToSegment(point, { x: points[index * 2]!, y: points[index * 2 + 1]! }, { x: points[next * 2]!, y: points[next * 2 + 1]! }, scaleX, scaleY)
    if (candidate <= distance) { closest = index; distance = candidate }
  }
  return closest
}
type InteractionTrace = { phase: 'pointerdown' | 'pointermove' | 'pointerup' | 'selection' | 'operation'; tool: Tool; target: string; shiftKey: boolean; objectId?: string; vertexIndex?: number; segmentIndex?: number; operation?: string }
function traceVectorInteraction(trace: InteractionTrace) {
  if (import.meta.env.DEV) window.dispatchEvent(new CustomEvent('aerocircuit:vector-interaction', { detail: trace }))
}

export default function SymbolVectorEditor({ revision, symbol, stateOptions, activeState, onStateChange, onOpenStates, onChange, onImportSvg, onConvertSelection, readOnly }: { revision: ComponentRevision; symbol: SymbolDefinition; stateOptions: Array<string | { id: string; label: string }>; activeState: string; onStateChange: (state: string) => void; onOpenStates: () => void; onChange: (patch: { symbol: SymbolDefinition; ports: ComponentPort[] }) => void; onImportSvg: (file?: File) => void; onConvertSelection: (symbol: SymbolDefinition) => void; readOnly: boolean }) {
  const [tool, setTool] = useState<Tool>('select')
  const [selected, setSelected] = useState<string[]>([])
  const [selectedEdge, setSelectedEdge] = useState<{ shapeId: string; index: number } | null>(null)
  const [selectedVertex, setSelectedVertex] = useState<{ shapeId: string; index: number } | null>(null)
  const [internalGroupId, setInternalGroupId] = useState<string | null>(null)
  const [marquee, setMarquee] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  const [marqueeMode, setMarqueeMode] = useState<'contain' | 'intersect'>('contain')
  const [proportional, setProportional] = useState(true)
  const [preserveCircleRatio, setPreserveCircleRatio] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [grid, setGrid] = useState(true)
  const [polygonSides, setPolygonSides] = useState(6)
  const [shapeToolDefaults, setShapeToolDefaults] = useState<ShapeToolDefaults>(() => ({ circle: { radius: 12, stroke: { ...DEFAULT_GRAPHIC_STROKE } }, ellipse: { radiusX: 16, radiusY: 10, stroke: { ...DEFAULT_GRAPHIC_STROKE } } }))
  const [galleryOpen, setGalleryOpen] = useState(true)
  const [precision, setPrecision] = useState(0.1)
  const [preview, setPreview] = useState<Primitive | null>(null)
  const [draftVertices, setDraftVertices] = useState<number[] | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [history, setHistory] = useState<Snapshot[]>([{ symbol: clone(symbol), ports: clone(revision.ports) }])
  const [historyIndex, setHistoryIndex] = useState(0)
  const pathSubpaths = symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []
  const displayPorts = portsForRepresentation(revision.ports, symbol)
  const selectedGroupId = selected.find((item) => item.startsWith('group:'))?.slice(6)
  const selectedGroup = (symbol.groups ?? []).find((item) => item.id === selectedGroupId)
  const selectedGroupBounds = selectedGroup ? transformedGroupBounds(selectedGroup) : null
  const effectiveStroke = (shape?: Primitive | SvgPathSubpath, type?: 'primitive' | 'path'): GraphicStrokeStyle => {
    const groups = shape && type ? groupPathForChild(symbol, type, shape.id) : []
    return { ...DEFAULT_GRAPHIC_STROKE, ...symbol.defaultStroke, ...groups.reduce<Partial<GraphicStrokeStyle>>((style, group) => ({ ...style, ...group.style }), {}), ...shape?.stroke }
  }
  const saveSymbol = (nextSymbol: SymbolDefinition, ports: ComponentPort[]) => {
    if (readOnly) return
    const next = { symbol: clone(nextSymbol), ports: clone(ports) }
    const nextHistory = [...history.slice(0, historyIndex + 1), next].slice(-101)
    setHistory(nextHistory); setHistoryIndex(nextHistory.length - 1); onChange(next)
  }
  const save = (primitives: Primitive[], ports = revision.ports) => {
    saveSymbol({ ...symbol, primitives: clone(primitives) }, ports)
  }
  const activateShapeTool = (nextTool: 'circle' | 'ellipse') => { setSelected([]); setSelectedEdge(null); setTool(nextTool); setPreserveCircleRatio(nextTool === 'circle') }
  const updateShapeToolDefaults = (nextTool: 'circle' | 'ellipse', patch: Partial<ShapeToolDefaults['circle']> & Partial<ShapeToolDefaults['ellipse']>) => setShapeToolDefaults((current) => ({ ...current, [nextTool]: { ...current[nextTool], ...patch } }))
  const updateShapeToolStroke = (nextTool: 'circle' | 'ellipse', patch: Partial<GraphicStrokeStyle>) => updateShapeToolDefaults(nextTool, { stroke: { ...shapeToolDefaults[nextTool].stroke, ...patch } })
  const localPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null
    if (ctm && typeof svg.createSVGPoint === 'function') {
      const pt = svg.createSVGPoint()
      pt.x = clientX
      pt.y = clientY
      const transformed = pt.matrixTransform(ctm.inverse())
      return { x: transformed.x, y: transformed.y }
    }
    const box = svg.getBoundingClientRect()
    if (!box.width || !box.height) return { x: 0, y: 0 }
    return { x: pan.x + (clientX - box.left) * (symbol.width / zoom) / box.width, y: pan.y + (clientY - box.top) * (symbol.height / zoom) / box.height }
  }
  const point = (event: ReactPointerEvent<SVGSVGElement>) => localPoint(event.clientX, event.clientY)
  const hitScale = () => {
    const box = svgRef.current?.getBoundingClientRect()
    return box && box.width > 0 && box.height > 0
      ? { x: box.width / (symbol.width / zoom), y: box.height / (symbol.height / zoom) }
      : { x: 1, y: 1 }
  }
  const selectVertexForGesture = (shape: Primitive, index: number, event: ReactPointerEvent<SVGSVGElement>, p: { x: number; y: number }) => {
    const geometry = editablePolygon(shape)
    event.preventDefault(); event.stopPropagation()
    setSelected([shape.id]); setSelectedEdge(null); setSelectedVertex({ shapeId: shape.id, index })
    gesture.current = { mode: 'resize', pointerId: event.pointerId, start: p, id: shape.id, handle: index, original: clone(geometry) }
    traceVectorInteraction({ phase: 'selection', tool, target: (event.target as Element).tagName.toLowerCase(), shiftKey: event.shiftKey, objectId: shape.id, vertexIndex: index, operation: 'select-vertex' })
    capture(event)
  }
  const handleShapeDrop = (event: React.DragEvent<SVGSVGElement>) => {
    event.preventDefault()
    if (readOnly) return
    const candidate = event.dataTransfer.getData('application/x-aerocircuit-shape') as Tool
    if (!['line','circle','ellipse','square','rect','triangle','polygon'].includes(candidate)) return
    const center = localPoint(event.clientX, event.clientY), startX = snap(center.x - 12, grid), startY = snap(center.y - 12, grid), endX = startX + 24, endY = startY + 24
    const shape = createDrawnShape(candidate, startX, startY, endX, endY, startX, startY, 24, polygonSides)
    if (candidate === 'circle' || candidate === 'ellipse') shape.stroke = shapeToolDefaults[candidate].stroke
    shape.id = `shape-${crypto.randomUUID()}`
    save([...symbol.primitives, shape]); setSelected([shape.id]); setTool('select')
  }
  const capture = (event: ReactPointerEvent<SVGSVGElement>) => { try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* Synthetic events may not implement pointer capture. */ } }
  const begin = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (readOnly) return
    event.currentTarget.focus()
    const p = point(event)
    const target = event.target as Element
    traceVectorInteraction({ phase: 'pointerdown', tool, target: target.tagName.toLowerCase(), shiftKey: event.shiftKey })
    if (internalGroupId && event.detail > 1) { setInternalGroupId(null); setSelected([`group:${internalGroupId}`]); event.preventDefault(); return }
    if (event.button === 1) { event.preventDefault(); gesture.current = { mode: 'pan', pointerId: event.pointerId, start: p, startClient: { x: event.clientX, y: event.clientY }, originalPan: pan }; capture(event); return }
    // Drawing a line takes precedence over hit targets (ports, handles and transparent edge overlays).
    // This lets a line start on existing geometry without selecting or moving it.
    if (tool === 'line') {
      event.preventDefault(); event.stopPropagation()
      setSelected([]); setSelectedEdge(null); setSelectedVertex(null)
      gesture.current = { mode: 'draw', pointerId: event.pointerId, start: p }
      setPreview({ id: 'preview', type: 'line', points: [p.x, p.y, p.x, p.y] })
      capture(event)
      traceVectorInteraction({ phase: 'operation', tool, target: target.tagName.toLowerCase(), shiftKey: event.shiftKey, operation: 'start-line' })
      return
    }
    const portId = target.closest('[data-port-id]')?.getAttribute('data-port-id')
    if (portId) {
      const key = `port:${portId}`
      event.preventDefault(); event.stopPropagation()
      setSelected((current) => selectionAfterClick(current, key, { toggle: event.ctrlKey || event.metaKey, additive: event.shiftKey }))
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey) { gesture.current = { mode: 'port', pointerId: event.pointerId, start: p, id: portId, originalPorts: clone(displayPorts) }; capture(event) }
      return
    }
    const targetShapeId = target.closest('[data-shape-id]')?.getAttribute('data-shape-id') ?? null
    const scale = hitScale()
    const vertexShape = symbol.primitives.find((item) => item.type === 'polyline' && (item.id === targetShapeId || selected.includes(item.id)))
    const targetVertexIndex = Number(target.closest('[data-vertex-index]')?.getAttribute('data-vertex-index'))
    if ((tool === 'vertices') && !event.shiftKey && vertexShape?.type === 'polyline') {
      const vertexIndex = Number.isInteger(targetVertexIndex) && targetVertexIndex >= 0 && targetVertexIndex < vertexShape.points.length / 2
        ? targetVertexIndex
        : closestVertex(renderedPolygonPoints(vertexShape), p, scale.x, scale.y, 12)
      if (vertexIndex !== null) { selectVertexForGesture(vertexShape, vertexIndex, event, p); return }
    }
    if (event.shiftKey && (tool === 'select' || tool === 'vertices')) {
      const candidates = symbol.primitives.filter((item): item is Primitive & { type: 'polyline' } => item.type === 'polyline' && (item.id === targetShapeId || selected.includes(item.id)))
      let closest: { shape: Primitive & { type: 'polyline' }; index: number; distance: number } | null = null
      for (const shape of candidates) {
        const points = renderedPolygonPoints(shape), segmentIndex = closestSegment(points, Boolean(shape.closed), p, scale.x, scale.y, 12)
        if (segmentIndex === null) continue
        const count = points.length / 2, next = (segmentIndex + 1) % count
        const distance = distanceToSegment(p, { x: points[segmentIndex * 2]!, y: points[segmentIndex * 2 + 1]! }, { x: points[next * 2]!, y: points[next * 2 + 1]! }, scale.x, scale.y)
        if (!closest || distance < closest.distance) closest = { shape, index: segmentIndex, distance }
      }
      if (closest) {
        event.preventDefault(); event.stopPropagation(); setSelected([closest.shape.id]); setSelectedVertex(null); setSelectedEdge({ shapeId: closest.shape.id, index: closest.index })
        traceVectorInteraction({ phase: 'selection', tool, target: target.tagName.toLowerCase(), shiftKey: true, objectId: closest.shape.id, segmentIndex: closest.index, operation: 'select-segment' })
        return
      }
    }
    const edgeElement = target.closest('[data-primitive-edge]')
    if (edgeElement) {
      const shapeId = edgeElement.getAttribute('data-shape-id')!
      setSelected([shapeId]); setSelectedVertex(null); setSelectedEdge(null); event.preventDefault(); event.stopPropagation()
      traceVectorInteraction({ phase: 'selection', tool, target: target.tagName.toLowerCase(), shiftKey: false, objectId: shapeId, operation: 'select-object' })
      if (tool === 'select') { gesture.current = { mode: 'selection-move', pointerId: event.pointerId, start: p, selected: [shapeId], originalSymbol: clone(symbol) }; capture(event) }
      return
    }
    const groupElement = target.closest('[data-group-id]')
    const clickedGroup = groupElement?.getAttribute('data-group-id') ?? null
    if ((tool === 'select' || tool === 'vertices') && clickedGroup && clickedGroup !== internalGroupId) {
      const key = `group:${clickedGroup}`
      const next = event.ctrlKey || event.metaKey ? selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key] : selected.includes(key) ? selected : [key]
      setSelected(next); event.preventDefault(); event.stopPropagation()
      if (next.includes(key)) { gesture.current = { mode: 'selection-move', pointerId: event.pointerId, start: p, selected: next, originalSymbol: clone(symbol) }; capture(event) }
      return
    }
    const pathSegment = target.closest('[data-path-segment]')
    if (pathSegment) {
      const id = pathSegment.getAttribute('data-path-id')!, segmentIndex = Number(pathSegment.getAttribute('data-path-segment'))
      const item = pathSubpaths.find((candidate) => candidate.id === id), nodes = item && linearPathNodes(item.d)
      if (item && nodes?.[segmentIndex + 1]) { event.preventDefault(); event.stopPropagation(); setSelected([`path:${id}`]); gesture.current = { mode: 'path-segment', pointerId: event.pointerId, start: p, id, handle: segmentIndex, originalSubpaths: clone(pathSubpaths), originalNodes: clone(nodes) }; capture(event) }
      return
    }
    const pathNode = target.closest('[data-path-node]')
    if (pathNode) {
      const id = pathNode.getAttribute('data-path-id')!, nodeIndex = Number(pathNode.getAttribute('data-path-node'))
      const item = pathSubpaths.find((candidate) => candidate.id === id)
      const nodes = item && linearPathNodes(item.d)
      if (item && nodes?.[nodeIndex]) { event.preventDefault(); event.stopPropagation(); setSelected([`path:${id}`]); gesture.current = { mode: 'path-node', pointerId: event.pointerId, start: p, id, handle: nodeIndex, originalSubpaths: clone(pathSubpaths), originalNodes: clone(nodes) }; capture(event) }
      return
    }
    if (internalGroupId && clickedGroup === internalGroupId && tool === 'select') { setInternalGroupId(null); setSelected([`group:${internalGroupId}`]); event.preventDefault(); return }
    const handle = target.closest('[data-handle]')
    if (handle) {
      const id = handle.getAttribute('data-shape-id')!; const index = Number(handle.getAttribute('data-handle'))
      const original = symbol.primitives.find((item) => item.id === id)
      if (original) { const vertexIndex = handle.getAttribute('data-vertex-index'); const geometry = vertexIndex === null ? original : editablePolygon(original); event.preventDefault(); event.stopPropagation(); setSelected([id]); setSelectedEdge(null); setSelectedVertex(vertexIndex === null ? null : { shapeId: id, index: Number(vertexIndex) }); gesture.current = { mode: 'resize', pointerId: event.pointerId, start: p, id, handle: index, original: clone(geometry) }; capture(event) }
      return
    }
    const groupHandle = (event.target as Element).closest('[data-group-handle]')
    if (groupHandle && selectedGroup) {
      event.preventDefault(); event.stopPropagation()
      gesture.current = { mode: 'group-resize', pointerId: event.pointerId, start: p, id: selectedGroup.id, handle: Number(groupHandle.getAttribute('data-group-handle')), originalSymbol: clone(symbol) }; capture(event); return
    }
    const pathId = target.closest('[data-path-subpath]')?.getAttribute('data-path-subpath')
    if ((tool === 'select' || tool === 'vertices') && pathId) {
      const parentGroups = groupPathForChild(symbol, 'path', pathId)
      const topGroup = parentGroups.find((item) => item.id === internalGroupId)
      const immediateGroup = parentGroups[parentGroups.length - 1]
      if (immediateGroup && immediateGroup.id !== internalGroupId) {
        const key = `group:${immediateGroup.id}`; setSelected([key]); event.preventDefault()
        gesture.current = { mode: 'selection-move', pointerId: event.pointerId, start: p, selected: [key], originalSymbol: clone(symbol) }; capture(event); return
      }
      if (topGroup?.id === internalGroupId) { /* La geometría hija queda habilitada para edición directa. */ }
      const selectedId = `path:${pathId}`
      const next = event.ctrlKey || event.metaKey ? selected.includes(selectedId) ? selected.filter((item) => item !== selectedId) : [...selected, selectedId] : selected.includes(selectedId) ? selected : [selectedId]
      setSelected(next)
      if (next.includes(selectedId)) { gesture.current = { mode: 'selection-move', pointerId: event.pointerId, start: p, selected: next, originalSymbol: clone(symbol) }; capture(event) }
      event.preventDefault(); return
    }
    const id = targetShapeId
    if ((tool === 'select' || tool === 'vertices') && id === '__base-path') { setSelected(['__base-path']); event.preventDefault(); return }
    if ((tool === 'select' || tool === 'vertices') && id) {
      const parentGroups = groupPathForChild(symbol, 'primitive', id)
      const immediateGroup = parentGroups[parentGroups.length - 1]
      if (immediateGroup && immediateGroup.id !== internalGroupId) {
        const key = `group:${immediateGroup.id}`; setSelected([key]); event.preventDefault()
        gesture.current = { mode: 'group-move', pointerId: event.pointerId, start: p, id: immediateGroup.id, originalSymbol: clone(symbol) }; capture(event); return
      }
      const additive = event.ctrlKey || event.metaKey || event.shiftKey
      const next = additive ? selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id] : selected.includes(id) ? selected : [id]
      setSelected(next); setSelectedEdge(null); setSelectedVertex(null)
      const clickedShape = symbol.primitives.find((item) => item.id === id)
      if (clickedShape?.type === 'circle') setPreserveCircleRatio(!clickedShape.ellipse)
      traceVectorInteraction({ phase: 'selection', tool, target: target.tagName.toLowerCase(), shiftKey: event.shiftKey, objectId: id, operation: 'select-object' })
      if (next.includes(id) && tool === 'select') { gesture.current = { mode: 'selection-move', pointerId: event.pointerId, start: p, selected: next, originalSymbol: clone(symbol) }; capture(event) }
      event.preventDefault(); return
    }
    if (tool === 'select') { setSelected([]); setSelectedEdge(null); setSelectedVertex(null); gesture.current = { mode: 'marquee', pointerId: event.pointerId, start: p, selected: event.ctrlKey || event.metaKey || event.shiftKey ? selected : [] }; capture(event); return }
    if (tool === 'terminal') {
      const nextId = `P${revision.ports.reduce((max, port) => Math.max(max, Number(port.id.match(/^P(\d+)$/)?.[1] ?? 0)), 0) + 1}`
      const terminal: ComponentPort = { id: nextId, name: nextId, label: nextId, x: snap(p.x, grid), y: snap(p.y, grid), domain: revision.domains[0] ?? 'electrical_power', interfaceId: 'unassigned', role: 'unassigned', direction: 'passive', causality: 'unknown', referenceConvention: { positiveFlow: null, positiveEffort: null }, variables: [], constraints: {}, multiplicity: { min: 0, max: null }, validation: 'not_validated' }
      save(symbol.primitives, [...revision.ports, terminal]); setSelected([`port:${nextId}`]); return
    }
    if (tool === 'polyline') { const next = [...(draftVertices ?? []), snap(p.x, grid), snap(p.y, grid)]; setDraftVertices(next); setPreview({ id: 'preview', type: 'polyline', points: next }); return }
    if (tool === 'rect' || tool === 'square' || tool === 'circle' || tool === 'ellipse' || tool === 'triangle' || tool === 'polygon' || tool === 'bezier') {
      gesture.current = { mode: 'draw', pointerId: event.pointerId, start: p }; capture(event)
      if (tool === 'circle') { const diameter = shapeToolDefaults.circle.radius * 2; setPreview({ ...createDrawnShape('circle', p.x - shapeToolDefaults.circle.radius, p.y - shapeToolDefaults.circle.radius, p.x + shapeToolDefaults.circle.radius, p.y + shapeToolDefaults.circle.radius, p.x - shapeToolDefaults.circle.radius, p.y - shapeToolDefaults.circle.radius, diameter), stroke: shapeToolDefaults.circle.stroke }) }
      else if (tool === 'ellipse') { const { radiusX, radiusY } = shapeToolDefaults.ellipse; setPreview({ ...createDrawnShape('ellipse', p.x - radiusX, p.y - radiusY, p.x + radiusX, p.y + radiusY, p.x - radiusX, p.y - radiusY, radiusX * 2), stroke: shapeToolDefaults.ellipse.stroke }) }
      else setPreview({ id: 'preview', type: 'polyline', points: [p.x, p.y, p.x, p.y] })
    }
  }
  const move = (event: ReactPointerEvent<SVGSVGElement>) => {
    const active = gesture.current
    if (!active || active.pointerId !== event.pointerId) { if (tool === 'polyline' && draftVertices) { const p = point(event); setPreview({ id: 'preview', type: 'polyline', points: [...draftVertices, snap(p.x, grid), snap(p.y, grid)] }) }; return }
    traceVectorInteraction({ phase: 'pointermove', tool, target: (event.target as Element).tagName.toLowerCase(), shiftKey: event.shiftKey, objectId: active.id, vertexIndex: active.mode === 'resize' && active.original?.type === 'polyline' ? active.handle : undefined, operation: active.mode === 'resize' && active.original?.type === 'polyline' ? 'move-vertex' : active.mode })
    const p = point(event); const dx = p.x - active.start.x; const dy = p.y - active.start.y
    if (active.mode === 'pan' && active.startClient && active.originalPan) {
      const rect = event.currentTarget.getBoundingClientRect()
      if (rect.width && rect.height) setPan({ x: active.originalPan.x - (event.clientX - active.startClient.x) * (symbol.width / zoom) / rect.width, y: active.originalPan.y - (event.clientY - active.startClient.y) * (symbol.height / zoom) / rect.height })
    } else if (active.mode === 'marquee') {
      setMarquee({ x: Math.min(active.start.x, p.x), y: Math.min(active.start.y, p.y), width: Math.abs(p.x - active.start.x), height: Math.abs(p.y - active.start.y) })
    } else if (active.mode === 'group-move' && active.id && active.originalSymbol) {
      onChange({ symbol: moveGraphicSelection(active.originalSymbol, [`group:${active.id}`], snap(dx, grid), snap(dy, grid)), ports: revision.ports })
    } else if (active.mode === 'group-resize' && active.id && active.originalSymbol) {
      const group = active.originalSymbol.groups?.find((item) => item.id === active.id)
      if (group) {
        const width = Math.max(1, active.handle === 0 ? group.bounds.width + dx : group.bounds.width - dx)
        const height = Math.max(1, active.handle === 0 ? group.bounds.height + dy : group.bounds.height - dy)
        const resized = resizeGraphicGroup(active.originalSymbol, active.id, width, height, proportional)
        onChange({ symbol: { ...resized, groups: resized.groups?.map((item) => item.id === active.id ? { ...item, transform: { ...item.transform, x: group.transform.x, y: group.transform.y } } : item) }, ports: revision.ports })
      }
    } else if (active.mode === 'selection-resize' && active.originalSymbol && active.originalBounds && active.selected) {
      const b = active.originalBounds
      const handle = active.handle ?? 3
      const anchorX = handle % 2 === 0 ? b.x + b.width : b.x
      const anchorY = handle < 2 ? b.y + b.height : b.y
      const newW = Math.max(1, handle % 2 === 0 ? anchorX - p.x : p.x - anchorX)
      const newH = Math.max(1, handle < 2 ? anchorY - p.y : p.y - anchorY)
      const sx = b.width > 0 ? newW / b.width : 1
      const sy = b.height > 0 ? newH / b.height : 1
      const scale = event.shiftKey ? Math.min(sx, sy) : null
      const finalSx = scale ?? sx
      const finalSy = scale ?? sy
      const sel = new Set(active.selected)
      const nextPrimitives = active.originalSymbol.primitives.map((prim) => {
        if (!sel.has(prim.id)) return prim
        const nextPts = prim.points.map((v, idx) => (idx % 2 === 0 ? anchorX + (v - anchorX) * finalSx : anchorY + (v - anchorY) * finalSy))
        return { ...clone(prim), points: nextPts }
      })
      const nextSubpaths = (active.originalSymbol.pathSubpaths ?? splitSvgSubpaths(active.originalSymbol.path) ?? []).map((sp) => {
        if (!sel.has(`path:${sp.id}`)) return sp
        return { ...sp, transform: `translate(${anchorX} ${anchorY}) scale(${finalSx} ${finalSy}) translate(${-anchorX} ${-anchorY})` }
      })
      onChange({ symbol: { ...active.originalSymbol, primitives: nextPrimitives, pathSubpaths: nextSubpaths }, ports: revision.ports })
    } else if (active.mode === 'draw') {
      const x = tool === 'line' ? active.start.x : snap(active.start.x, grid), y = tool === 'line' ? active.start.y : snap(active.start.y, grid), ex = tool === 'line' ? p.x : snap(p.x, grid), ey = tool === 'line' ? p.y : snap(p.y, grid)
      const width = ex - x, height = ey - y, left = Math.min(x, ex), top = Math.min(y, ey), side = Math.max(Math.abs(width), Math.abs(height))
      const shape = createDrawnShape(tool, x, y, ex, ey, left, top, side, polygonSides)
      if (tool === 'circle' || tool === 'ellipse') shape.stroke = shapeToolDefaults[tool].stroke
      setPreview(shape)
    } else if ((active.mode === 'move' && active.originals) || active.mode === 'selection-move') {
      if (active.mode === 'selection-move' && active.originalSymbol && active.selected) onChange({ symbol: moveGraphicSelection(active.originalSymbol, active.selected, snap(dx, grid), snap(dy, grid)), ports: revision.ports })
      else if (active.originals) {
      const originals = new Map(active.originals.map((item) => [item.id, item]))
      onChange({ symbol: { ...symbol, primitives: symbol.primitives.map((item) => { const original = originals.get(item.id); if (!original) return item; const shiftCount = ['line', 'polyline'].includes(original.type) ? original.points.length : 2; return { ...clone(original), points: original.points.map((value, i) => i < shiftCount ? snap(value + (i % 2 === 0 ? dx : dy), grid) : value) } }) }, ports: revision.ports })
      }
    } else if (active.mode === 'resize' && active.original) {
      const original = active.original; const pts = [...original.points]; const x = snap(p.x, grid), y = snap(p.y, grid)
      if (original.type === 'line' || original.type === 'polyline') { const offset = original.type === 'line' ? active.handle === 0 ? 0 : pts.length - 2 : active.handle! * 2; pts[offset] = x; pts[offset + 1] = y }
      else if (original.type === 'circle' && !original.ellipse) { const cx = pts[0]! + pts[2]! / 2, cy = pts[1]! + pts[2]! / 2; const d = Math.max(2, Math.hypot(x - cx, y - cy) * 2); pts[0] = cx - d / 2; pts[1] = cy - d / 2; pts[2] = d }
      else { const bx = pts[0]!, by = pts[1]!, ex = bx + pts[2]!, ey = by + pts[3]!; const nx = active.handle === 0 ? x : bx, ny = active.handle === 0 ? y : by, fx = active.handle === 0 ? ex : x, fy = active.handle === 0 ? ey : y; pts.splice(0, 4, Math.min(nx, fx), Math.min(ny, fy), Math.abs(fx - nx), Math.abs(fy - ny)) }
      const nextSymbol = { ...symbol, primitives: symbol.primitives.map((item) => item.id === original.id ? { ...original, points: pts } : item) }
      if (original.type === 'polyline') active.pendingSymbol = clone(nextSymbol)
      onChange({ symbol: nextSymbol, ports: revision.ports })
    } else if (active.mode === 'port' && active.id && active.originalPorts) {
      onChange({ symbol: { ...symbol, portPositions: { ...symbol.portPositions, [active.id]: { x: snap(p.x, grid), y: snap(p.y, grid) } } }, ports: revision.ports })
    } else if (active.mode === 'path-move' && active.id && active.originalSubpaths) {
      const dx = snap(p.x - active.start.x, grid), dy = snap(p.y - active.start.y, grid)
      onChange({ symbol: { ...symbol, pathSubpaths: active.originalSubpaths.map((item) => item.id === active.id ? { ...item, offsetX: item.offsetX + dx, offsetY: item.offsetY + dy } : item) }, ports: revision.ports })
    } else if (active.mode === 'path-node' && active.id && active.originalSubpaths && active.originalNodes && active.handle !== undefined) {
      const originalPath = active.originalSubpaths.find((item) => item.id === active.id)
      const nodes = clone(active.originalNodes); nodes[active.handle] = { x: snap(p.x - (originalPath?.offsetX ?? 0), grid), y: snap(p.y - (originalPath?.offsetY ?? 0), grid) }
      onChange({ symbol: { ...symbol, pathSubpaths: active.originalSubpaths.map((item) => item.id === active.id ? { ...item, d: serializeLinearPathNodes(nodes) } : item) }, ports: revision.ports })
    } else if (active.mode === 'path-segment' && active.id && active.originalSubpaths && active.originalNodes && active.handle !== undefined) {
      const dx = snap(p.x - active.start.x, grid), dy = snap(p.y - active.start.y, grid), nodes = clone(active.originalNodes)
      for (const index of [active.handle, active.handle + 1]) nodes[index] = { x: nodes[index]!.x + dx, y: nodes[index]!.y + dy }
      onChange({ symbol: { ...symbol, pathSubpaths: active.originalSubpaths.map((item) => item.id === active.id ? { ...item, d: serializeLinearPathNodes(nodes) } : item) }, ports: revision.ports })
    }
  }
  const end = (event: ReactPointerEvent<SVGSVGElement>) => {
    const active = gesture.current
    if (!active || active.pointerId !== event.pointerId) return
    traceVectorInteraction({ phase: 'pointerup', tool, target: (event.target as Element).tagName.toLowerCase(), shiftKey: event.shiftKey, objectId: active.id, vertexIndex: active.mode === 'resize' && active.original?.type === 'polyline' ? active.handle : undefined, operation: active.mode })
    gesture.current = null
    if (active.mode === 'draw' && preview) { const finalPreview = tool === 'line' ? { ...preview, points: [active.start.x, active.start.y, point(event).x, point(event).y] } : preview; const points = finalPreview.points.map((value) => Math.round(value * 100) / 100), bounds = shapeBounds(finalPreview); if (points.length < (finalPreview.type === 'circle' ? 3 : 4) || (finalPreview.type === 'line' ? Math.hypot(points[2]! - points[0]!, points[3]! - points[1]!) < 0.01 : Math.max(...points.map(Math.abs)) < 2) || (finalPreview.type === 'circle' && (bounds.width < 1 || bounds.height < 1))) { setPreview(null); return }; const shape = { ...finalPreview, id: `shape-${crypto.randomUUID()}`, points }; save([...symbol.primitives, shape]); setSelected([shape.id]); if (tool === 'polygon') setTool('select') }
    else if (active.mode === 'resize' && active.original?.type === 'polyline') {
      const endPoint = point(event), moved = Math.hypot(endPoint.x - active.start.x, endPoint.y - active.start.y) > 0.001
      if (active.pendingSymbol || moved) {
        const geometry = active.original, points = [...geometry.points], vertexIndex = active.handle!
        points[vertexIndex * 2] = snap(endPoint.x, grid); points[vertexIndex * 2 + 1] = snap(endPoint.y, grid)
        const base = active.pendingSymbol ?? symbol
        const nextSymbol = { ...base, primitives: base.primitives.map((item) => item.id === geometry.id ? { ...geometry, points } : item) }
        saveSymbol(nextSymbol, revision.ports)
        traceVectorInteraction({ phase: 'operation', tool, target: (event.target as Element).tagName.toLowerCase(), shiftKey: event.shiftKey, objectId: geometry.id, vertexIndex, operation: 'commit-vertex-position' })
      }
    }
    else if (active.mode === 'move' || active.mode === 'resize') save(symbol.primitives, revision.ports)
    else if (active.mode === 'port') saveSymbol(symbol, revision.ports)
    else if (active.mode === 'path-move' || active.mode === 'path-node' || active.mode === 'path-segment') saveSymbol(symbol, revision.ports)
    else if (active.mode === 'group-move' || active.mode === 'group-resize' || active.mode === 'selection-move' || active.mode === 'selection-resize') saveSymbol(symbol, revision.ports)
    else if (active.mode === 'marquee') {
      const endPoint = point(event)
      const box = { x: Math.min(active.start.x, endPoint.x), y: Math.min(active.start.y, endPoint.y), width: Math.abs(endPoint.x - active.start.x), height: Math.abs(endPoint.y - active.start.y) }
      if (box.width > 0 || box.height > 0) {
        const ids = graphicSelectionIds(symbol).filter((id) => {
          let bounds: { x: number; y: number; width: number; height: number } | null = null
          if (id.startsWith('group:')) { const group = symbol.groups?.find((item) => item.id === id.slice(6)); if (group) bounds = transformedGroupBounds(group) }
          else if (id.startsWith('path:')) bounds = graphicBounds(symbol, 'path', id.slice(5))
          else bounds = graphicBounds(symbol, 'primitive', id)
          return bounds !== null && (marqueeMode === 'contain' ? boundsContained(bounds, box) : boundsIntersect(bounds, box))
        })
        setSelected([...new Set([...(active.selected ?? []), ...ids])])
      }
      setMarquee(null)
    }
    setPreview(null)
  }
  const undo = () => { if (historyIndex <= 0) return; const nextIndex = historyIndex - 1; setHistoryIndex(nextIndex); const item = history[nextIndex]!; onChange({ symbol: clone(item.symbol), ports: clone(item.ports) }) }
  const redo = () => { if (historyIndex >= history.length - 1) return; const nextIndex = historyIndex + 1; setHistoryIndex(nextIndex); const item = history[nextIndex]!; onChange({ symbol: clone(item.symbol), ports: clone(item.ports) }) }
  const remove = () => { if (readOnly || selected.length === 0) return; if (selectedVertex) { removeSelectedVertex(); return }; if (selectedEdge) { removeSelectedSide(); return }; saveSymbol(removeGraphicSelection(symbol, selected), revision.ports); setSelected([]); setSelectedEdge(null); setSelectedVertex(null) }
  const paste = (offset = 0) => { if (readOnly) return; const clipboard = readVectorClipboard(); if (!clipboard) return; const result = pasteGraphicClipboard(symbol, clipboard, offset); saveSymbol(result.symbol, revision.ports); setSelected(result.selectedIds) }
  const copy = () => { const clipboard = copyGraphicSelection(symbol, selected); if (clipboard) writeVectorClipboard(clipboard) }
  const cut = () => { if (readOnly || selected.length === 0) return; copy(); const clipboard = readVectorClipboard(); if (!clipboard) return; saveSymbol(removeGraphicSelection(symbol, selected), revision.ports); setSelected([]) }
  const duplicate = () => { if (readOnly) return; const clipboard = copyGraphicSelection(symbol, selected, false); if (!clipboard) return; const result = pasteGraphicClipboard(symbol, clipboard, 5); saveSymbol(result.symbol, revision.ports); setSelected(result.selectedIds) }
  const selectedShape = symbol.primitives.find((item) => selected.includes(item.id))
  const selectedPath = pathSubpaths.find((item) => selected.includes(`path:${item.id}`))
  const selectedPorts = displayPorts.filter((item) => selected.includes(`port:${item.id}`))
  const selectedPort = selectedPorts.length === 1 ? selectedPorts[0] : undefined
  const moveSelection = (dx: number, dy: number) => {
    if (selected.some((id) => id.startsWith('group:') || id.startsWith('path:') || symbol.primitives.some((item) => item.id === id))) saveSymbol(moveGraphicSelection(symbol, selected, dx, dy), revision.ports)
    else if (selectedPort) saveSymbol({ ...symbol, portPositions: { ...symbol.portPositions, [selectedPort.id]: { x: selectedPort.x + dx, y: selectedPort.y + dy } } }, revision.ports)
  }
  const groupSelection = () => {
    if (readOnly || selected.length < 2 || selected.some((item) => item.startsWith('port:') || item === '__base-path')) return
    const id = `group-${crypto.randomUUID()}`
    saveSymbol(groupGraphicSelection(symbol, selected, id, `Grupo ${(symbol.groups?.length ?? 0) + 1}`), revision.ports); setSelected([`group:${id}`])
  }
  const ungroupSelection = () => {
    if (readOnly || !selectedGroupId) return
    const group = symbol.groups?.find((item) => item.id === selectedGroupId)
    saveSymbol(ungroupGraphic(symbol, selectedGroupId), revision.ports)
    setSelected(group?.children.map((child) => child.type === 'primitive' ? child.id : child.type === 'path' ? `path:${child.id}` : `group:${child.id}`) ?? [])
  }
  const onCanvasKeyDown = (event: React.KeyboardEvent<SVGSVGElement>) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement).tagName)) return
    if (event.key === 'Delete' && !event.ctrlKey && !event.metaKey) { event.preventDefault(); remove(); return }
    if (event.key === 'Enter' && draftVertices && draftVertices.length >= 4) { event.preventDefault(); const shape = { id: `shape-${crypto.randomUUID()}`, type: 'polyline' as const, points: draftVertices }; save([...symbol.primitives, shape]); setSelected([shape.id]); setDraftVertices(null); setPreview(null); return }
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase()
      if (key === 'a') { event.preventDefault(); setSelected(graphicSelectionIds(symbol)); return }
      if (key === 'g' && !event.shiftKey) { event.preventDefault(); groupSelection(); return }
      if (key === 'g' && event.shiftKey) { event.preventDefault(); ungroupSelection(); return }
      if (key === 'c') { event.preventDefault(); copy(); return }
      if (key === 'x') { event.preventDefault(); cut(); return }
      if (key === 'v') { event.preventDefault(); paste(); return }
      if (key === 'd') { event.preventDefault(); duplicate(); return }
      if (key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return }
      if (key === 'y') { event.preventDefault(); redo(); return }
    }
    const delta = { ArrowLeft: [-precision, 0], ArrowRight: [precision, 0], ArrowUp: [0, -precision], ArrowDown: [0, precision] }[event.key]
    if (delta) { event.preventDefault(); moveSelection(delta[0]!, delta[1]!) }
    if (event.key === 'Escape') { if (draftVertices) { setDraftVertices(null); setPreview(null) } else if (internalGroupId) { setInternalGroupId(null); setSelected([`group:${internalGroupId}`]) } else setSelected([]) }
  }
  const setCoordinate = (axis: 'x' | 'y', value: number) => {
    const bounds = selectedGroupBounds ?? (selectedShape ? shapeBounds(selectedShape) : selectedPort ? { x: selectedPort.x, y: selectedPort.y } : selectedPath ? { x: selectedPath.offsetX, y: selectedPath.offsetY } : null)
    if (bounds && Number.isFinite(value)) moveSelection(axis === 'x' ? value - bounds.x : 0, axis === 'y' ? value - bounds.y : 0)
  }
  const selectedGraphicIds = selected.filter((id) => id !== '__base-path' && !id.startsWith('port:'))
  const styleState = graphicSelectionStyle(symbol, selectedGraphicIds, { ...DEFAULT_GRAPHIC_STROKE, ...symbol.defaultStroke })
  const selectedPolygonPoints = selectedShape?.type === 'polyline' ? renderedPolygonPoints(selectedShape) : []
  const selectedVertexPoint = selectedVertex && selectedVertex.shapeId === selectedShape?.id && selectedShape?.type === 'polyline' ? { x: selectedPolygonPoints[selectedVertex.index * 2]!, y: selectedPolygonPoints[selectedVertex.index * 2 + 1]! } : null
  const selectedSegment = selectedEdge && selectedEdge.shapeId === selectedShape?.id && selectedShape?.type === 'polyline' ? (() => { const count = selectedPolygonPoints.length / 2, index = selectedEdge.index, next = (index + 1) % count; if (index < 0 || index >= (selectedShape.closed ? count : count - 1)) return null; const x1 = selectedPolygonPoints[index * 2]!, y1 = selectedPolygonPoints[index * 2 + 1]!, x2 = selectedPolygonPoints[next * 2]!, y2 = selectedPolygonPoints[next * 2 + 1]!, dx = x2 - x1, dy = y2 - y1; return { x1, y1, x2, y2, length: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) * 180 / Math.PI } })() : null
  const selectedHandlePoints: Array<[number, number]> = selectedShape?.type === 'line' ? [[selectedShape.points[0]!, selectedShape.points[1]!], [selectedShape.points[2]!, selectedShape.points[3]!]] : selectedShape?.type === 'polyline' && tool === 'vertices' ? Array.from({ length: selectedPolygonPoints.length / 2 }, (_, index) => [selectedPolygonPoints[index * 2]!, selectedPolygonPoints[index * 2 + 1]!] as [number, number]) : selectedShape?.type === 'circle' && !selectedShape.ellipse ? [[selectedShape.points[0]! + selectedShape.points[2]!, selectedShape.points[1]! + selectedShape.points[2]! / 2]] : selectedShape?.type === 'circle' ? [[selectedShape.points[0]!, selectedShape.points[1]!], [selectedShape.points[0]! + selectedShape.points[2]!, selectedShape.points[1]! + (selectedShape.ellipse ? selectedShape.points[3]! : selectedShape.points[2]!)]] : selectedShape?.type === 'rect' ? [[selectedShape.points[0]!, selectedShape.points[1]!], [selectedShape.points[0]! + selectedShape.points[2]!, selectedShape.points[1]! + selectedShape.points[3]!]] : []
  const selectionKind = selectedVertexPoint ? 'vertex' : selectedSegment ? 'segment' : selectedShape || selectedGroup ? 'object' : 'none'
  const renderScale = { x: 4 * zoom, y: 4 * zoom }, vertexHitWidth = 18 / renderScale.x, vertexHitHeight = 18 / renderScale.y, vertexMarkerWidth = 8 / renderScale.x, vertexMarkerHeight = 8 / renderScale.y
  const removeVertexDisabled = !selectedVertex || selectedVertex.shapeId !== selectedShape?.id || selectedShape?.type !== 'polyline' || (selectedShape.closed ? selectedShape.points.length / 2 <= 3 : selectedShape.points.length / 2 <= 2)
  const setStroke = (patch: Partial<GraphicStrokeStyle>) => { if (selectedGraphicIds.length) saveSymbol(applyGraphicSelectionStyle(symbol, selectedGraphicIds, patch), revision.ports) }
  const removeSelectedSide = () => {
    if (!selectedEdge || selectedEdge.shapeId !== selectedShape?.id || selectedShape.type !== 'polyline') return
    const geometry = editablePolygon(selectedShape), points = geometry.points, index = selectedEdge.index, vertices = Array.from({ length: points.length / 2 }, (_, i) => points.slice(i * 2, i * 2 + 2)), replacements: Primitive[] = []
    if (selectedShape.closed) {
      const ordered = [...vertices.slice(index + 1), ...vertices.slice(0, index + 1)].flat()
      replacements.push({ ...geometry, points: ordered, closed: false })
    } else {
      const left = points.slice(0, (index + 1) * 2), right = points.slice((index + 1) * 2)
      if (left.length >= 2) replacements.push({ ...geometry, points: left, closed: false })
      if (right.length >= 2) replacements.push({ ...geometry, id: replacements.length ? `shape-${crypto.randomUUID()}` : geometry.id, points: right, closed: false })
    }
    saveSymbol({ ...symbol, primitives: [...symbol.primitives.filter((item) => item.id !== selectedShape.id), ...replacements] }, revision.ports); setSelected([selectedShape.id]); setSelectedEdge(null); setSelectedVertex(null)
  }
  const removeSelectedVertex = () => {
    if (!selectedVertex || selectedVertex.shapeId !== selectedShape?.id || selectedShape.type !== 'polyline') return
    const geometry = editablePolygon(selectedShape), count = geometry.points.length / 2
    if (geometry.closed ? count <= 3 : count <= 2) return
    const points = [...geometry.points]; points.splice(selectedVertex.index * 2, 2)
    saveSymbol({ ...symbol, primitives: symbol.primitives.map((item) => item.id === geometry.id ? { ...geometry, points } : item) }, revision.ports); setSelected([geometry.id]); setSelectedVertex(null); setSelectedEdge(null)
  }
  const setSelectedVertexCoordinate = (axis: 'x' | 'y', value: number) => {
    if (!selectedVertex || selectedVertex.shapeId !== selectedShape?.id || selectedShape.type !== 'polyline' || !Number.isFinite(value)) return
    const geometry = editablePolygon(selectedShape), points = [...geometry.points], coordinateIndex = selectedVertex.index * 2 + (axis === 'y' ? 1 : 0)
    points[coordinateIndex] = value
    saveSymbol({ ...symbol, primitives: symbol.primitives.map((item) => item.id === geometry.id ? { ...geometry, points } : item) }, revision.ports)
  }
  const addVertexToSelectedSide = () => {
    if (!selectedEdge || selectedEdge.shapeId !== selectedShape?.id || selectedShape.type !== 'polyline') return
    const geometry = editablePolygon(selectedShape), count = geometry.points.length / 2, index = selectedEdge.index, next = (index + 1) % count
    const midpoint = [(geometry.points[index * 2]! + geometry.points[next * 2]!) / 2, (geometry.points[index * 2 + 1]! + geometry.points[next * 2 + 1]!) / 2]
    const points = [...geometry.points]; points.splice((index + 1) * 2, 0, ...midpoint)
    saveSymbol({ ...symbol, primitives: symbol.primitives.map((item) => item.id === geometry.id ? { ...geometry, points } : item) }, revision.ports); setSelected([geometry.id]); setSelectedVertex({ shapeId: geometry.id, index: index + 1 }); setSelectedEdge(null)
  }
  const closeSelectedRoute = () => {
    if (readOnly || selectedShape?.type !== 'polyline' || selectedShape.closed || selectedShape.points.length < 6) return
    const geometry = editablePolygon(selectedShape)
    saveSymbol({ ...symbol, primitives: symbol.primitives.map((item) => item.id === geometry.id ? { ...geometry, closed: true } : item) }, revision.ports); setSelected([geometry.id]); setSelectedEdge(null); setSelectedVertex(null)
  }
  const exportSvg = () => {
    const source = svgRef.current
    if (!source) return
    const copy = source.cloneNode(true) as SVGSVGElement
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('viewBox', `0 0 ${symbol.width} ${symbol.height}`); copy.setAttribute('width', String(symbol.width)); copy.setAttribute('height', String(symbol.height)); copy.removeAttribute('class'); copy.removeAttribute('style')
    copy.querySelectorAll('[data-canvas-grid],[data-vector-preview],[data-port-id],[data-shape-id][data-handle],[data-path-node],[data-path-segment],[data-primitive-edge],[data-group-handle],[data-marquee]').forEach((node) => node.remove())
    for (const shape of symbol.primitives) { const element = [...copy.querySelectorAll('[data-shape-id]')].find((node) => node.getAttribute('data-shape-id') === shape.id); if (!element) continue; const style = effectiveStroke(shape, 'primitive'); element.setAttribute('stroke', style.color); element.setAttribute('fill', shape.type === 'text' ? style.color : shape.type === 'circle' || (shape.type === 'polyline' && shape.closed) ? style.fill ?? 'none' : 'none'); element.removeAttribute('filter') }
    for (const path of pathSubpaths) { const element = [...copy.querySelectorAll('[data-path-subpath]')].find((node) => node.getAttribute('data-path-subpath') === path.id); if (element) { element.setAttribute('stroke', effectiveStroke(path, 'path').color); element.removeAttribute('filter') } }
    const blob = new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' }), url = URL.createObjectURL(blob), anchor = document.createElement('a')
    anchor.href = url; anchor.download = `${revision.code || 'simbolo'}.svg`; anchor.click(); URL.revokeObjectURL(url)
  }
  const convertShapeToEditableRoute = () => {
    if (!selectedShape || !['rect', 'circle'].includes(selectedShape.type)) return
    const [x, y, width, height] = selectedShape.points
    const points = selectedShape.type === 'rect'
      ? [x!, y!, x! + width!, y!, x! + width!, y! + height!, x!, y! + height!]
      : Array.from({ length: 24 }, (_, index) => { const angle = index * Math.PI / 12; return [x! + width! / 2 + Math.cos(angle) * width! / 2, y! + (selectedShape.ellipse ? height! : width!) / 2 + Math.sin(angle) * (selectedShape.ellipse ? height! : width!) / 2] }).flat()
    saveSymbol({ ...symbol, primitives: symbol.primitives.map((item) => item.id === selectedShape.id ? { ...item, type: 'polyline' as const, points, closed: true } : item) }, revision.ports)
  }
  const resizeSelectedPrimitive = (axis: 'width' | 'height', value: number) => {
    if (!selectedShape || !Number.isFinite(value) || value <= 0) return
    const bounds = shapeBounds(selectedShape), dimension = axis === 'width' ? bounds.width : bounds.height
    if (!dimension) return
    const points = [...selectedShape.points]
    let ellipse = selectedShape.ellipse
    if (selectedShape.type === 'circle' && preserveCircleRatio) {
      if (selectedShape.ellipse) {
        const currentWidth = selectedShape.points[2]!, currentHeight = selectedShape.points[3]!
        const nextWidth = axis === 'width' ? value : value * currentWidth / currentHeight
        const nextHeight = axis === 'height' ? value : value * currentHeight / currentWidth
        points[0] = selectedShape.points[0]! + (currentWidth - nextWidth) / 2
        points[1] = selectedShape.points[1]! + (currentHeight - nextHeight) / 2
        points[2] = nextWidth; points[3] = nextHeight
      } else {
        const diameter = value, current = selectedShape.points[2]!
        points[0] = selectedShape.points[0]! + (current - diameter) / 2
        points[1] = selectedShape.points[1]! + (current - diameter) / 2
        points[2] = diameter
      }
    } else if (selectedShape.type === 'circle') {
      const currentWidth = selectedShape.ellipse ? selectedShape.points[2]! : selectedShape.points[2]!
      const currentHeight = selectedShape.ellipse ? selectedShape.points[3]! : selectedShape.points[2]!
      points[0] = selectedShape.points[0]!; points[1] = selectedShape.points[1]!
      const nextWidth = axis === 'width' ? value : currentWidth
      const nextHeight = axis === 'height' ? value : currentHeight
      if (Math.abs(nextWidth - nextHeight) < 0.0001) { points.splice(0, 4, points[0]!, points[1]!, nextWidth); ellipse = false }
      else { points[2] = nextWidth; points[3] = nextHeight; ellipse = true }
    }
    else if (selectedShape.type === 'rect') points[axis === 'width' ? 2 : 3] = value
    else if (selectedShape.type === 'line' || selectedShape.type === 'polyline') for (let index = axis === 'width' ? 0 : 1; index < points.length; index += 2) points[index] = (points[index]! - (axis === 'width' ? bounds.x : bounds.y)) * value / dimension + (axis === 'width' ? bounds.x : bounds.y)
    saveSymbol({ ...symbol, primitives: symbol.primitives.map((item) => item.id === selectedShape.id ? { ...item, points, ellipse } : item) }, revision.ports)
  }
  const updateRegularPolygonSides = (sides: number) => {
    if (selectedShape?.type !== 'polyline' || !selectedShape.regularPolygon || !Number.isInteger(sides) || sides < 3 || sides > 64) return
    const bounds = shapeBounds(selectedShape), x = bounds.x, y = bounds.y, ex = x + bounds.width, ey = y + bounds.height
    const updated = createDrawnShape('polygon', x, y, ex, ey, x, y, Math.max(bounds.width, bounds.height), sides)
    saveSymbol({ ...symbol, primitives: symbol.primitives.map((item) => item.id === selectedShape.id ? { ...item, points: updated.points, regularPolygon: updated.regularPolygon } : item) }, revision.ports)
  }
  const selectedBounds = selectedGroupBounds ?? (selectedShape ? shapeBounds(selectedShape) : selectedPort ? { x: selectedPort.x, y: selectedPort.y } : selectedPorts.length > 1 ? null : selectedPath ? { x: selectedPath.offsetX, y: selectedPath.offsetY } : null)
  return <section className="cs-canvas-panel"><div className="cs-canvas-top"><div><span className="cs-kicker">DISEÑADOR VECTORIAL · COORDENADAS LOCALES</span><strong>{revision.name}</strong></div><label className="cs-state-selector">Representación<select aria-label="Estado visual de edición" value={activeState} onChange={(event) => onStateChange(event.target.value)}><option value="base">Geometría base</option>{stateOptions.map((state) => { const id = typeof state === 'string' ? state : state.id, label = typeof state === 'string' ? state : state.label; return <option key={id} value={id}>{label}</option> })}</select></label><button className="cs-state-design-link" onClick={onOpenStates}>Estados y posiciones · Diseñar</button><div className="cs-zoom"><button onClick={() => setZoom((v) => Math.max(.5, v - .1))}>−</button><span>{Math.round(zoom * 100)}%</span><button onClick={() => setZoom((v) => Math.min(2, v + .1))}>＋</button></div></div>
    <div className={galleryOpen ? 'cs-vector-layout' : 'cs-vector-layout gallery-collapsed'}>
    {galleryOpen && <aside className="cs-shape-gallery" aria-label="Biblioteca de formas"><header><b>Biblioteca de formas</b><button aria-label="Contraer biblioteca de formas" onClick={() => setGalleryOpen(false)}>‹</button></header>
      <details open><summary>Formas básicas</summary>{(['circle','ellipse','square','rect','triangle'] as const).map((item) => <button key={item} className={tool === item ? 'active' : ''} aria-pressed={tool === item} draggable={!readOnly} onClick={() => item === 'circle' || item === 'ellipse' ? activateShapeTool(item) : (setSelected([]), setSelectedEdge(null), setTool(item))} onDragStart={(event) => { event.dataTransfer.setData('application/x-aerocircuit-shape', item); event.dataTransfer.effectAllowed = 'copy' }}><span aria-hidden="true">{({ circle:'○', ellipse:'⬭', square:'□', rect:'▭', triangle:'△' })[item]}</span>{{ circle:'Círculo', ellipse:'Elipse / Óvalo', square:'Cuadrado', rect:'Rectángulo', triangle:'Triángulo' }[item]}</button>)}</details>
      <details open><summary>Polígonos regulares</summary><label>Lados<input aria-label="Lados del polígono" type="number" min="3" max="64" value={polygonSides} onChange={(event) => setPolygonSides(Math.max(3, Math.min(64, Math.floor(Number(event.target.value) || 3))))}/></label><button className={tool === 'polygon' ? 'active' : ''} aria-pressed={tool === 'polygon'} draggable={!readOnly} onClick={() => setTool('polygon')} onDragStart={(event) => { event.dataTransfer.setData('application/x-aerocircuit-shape', 'polygon'); event.dataTransfer.effectAllowed = 'copy' }}><span aria-hidden="true">⬡</span>Polígono regular</button></details>
      <details open><summary>Líneas y trazos</summary>{(['line','polyline','bezier'] as const).map((item) => <button key={item} className={tool === item ? 'active' : ''} aria-pressed={tool === item} draggable={!readOnly} onClick={() => setTool(item)} onDragStart={(event) => { event.dataTransfer.setData('application/x-aerocircuit-shape', item); event.dataTransfer.effectAllowed = 'copy' }}><span aria-hidden="true">{item === 'line' ? '／' : item === 'polyline' ? '⌁' : '⌒'}</span>{{ line:'Línea', polyline:'Polilínea', bezier:'Curva Bézier' }[item]}</button>)}</details>
      <details open><summary>Organización</summary>{(['select','vertices','terminal'] as const).map((item) => <button key={item} className={tool === item ? 'active' : ''} aria-pressed={tool === item} onClick={() => setTool(item)}><span aria-hidden="true">{item === 'select' ? '↖' : item === 'vertices' ? '◇' : '⊙'}</span>{{ select:'Seleccionar / mover', vertices:'Editar vértices', terminal:'＋ Terminal' }[item]}</button>)}</details>
    </aside>}
    <div className="cs-vector-stage"><div className="cs-tools" role="toolbar" aria-label="Acciones del editor"><button aria-label="Alternar biblioteca de formas" onClick={() => setGalleryOpen((value) => !value)}>☷ Formas</button><label>Selección<select aria-label="Modo de selección por área" value={marqueeMode} onChange={(event) => setMarqueeMode(event.target.value as 'contain' | 'intersect')}><option value="contain">Inclusión</option><option value="intersect">Intersección</option></select></label><button onClick={remove} disabled={!selected.length || readOnly}>Eliminar</button><button onClick={undo} disabled={historyIndex === 0}>Deshacer</button><button onClick={redo} disabled={historyIndex >= history.length - 1}>Rehacer</button><button onClick={exportSvg}>Exportar SVG</button><FloatingActionsMenu>
      <button role="menuitem" onClick={groupSelection} disabled={selected.length < 2 || readOnly}>Agrupar</button>
      <button role="menuitem" onClick={ungroupSelection} disabled={!selectedGroupId || readOnly}>Desagrupar</button>
      <button role="menuitem" onClick={copy} disabled={!selected.length}>Copiar</button>
      <button role="menuitem" onClick={cut} disabled={!selected.length || readOnly}>Cortar</button>
      <button role="menuitem" onClick={() => paste()} disabled={readOnly}>Pegar</button>
      <button role="menuitem" onClick={duplicate} disabled={!selected.length || readOnly}>Duplicar</button>
      <button role="menuitem" onClick={() => onConvertSelection(copyGraphicSelection(symbol, selected, false) ? pasteGraphicClipboard({ ...symbol, path:'', pathSubpaths:[], primitives:[], groups:[] }, copyGraphicSelection(symbol, selected, false)!, 0).symbol : symbol)} disabled={!selected.length}>Convertir selección en símbolo</button>
      <button role="menuitem" onClick={() => fileRef.current?.click()}>Importar SVG</button>
      <button role="menuitemcheckbox" aria-checked={grid} onClick={() => setGrid((value) => !value)}>Ajuste a cuadrícula <span>{grid ? 'Activo' : 'Libre'}</span></button>
      <div role="group" aria-label="Opciones de cuadrícula"><label>Cuadrícula<select aria-label="Imán de cuadrícula" value={grid ? 'on' : 'off'} onChange={(event) => setGrid(event.target.value === 'on')}><option value="on">Activo</option><option value="off">Libre</option></select></label></div>
    </FloatingActionsMenu><input ref={fileRef} type="file" accept="image/svg+xml,.svg" hidden onChange={(event) => { onImportSvg(event.target.files?.[0]); event.target.value = '' }}/></div>    <div className="cs-drawing-area cs-vector-workarea"><svg ref={svgRef} tabIndex={0} className={`cs-symbol-canvas cs-vector-canvas tool-${tool}`} {...(import.meta.env.DEV ? { 'data-active-tool': tool, 'data-selection-kind': selectionKind, 'data-selected-object-id': selectedShape?.id, 'data-selected-port-ids': selectedPorts.map((port) => port.id).join(','), 'data-selected-vertex-index': selectedVertexPoint ? selectedVertex!.index : undefined, 'data-selected-segment-index': selectedSegment ? selectedEdge?.index : undefined } : {})} viewBox={`${pan.x} ${pan.y} ${symbol.width / zoom} ${symbol.height / zoom}`} style={{ width: `${symbol.width * 4}px`, height: `${symbol.height * 4}px`, touchAction: 'none' }} onKeyDown={onCanvasKeyDown} onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onDrop={handleShapeDrop} onDragOver={(event) => event.preventDefault()} onContextMenu={(event) => event.preventDefault()} onClick={() => undefined}>
      <defs><pattern id="cs-grid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M 5 0 L 0 0 0 5" fill="none" stroke="#e1e9ec" strokeWidth=".25"/></pattern>{symbol.primitives.filter((shape) => shape.type === 'line' || shape.type === 'polyline').flatMap((shape) => { const style = effectiveStroke(shape, 'primitive'), size = style.markerSize ?? 5; return (['start', 'end'] as const).flatMap((edge) => { const kind = edge === 'start' ? style.markerStart : style.markerEnd; if (!kind || kind === 'none') return []; const id = markerId(shape.id, edge); return [<marker key={id} id={id} markerWidth={size} markerHeight={size} viewBox="0 0 6 6" refX={kind === 'arrow' ? 5 : 3} refY="3" orient="auto-start-reverse" markerUnits="userSpaceOnUse">{kind === 'arrow' ? <path d="M 0 0 L 6 3 L 0 6 Z" fill={style.color}/> : kind === 'circle' ? <circle cx="3" cy="3" r="2.5" fill={style.color}/> : <rect x=".5" y=".5" width="5" height="5" fill={style.color}/>}</marker>] })})}</defs><rect data-canvas-grid="true" width={symbol.width} height={symbol.height} fill="url(#cs-grid)" pointerEvents="none"/>
      {pathSubpaths.length > 0 ? pathSubpaths.map((item) => { const active = selected.includes(`path:${item.id}`), style = effectiveStroke(item, 'path'); const path = <path key={item.id} data-path-subpath={item.id} d={item.d} transform={`${item.transform ? `${item.transform} ` : ''}translate(${item.offsetX} ${item.offsetY})`} fill="none" stroke={style.color} filter={active ? 'drop-shadow(0 0 1px #e08328)' : undefined} strokeWidth={style.width} strokeDasharray={svgDashArray(style.dash, style.dashLength, style.dashGap)} strokeLinecap={style.lineCap} strokeLinejoin={style.lineJoin} opacity={style.opacity ?? 1} pointerEvents="stroke"/>; const groups = groupPathForChild(symbol, 'path', item.id); return groups.reduceRight<React.ReactNode>((child, group) => <g key={`${group.id}-${item.id}`} data-group-id={group.id} transform={`translate(${group.transform.x} ${group.transform.y}) translate(${group.bounds.x + group.bounds.width / 2} ${group.bounds.y + group.bounds.height / 2}) scale(${group.transform.scaleX} ${group.transform.scaleY}) translate(${-group.bounds.x - group.bounds.width / 2} ${-group.bounds.y - group.bounds.height / 2})`}>{child}</g>, path) }) : symbol.path ? <path data-shape-id="__base-path" d={symbol.path} fill="none" stroke="#1d3c4d" strokeWidth="1.8" pointerEvents="stroke"/> : null}
      {symbol.primitives.map((shape) => { const active = selected.includes(shape.id), style = effectiveStroke(shape, 'primitive'); const common = { 'data-shape-id': shape.id, stroke: style.color, filter: active ? 'drop-shadow(0 0 1px #e08328)' : undefined, strokeWidth: style.width, strokeDasharray: svgDashArray(style.dash, style.dashLength, style.dashGap), strokeLinecap: style.lineCap, strokeLinejoin: style.lineJoin, opacity: style.opacity ?? 1, transform: shape.rotation && shape.regularPolygon ? `rotate(${shape.rotation} ${shapeBounds(shape).x + shapeBounds(shape).width / 2} ${shapeBounds(shape).y + shapeBounds(shape).height / 2}) ${shape.transform ?? ''}` : shape.transform, markerStart: (shape.type === 'line' || shape.type === 'polyline') && style.markerStart && style.markerStart !== 'none' ? `url(#${markerId(shape.id, 'start')})` : undefined, markerEnd: (shape.type === 'line' || shape.type === 'polyline') && style.markerEnd && style.markerEnd !== 'none' ? `url(#${markerId(shape.id, 'end')})` : undefined, fill: shape.type === 'circle' || (shape.type === 'polyline' && shape.closed) ? style.fill ?? 'none' : 'none', fillOpacity: style.fillOpacity ?? 1 }; const points = shape.points.reduce<string[]>((pairs, value, index) => { if (index % 2 === 0) pairs.push(`${value},${shape.points[index + 1]}`); return pairs }, []).join(' '); const graphic = shape.type === 'line' ? <line key={shape.id} {...common} x1={shape.points[0]} y1={shape.points[1]} x2={shape.points[2]} y2={shape.points[3]} pointerEvents="stroke"/> : shape.type === 'polyline' && shape.closed ? <polygon key={shape.id} {...common} points={points} pointerEvents="all"/> : shape.type === 'polyline' ? <polyline key={shape.id} {...common} points={points} pointerEvents="stroke"/> : shape.type === 'rect' ? <rect key={shape.id} {...common} x={shape.points[0]} y={shape.points[1]} width={shape.points[2]} height={shape.points[3]} pointerEvents="all"/> : shape.type === 'circle' && shape.ellipse ? <ellipse key={shape.id} {...common} cx={shape.points[0]! + shape.points[2]! / 2} cy={shape.points[1]! + shape.points[3]! / 2} rx={shape.points[2]! / 2} ry={shape.points[3]! / 2} pointerEvents="all"/> : shape.type === 'circle' ? <circle key={shape.id} {...common} cx={shape.points[0]! + shape.points[2]! / 2} cy={shape.points[1]! + shape.points[2]! / 2} r={shape.points[2]! / 2} pointerEvents="all"/> : shape.type === 'text' ? <text key={shape.id} data-shape-id={shape.id} x={shape.points[0]} y={shape.points[1]} fill={style.color} filter={active ? 'drop-shadow(0 0 1px #e08328)' : undefined} fontSize="5" pointerEvents="all">{shape.text}</text> : null; const groups = groupPathForChild(symbol, 'primitive', shape.id); return groups.reduceRight<React.ReactNode>((child, group) => <g key={`${group.id}-${shape.id}`} data-group-id={group.id} transform={`translate(${group.transform.x} ${group.transform.y}) translate(${group.bounds.x + group.bounds.width / 2} ${group.bounds.y + group.bounds.height / 2}) scale(${group.transform.scaleX} ${group.transform.scaleY}) translate(${-group.bounds.x - group.bounds.width / 2} ${-group.bounds.y - group.bounds.height / 2})`}>{child}</g>, graphic) })}
      {pathSubpaths.flatMap((item) => (linearPathNodes(item.d) ?? []).slice(0, -1).map((node, index) => { const next = (linearPathNodes(item.d) ?? [])[index + 1]!; return <line key={`${item.id}-segment-${index}`} data-path-id={item.id} data-path-segment={index} x1={node.x + item.offsetX} y1={node.y + item.offsetY} x2={next.x + item.offsetX} y2={next.y + item.offsetY} stroke="transparent" strokeWidth="3" pointerEvents="stroke"/> }))}
      {symbol.primitives.filter((shape) => shape.type === 'polyline').flatMap((shape) => { const points = renderedPolygonPoints(shape), count = points.length / 2, edges = shape.closed ? count : count - 1; return Array.from({ length: edges }, (_, index) => { const next = (index + 1) % count; return <line key={`${shape.id}-edge-${index}`} data-shape-id={shape.id} data-primitive-edge={index} x1={points[index * 2]} y1={points[index * 2 + 1]} x2={points[next * 2]} y2={points[next * 2 + 1]} stroke={selectedEdge?.shapeId === shape.id && selectedEdge.index === index ? '#d14b36' : 'transparent'} strokeWidth={selectedEdge?.shapeId === shape.id && selectedEdge.index === index ? '1.5' : 12 / Math.sqrt(renderScale.x * renderScale.y)} pointerEvents="stroke"/> })})}
      {preview && <g data-vector-preview="true" pointerEvents="none" stroke={preview.stroke?.color ?? "#0d8990"} strokeWidth={preview.stroke?.width ?? 1.8} fill={preview.stroke?.fill ?? "none"}>{preview.type === "line" ? <line x1={preview.points[0]} y1={preview.points[1]} x2={preview.points[2]} y2={preview.points[3]}/> : preview.type === "rect" ? <rect x={preview.points[0]} y={preview.points[1]} width={preview.points[2]} height={preview.points[3]}/> : preview.type === "circle" && preview.ellipse ? <ellipse cx={preview.points[0]! + preview.points[2]! / 2} cy={preview.points[1]! + preview.points[3]! / 2} rx={preview.points[2]! / 2} ry={preview.points[3]! / 2}/> : preview.type === "circle" ? <circle cx={preview.points[0]! + preview.points[2]! / 2} cy={preview.points[1]! + preview.points[2]! / 2} r={preview.points[2]! / 2}/> : <polyline points={preview.points.reduce<string[]>((pairs, value, index) => { if (index % 2 === 0) pairs.push(`${value},${preview.points[index + 1]}`); return pairs }, []).join(" ")}/>}</g>}
      {displayPorts.map((port) => <g key={port.id} data-port-id={port.id} className={`cs-vector-port${selected.includes(`port:${port.id}`) ? ' is-selected' : ''}`}><circle cx={port.x} cy={port.y} r="2.8" fill={selected.includes(`port:${port.id}`) ? '#fff0da' : '#fff'} stroke={selected.includes(`port:${port.id}`) ? '#e08328' : '#087f87'} strokeWidth="1.2"/><circle cx={port.x} cy={port.y} r="4.8" fill="transparent" stroke="none"/><text x={port.x + 2} y={port.y - 2} fontSize="3.2" fill="#08767d" pointerEvents="none">{port.label}</text></g>)}
      {selectedShape && selectedGraphicIds.length <= 1 && !readOnly && selectedHandlePoints.map(([x, y], index) => {
        const vertex = selectedShape.type === 'polyline' && tool === 'vertices'
        const markerFill = selectedVertex?.shapeId === selectedShape.id && selectedVertex.index === index ? '#e08328' : '#fff'
        return vertex
          ? <g key={`${selectedShape.id}-vertex-${index}`}><rect data-shape-id={selectedShape.id} data-handle={index} data-vertex-index={index} x={x - vertexHitWidth / 2} y={y - vertexHitHeight / 2} width={vertexHitWidth} height={vertexHitHeight} fill="transparent" stroke="none" pointerEvents="all"/><rect data-vertex-marker={index} x={x - vertexMarkerWidth / 2} y={y - vertexMarkerHeight / 2} width={vertexMarkerWidth} height={vertexMarkerHeight} fill={markerFill} stroke="#e08328" strokeWidth=".8" vectorEffect="non-scaling-stroke" pointerEvents="none"/></g>
          : <rect key={index} data-shape-id={selectedShape.id} data-handle={index} x={x - 1.8} y={y - 1.8} width="3.6" height="3.6" fill={markerFill} stroke="#e08328" strokeWidth=".8"/>
      })}
      {selectedPath && selectedGraphicIds.length <= 1 && linearPathNodes(selectedPath.d)?.map((node, index) => <circle key={index} data-path-id={selectedPath.id} data-path-node={index} cx={node.x + selectedPath.offsetX} cy={node.y + selectedPath.offsetY} r="1.8" fill="#fff" stroke="#e08328" strokeWidth=".8"/>)}
      {marquee && <rect data-marquee="true" x={marquee.x} y={marquee.y} width={marquee.width} height={marquee.height} fill="#238dff18" stroke="#238dff" strokeDasharray="2 1" pointerEvents="none"/>}
      {selectedGraphicIds.length > 1 && !selectedGroup && !readOnly && (() => {
        const allBounds = selectedGraphicIds.map((id) => id.startsWith('path:') ? graphicBounds(symbol, 'path', id.slice(5)) : id.startsWith('group:') ? (() => { const g = symbol.groups?.find((item) => item.id === id.slice(6)); return g ? transformedGroupBounds(g) : null })() : graphicBounds(symbol, 'primitive', id)).filter((b): b is NonNullable<typeof b> => b !== null)
        if (!allBounds.length) return null
        const bx = Math.min(...allBounds.map((b) => b.x))
        const by = Math.min(...allBounds.map((b) => b.y))
        const bw = Math.max(1, Math.max(...allBounds.map((b) => b.x + b.width)) - bx)
        const bh = Math.max(1, Math.max(...allBounds.map((b) => b.y + b.height)) - by)
        const boxBounds = { x: bx, y: by, width: bw, height: bh }
        const corners: Array<[number, number]> = [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]]
        return (
          <g data-selection-overlay="true">
            <rect
              data-selection-box="true"
              x={bx}
              y={by}
              width={bw}
              height={bh}
              fill="transparent"
              stroke="#e08328"
              strokeDasharray="2 1"
              style={{ cursor: 'move' }}
              onPointerDown={(event) => {
                if (event.button !== 0 || tool !== 'select') return
                event.stopPropagation()
                event.preventDefault()
                gesture.current = { mode: 'selection-move', pointerId: event.pointerId, start: localPoint(event.clientX, event.clientY), selected: selectedGraphicIds, originalSymbol: clone(symbol) }
                svgRef.current?.setPointerCapture?.(event.pointerId)
              }}
            />
            {corners.map(([cx, cy], idx) => (
              <rect
                key={idx}
                data-selection-handle={idx}
                x={cx - 1.8}
                y={cy - 1.8}
                width="3.6"
                height="3.6"
                fill="#fff"
                stroke="#e08328"
                strokeWidth=".8"
                style={{ cursor: idx === 0 || idx === 3 ? 'nwse-resize' : 'nesw-resize' }}
                onPointerDown={(event) => {
                  if (event.button !== 0) return
                  event.stopPropagation()
                  event.preventDefault()
                  gesture.current = { mode: 'selection-resize', pointerId: event.pointerId, start: localPoint(event.clientX, event.clientY), handle: idx, selected: selectedGraphicIds, originalBounds: boxBounds, originalSymbol: clone(symbol) }
                  svgRef.current?.setPointerCapture?.(event.pointerId)
                }}
              />
            ))}
          </g>
        )
      })()}
      {selectedGroupBounds && <g><rect x={selectedGroupBounds.x} y={selectedGroupBounds.y} width={selectedGroupBounds.width} height={selectedGroupBounds.height} fill="none" stroke="#e08328" strokeDasharray="2 1" pointerEvents="none"/><rect data-group-handle="0" x={selectedGroupBounds.x + selectedGroupBounds.width - 2} y={selectedGroupBounds.y + selectedGroupBounds.height - 2} width="4" height="4" fill="#fff" stroke="#e08328"/></g>}
    </svg></div><div className="cs-vector-footer"><span>Herramienta: {tool} · {symbol.width} × {symbol.height} unidades locales</span><span>{selected.length} objeto(s) seleccionado(s) · Área: {marqueeMode === 'contain' ? 'inclusión completa' : 'intersección'} · {grid ? 'ajuste a cuadrícula activo' : 'ajuste libre'}</span></div></div>
    <aside className="cs-object-inspector cs-selection-properties"><header><b>{selectedPorts.length > 1 ? `${selectedPorts.length} terminales seleccionados` : selectedGraphicIds.length > 1 && !selectedGroup ? `${selectedGraphicIds.length} objetos seleccionados` : selectedVertexPoint ? 'Propiedades del vértice' : selectedSegment ? 'Propiedades del segmento' : selectedShape || selectedGroup || selectedPort || selectedPath ? 'Propiedades del objeto' : tool === 'circle' || tool === 'ellipse' ? 'Configuración de herramienta' : 'Propiedades del objeto'}</b>{selectedShape && selectedGraphicIds.length <= 1 && <small>{selectedShape.type === 'circle' ? (selectedShape.ellipse ? 'Elipse' : 'Círculo') : selectedShape.type} · {selectedShape.id}</small>}</header>{selectedPorts.length > 1 && <div className="cs-selected-terminal-list" role="status">{selectedPorts.map((port) => <div key={port.id}><strong>{port.label}</strong><code>{port.id}</code><span>X {port.x} · Y {port.y}</span></div>)}</div>}{selectedGraphicIds.length > 1 && !selectedGroup && (() => { const allBounds = selectedGraphicIds.map((id) => id.startsWith('path:') ? graphicBounds(symbol, 'path', id.slice(5)) : id.startsWith('group:') ? (() => { const g = symbol.groups?.find((item) => item.id === id.slice(6)); return g ? transformedGroupBounds(g) : null })() : graphicBounds(symbol, 'primitive', id)).filter((b): b is NonNullable<typeof b> => b !== null); if (!allBounds.length) return null; const minX = Math.min(...allBounds.map((b) => b.x)); const minY = Math.min(...allBounds.map((b) => b.y)); const maxX = Math.max(...allBounds.map((b) => b.x + b.width)); const maxY = Math.max(...allBounds.map((b) => b.y + b.height)); return <div className="cs-selected-terminal-list" role="status"><div><strong>Selección múltiple</strong><span>X {Number(minX.toFixed(2))} · Y {Number(minY.toFixed(2))}</span><span>Ancho {Number((maxX - minX).toFixed(2))} · Alto {Number((maxY - minY).toFixed(2))}</span></div><button type="button" onClick={groupSelection} disabled={readOnly}>Agrupar (Ctrl+G)</button></div> })()}{tool === 'circle' && !selected.length ? <><fieldset className="cs-shape-tool-defaults"><legend>Configuración inicial · Círculo</legend><label>Radio<input aria-label="Radio inicial del círculo" type="number" min="0.1" step="0.1" value={shapeToolDefaults.circle.radius} disabled={readOnly} onChange={(event) => updateShapeToolDefaults('circle', { radius: Number(event.target.value) })}/></label><label>Diámetro inicial<input aria-label="Diámetro inicial del círculo" type="number" min="0.2" step="0.2" value={Number((shapeToolDefaults.circle.radius * 2).toFixed(3))} disabled={readOnly} onChange={(event) => updateShapeToolDefaults('circle', { radius: Number(event.target.value) / 2 })}/></label><label>Trazo<input aria-label="Trazo inicial del círculo" type="color" value={shapeToolDefaults.circle.stroke.color} disabled={readOnly} onChange={(event) => updateShapeToolStroke('circle', { color: event.target.value })}/></label><label>Espesor<input aria-label="Espesor inicial del círculo" type="number" min="0.1" step="0.1" value={shapeToolDefaults.circle.stroke.width} disabled={readOnly} onChange={(event) => updateShapeToolStroke('circle', { width: Number(event.target.value) })}/></label><label>Relleno<input aria-label="Relleno inicial del círculo" type="color" value={shapeToolDefaults.circle.stroke.fill ?? '#ffffff'} disabled={readOnly} onChange={(event) => updateShapeToolStroke('circle', { fill: event.target.value })}/></label></fieldset><small>Estos valores se aplican a los círculos nuevos. Las figuras existentes conservan sus propiedades.</small></> : tool === 'ellipse' && !selected.length ? <><fieldset className="cs-shape-tool-defaults"><legend>Configuración inicial · Elipse</legend><label>Radio X inicial<input aria-label="Radio X inicial de la elipse" type="number" min="0.1" step="0.1" value={shapeToolDefaults.ellipse.radiusX} disabled={readOnly} onChange={(event) => updateShapeToolDefaults('ellipse', { radiusX: Number(event.target.value) })}/></label><label>Radio Y inicial<input aria-label="Radio Y inicial de la elipse" type="number" min="0.1" step="0.1" value={shapeToolDefaults.ellipse.radiusY} disabled={readOnly} onChange={(event) => updateShapeToolDefaults('ellipse', { radiusY: Number(event.target.value) })}/></label><label>Trazo<input aria-label="Trazo inicial de la elipse" type="color" value={shapeToolDefaults.ellipse.stroke.color} disabled={readOnly} onChange={(event) => updateShapeToolStroke('ellipse', { color: event.target.value })}/></label><label>Espesor<input aria-label="Espesor inicial de la elipse" type="number" min="0.1" step="0.1" value={shapeToolDefaults.ellipse.stroke.width} disabled={readOnly} onChange={(event) => updateShapeToolStroke('ellipse', { width: Number(event.target.value) })}/></label><label>Relleno<input aria-label="Relleno inicial de la elipse" type="color" value={shapeToolDefaults.ellipse.stroke.fill ?? '#ffffff'} disabled={readOnly} onChange={(event) => updateShapeToolStroke('ellipse', { fill: event.target.value })}/></label></fieldset><small>Radio X y radio Y se aplican de forma independiente a las elipses nuevas.</small></> : selectedGroup ? <><span>Grupo · {selectedGroup.name} · {selectedGroup.id}</span><button onClick={() => setInternalGroupId(selectedGroup.id)}>Editar dentro</button><label><input type="checkbox" aria-label="Escala proporcional" checked={proportional} onChange={(event) => setProportional(event.target.checked)}/> Escala proporcional</label><label>Ancho<input aria-label="Ancho del grupo" type="number" min="1" value={Number(selectedGroupBounds?.width.toFixed(3))} onChange={(event) => { const width = Number(event.target.value); if (Number.isFinite(width)) saveSymbol(resizeGraphicGroup(symbol, selectedGroup.id, width, selectedGroupBounds?.height ?? width, proportional), revision.ports) }}/></label><label>Alto<input aria-label="Alto del grupo" type="number" min="1" value={Number(selectedGroupBounds?.height.toFixed(3))} onChange={(event) => { const height = Number(event.target.value); if (Number.isFinite(height)) saveSymbol(resizeGraphicGroup(symbol, selectedGroup.id, selectedGroupBounds?.width ?? height, height, proportional), revision.ports) }}/></label><small>Los cambios de trazo se aplican a todas las figuras seleccionadas; los demás atributos se conservan.</small></> : selectedShape ? <><span>{selectedShape.type === 'circle' ? (selectedShape.ellipse ? 'Elipse' : 'Círculo') : selectedShape.type} · {selectedShape.id}</span><small>Arrastre el objeto individualmente; use los tiradores naranjas para cambiar extremos o tamaño.</small>{selectedVertexPoint && <fieldset className="cs-vector-vertex-properties"><legend>Vértice V{selectedVertex!.index + 1}</legend><label>X<input aria-label="Coordenada X del vértice" type="number" step="0.1" value={Number(selectedVertexPoint.x.toFixed(4))} onChange={(event) => setSelectedVertexCoordinate('x', Number(event.target.value))}/></label><label>Y<input aria-label="Coordenada Y del vértice" type="number" step="0.1" value={Number(selectedVertexPoint.y.toFixed(4))} onChange={(event) => setSelectedVertexCoordinate('y', Number(event.target.value))}/></label><button onClick={removeSelectedVertex} disabled={removeVertexDisabled}>Eliminar vértice</button></fieldset>}{selectedShape.regularPolygon && <label>Número de lados<input aria-label="Número de lados" type="number" min="3" max="64" value={selectedShape.regularPolygon.sides} onChange={(event) => updateRegularPolygonSides(Number(event.target.value))}/></label>}{selectedShape.regularPolygon && <label>Rotación (°)<input aria-label="Rotación del polígono" type="number" step="1" value={selectedShape.rotation ?? 0} onChange={(event) => { const rotation = Number(event.target.value); if (Number.isFinite(rotation)) saveSymbol({ ...symbol, primitives: symbol.primitives.map((item) => item.id === selectedShape.id ? { ...item, rotation } : item) }, revision.ports) }}/></label>}{selectedShape.type === 'circle' && <label className="cs-ratio-control"><input type="checkbox" aria-label={selectedShape.ellipse ? 'Mantener proporción de la elipse' : 'Mantener proporción del círculo'} checked={preserveCircleRatio} onChange={(event) => setPreserveCircleRatio(event.target.checked)}/> Mantener proporción</label>}<button onClick={convertShapeToEditableRoute} disabled={!['rect', 'circle'].includes(selectedShape.type)}>Convertir a ruta editable</button><label>{selectedShape.type === 'circle' && preserveCircleRatio && !selectedShape.ellipse ? 'Diámetro' : 'Ancho'}<input aria-label={selectedShape.type === 'circle' && preserveCircleRatio && !selectedShape.ellipse ? 'Diámetro de figura' : 'Ancho de figura'} type="number" min="0.1" step="0.1" value={Number(shapeBounds(selectedShape).width.toFixed(3))} onChange={(event) => resizeSelectedPrimitive('width', Number(event.target.value))}/></label>{(selectedShape.type !== 'circle' || !preserveCircleRatio) && <label>Alto<input aria-label="Alto de figura" type="number" min="0.1" step="0.1" value={Number(shapeBounds(selectedShape).height.toFixed(3))} onChange={(event) => resizeSelectedPrimitive('height', Number(event.target.value))}/></label>}{selectedShape.type === 'circle' && (selectedShape.ellipse ? <><label>Radio X<input aria-label="Radio X" type="number" min="0.1" step="0.1" value={Number((shapeBounds(selectedShape).width / 2).toFixed(3))} onChange={(event) => resizeSelectedPrimitive('width', Number(event.target.value) * 2)}/></label><label>Radio Y<input aria-label="Radio Y" type="number" min="0.1" step="0.1" value={Number((shapeBounds(selectedShape).height / 2).toFixed(3))} onChange={(event) => resizeSelectedPrimitive('height', Number(event.target.value) * 2)}/></label></> : <label>Radio<input aria-label="Radio de figura" type="number" min="0.1" step="0.1" value={Number((shapeBounds(selectedShape).width / 2).toFixed(3))} onChange={(event) => resizeSelectedPrimitive('width', Number(event.target.value) * 2)}/></label>)}{selectedShape.type === 'polyline' && selectedEdge?.shapeId === selectedShape.id && <fieldset className="cs-vector-segment-properties"><legend>Segmento {selectedEdge.index + 1}</legend>{selectedSegment && <><span>Inicio: ({selectedSegment.x1.toFixed(2)}, {selectedSegment.y1.toFixed(2)})</span><span>Final: ({selectedSegment.x2.toFixed(2)}, {selectedSegment.y2.toFixed(2)})</span><span>Longitud: {selectedSegment.length.toFixed(2)} · Orientación: {selectedSegment.angle.toFixed(1)}°</span></>}<small>Estilo heredado del objeto: {styleState.style.color} · {styleState.style.width}</small><button onClick={addVertexToSelectedSide}>Agregar vértice en lado</button><button onClick={removeSelectedSide}>Eliminar lado seleccionado</button></fieldset>}{selectedShape.type === 'polyline' && !selectedShape.closed && <button onClick={closeSelectedRoute} disabled={selectedShape.points.length < 6}>Cerrar contorno</button>}</> : selectedGraphicIds.length > 1 && !selectedGroup ? null : selectedPath ? <><span>Subtrazado SVG · {selectedPath.id}</span><small>{linearPathNodes(selectedPath.d) ? 'Nodos lineales editables; la ruta base se conserva sin cambios.' : 'Este subtrazado conserva curvas o arcos originales; puede moverlo, pero sus nodos no se pueden editar de forma segura.'}</small></> : selectedPort ? <span>Terminal {selectedPort.label} · ID estable: {selectedPort.id}</span> : selected.includes('__base-path') ? <label>Geometría SVG no segmentable (atributo d)<textarea aria-label="Geometría SVG base" value={symbol.path} onChange={(event) => { if (/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\-\s]*$/.test(event.target.value)) onChange({ symbol: { ...symbol, path: event.target.value }, ports: revision.ports }) }} onBlur={() => saveSymbol(symbol, revision.ports)}/></label> : <span>Seleccione una figura para ver su geometría y controles.</span>}
      <fieldset className="cs-precision-controls" style={{ display: (tool === 'circle' || tool === 'ellipse') && !selected.length ? 'none' : undefined }}><legend>Ajuste fino</legend><label>Paso<select aria-label="Paso de movimiento" value={precision} onChange={(event) => setPrecision(Number(event.target.value))}><option value="0.1">0,1</option><option value="1">1</option><option value="5">5</option></select></label><div className="cs-arrow-pad"><button aria-label="Mover arriba" onClick={() => moveSelection(0, -precision)}>↑</button><button aria-label="Mover izquierda" onClick={() => moveSelection(-precision, 0)}>←</button><button aria-label="Mover abajo" onClick={() => moveSelection(0, precision)}>↓</button><button aria-label="Mover derecha" onClick={() => moveSelection(precision, 0)}>→</button></div>{selectedBounds && selectedGraphicIds.length <= 1 && <div className="cs-coordinate-fields"><label>X<input aria-label="Posición X" type="number" step="0.1" value={Number(selectedBounds.x.toFixed(4))} onChange={(event) => setCoordinate('x', Number(event.target.value))}/></label><label>Y<input aria-label="Posición Y" type="number" step="0.1" value={Number(selectedBounds.y.toFixed(4))} onChange={(event) => setCoordinate('y', Number(event.target.value))}/></label></div>}<label><input type="checkbox" checked={grid} onChange={(event) => setGrid(event.target.checked)}/> Ajustar a cuadrícula</label><small>Las flechas y coordenadas respetan el paso aunque el ajuste a cuadrícula esté activo.</small></fieldset>
      <fieldset className="cs-stroke-controls" style={{ display: (tool === 'circle' || tool === 'ellipse') && !selected.length ? 'none' : undefined }}><legend>Trazo de la selección ({selectedGraphicIds.length})</legend>{styleState.mixed.length > 0 && <small aria-label="Valores mixtos">Mixto: {styleState.mixed.map((field) => strokeFieldNames[field]).join(', ')}</small>}<label>Espesor<input aria-label="Espesor de línea" type="number" min="0.1" max="20" step="0.1" value={styleState.style.width} disabled={!selectedGraphicIds.length} onChange={(event) => setStroke({ width: Number(event.target.value) })}/></label><label>Color<input aria-label="Color de línea" type="color" value={styleState.style.color} disabled={!selectedGraphicIds.length} onChange={(event) => setStroke({ color: event.target.value })}/></label><label>Relleno<input aria-label="Color de relleno" type="color" value={styleState.style.fill ?? '#ffffff'} disabled={!selectedGraphicIds.length} onChange={(event) => setStroke({ fill: event.target.value })}/></label><label>Trazo<select aria-label="Estilo de línea" value={styleState.style.dash} disabled={!selectedGraphicIds.length} onChange={(event) => setStroke({ dash: event.target.value as GraphicStrokeStyle['dash'] })}><option value="solid">Continuo</option><option value="dashed">Discontinuo</option><option value="dotted">Punteado</option></select></label><label>Opacidad<input aria-label="Opacidad de selección" type="number" min="0" max="1" step="0.1" value={styleState.style.opacity ?? 1} disabled={!selectedGraphicIds.length} onChange={(event) => setStroke({ opacity: Number(event.target.value) })}/></label><label>Opacidad del relleno<input aria-label="Opacidad del relleno" type="number" min="0" max="1" step="0.1" value={styleState.style.fillOpacity ?? 1} disabled={!selectedGraphicIds.length} onChange={(event) => setStroke({ fillOpacity: Number(event.target.value) })}/></label><label>Extremos<select aria-label="Extremos de línea" value={styleState.style.lineCap} disabled={!selectedGraphicIds.length} onChange={(event) => setStroke({ lineCap: event.target.value as GraphicStrokeStyle['lineCap'] })}><option value="round">Redondo</option><option value="butt">Recto</option><option value="square">Cuadrado</option></select></label><label>Uniones<select aria-label="Uniones de línea" value={styleState.style.lineJoin} disabled={!selectedGraphicIds.length} onChange={(event) => setStroke({ lineJoin: event.target.value as GraphicStrokeStyle['lineJoin'] })}><option value="round">Redondeada</option><option value="miter">Inglete</option><option value="bevel">Bisel</option></select></label></fieldset>{(selectedShape?.type === 'line' || selectedShape?.type === 'polyline') && <fieldset className="cs-line-properties"><legend>Segmentos y extremos</legend><label>Longitud del segmento<input aria-label="Longitud del segmento" type="number" min="0.1" max="100" step="0.1" value={styleState.style.dashLength ?? (styleState.style.dash === 'dotted' ? 1 : 6)} onChange={(event) => setStroke({ dashLength: Number(event.target.value) })}/></label><label>Separación<input aria-label="Separación del trazo" type="number" min="0" max="100" step="0.1" value={styleState.style.dashGap ?? (styleState.style.dash === 'dotted' ? 3 : 4)} onChange={(event) => setStroke({ dashGap: Number(event.target.value) })}/></label><label>Marcador inicial<select aria-label="Marcador inicial" value={styleState.style.markerStart ?? 'none'} onChange={(event) => setStroke({ markerStart: event.target.value as GraphicStrokeStyle['markerStart'] })}>{['none','arrow','circle','square'].map((value) => <option key={value} value={value}>{value === 'none' ? 'Ninguno' : value === 'arrow' ? 'Flecha' : value === 'circle' ? 'Círculo' : 'Cuadrado'}</option>)}</select></label><label>Marcador final<select aria-label="Marcador final" value={styleState.style.markerEnd ?? 'none'} onChange={(event) => setStroke({ markerEnd: event.target.value as GraphicStrokeStyle['markerEnd'] })}>{['none','arrow','circle','square'].map((value) => <option key={value} value={value}>{value === 'none' ? 'Ninguno' : value === 'arrow' ? 'Flecha' : value === 'circle' ? 'Círculo' : 'Cuadrado'}</option>)}</select></label><label>Tamaño de marcador<input aria-label="Tamaño de marcador" type="number" min="1" max="20" step="0.5" value={styleState.style.markerSize ?? 5} onChange={(event) => setStroke({ markerSize: Number(event.target.value) })}/></label></fieldset>}
    </aside></div>
    </section>
}
