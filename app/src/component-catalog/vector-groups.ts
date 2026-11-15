import type { GraphicGroup, GraphicStrokeStyle, SymbolDefinition } from './types'
import { DEFAULT_GRAPHIC_STROKE, multiplySvgMatrices, parseSvgMatrix, serializeSvgMatrix, splitSvgSubpaths, svgPathBounds, transformBounds } from './vector-geometry'
import type { SvgMatrix } from './vector-geometry'

type GraphicChild = GraphicGroup['children'][number]
type GraphicLeaf = { type: 'primitive' | 'path'; id: string }
const clone = <T,>(value: T): T => structuredClone(value)

function ancestors(groups: GraphicGroup[], id: string, seen = new Set<string>()): GraphicGroup[] {
  if (seen.has(id)) throw new Error('La jerarquía de grupos contiene un ciclo.')
  const group = groups.find((item) => item.id === id)
  if (!group) throw new Error(`No existe el grupo ${id}.`)
  seen.add(id)
  const parent = groups.find((item) => item.children.some((child) => child.type === 'group' && child.id === id))
  return parent ? [...ancestors(groups, parent.id, seen), group] : [group]
}

export function groupDescendants(symbol: SymbolDefinition, groupId: string): GraphicLeaf[] {
  const group = symbol.groups?.find((item) => item.id === groupId)
  if (!group) return []
  return group.children.flatMap((child): GraphicLeaf[] => child.type === 'group' ? groupDescendants(symbol, child.id) : child.type === 'path' ? [{ type: 'path', id: child.id }] : [{ type: 'primitive', id: child.id }])
}

/** Resolve a visible selection to unique editable leaves. Selecting a group includes its descendants. */
export function graphicSelectionLeaves(symbol: SymbolDefinition, selectedIds: string[]): GraphicLeaf[] {
  const groups = symbol.groups ?? []
  const selectedGroups = selectedIds.filter((item) => item.startsWith('group:')).map((item) => item.slice(6))
  const selectedGroupSet = new Set(selectedGroups)
  const roots = selectedGroups.filter((id) => {
    let group = groups.find((item) => item.id === id)
    while (group) {
      const parent = groups.find((item) => item.children.some((child) => child.type === 'group' && child.id === group!.id))
      if (!parent) break
      if (selectedGroupSet.has(parent.id)) return false
      group = parent
    }
    return true
  })
  const leaves: GraphicLeaf[] = []
  const seen = new Set<string>()
  const add = (child: GraphicLeaf) => {
    const key = `${child.type}:${child.id}`
    if (!seen.has(key)) { seen.add(key); leaves.push(child) }
  }
  for (const id of roots) for (const child of groupDescendants(symbol, id)) add(child)
  const paths = symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []
  for (const id of selectedIds) {
    if (id.startsWith('group:') || id === '__base-path') continue
    if (id.startsWith('path:')) {
      const pathId = id.slice(5)
      if (paths.some((item) => item.id === pathId)) add({ type: 'path', id: pathId })
    } else if (symbol.primitives.some((item) => item.id === id)) add({ type: 'primitive', id })
  }
  return leaves
}

export function graphicSelectionStyle(symbol: SymbolDefinition, selectedIds: string[], fallback: GraphicStrokeStyle): { style: GraphicStrokeStyle; mixed: Array<keyof GraphicStrokeStyle> } {
  const groups = symbol.groups ?? []
  const leaves = graphicSelectionLeaves(symbol, selectedIds)
  const styles = leaves.map((leaf) => {
    const item = leaf.type === 'primitive' ? symbol.primitives.find((entry) => entry.id === leaf.id) : (symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []).find((entry) => entry.id === leaf.id)
    const inherited = groupPathForChild(symbol, leaf.type, leaf.id).reduce<Partial<GraphicStrokeStyle>>((style, group) => ({ ...style, ...group.style }), {})
    return { ...fallback, ...inherited, ...item?.stroke }
  })
  for (const id of selectedIds.filter((item) => item.startsWith('group:'))) {
    const group = groups.find((item) => item.id === id.slice(6))
    if (group) styles.push({ ...fallback, ...group.style })
  }
  if (!styles.length) return { style: fallback, mixed: [] }
  const keys: Array<keyof GraphicStrokeStyle> = ['color', 'width', 'dash', 'lineCap', 'lineJoin', 'opacity', 'fill', 'fillOpacity', 'dashLength', 'dashGap', 'markerStart', 'markerEnd', 'markerSize']
  const mixed = keys.filter((key) => styles.some((style) => style[key] !== styles[0]![key]))
  return { style: { ...fallback, ...styles[0] }, mixed }
}

export function applyGraphicSelectionStyle(symbol: SymbolDefinition, selectedIds: string[], style: Partial<GraphicStrokeStyle>): SymbolDefinition {
  if (!selectedIds.length) return symbol
  const groups = clone(symbol.groups ?? [])
  const selectedGroupIds = new Set(selectedIds.filter((item) => item.startsWith('group:')).map((item) => item.slice(6)))
  for (const group of groups) if (selectedGroupIds.has(group.id)) group.style = { ...group.style, ...style }
  const leaves = graphicSelectionLeaves(symbol, selectedIds)
  const primitiveIds = new Set(leaves.filter((item) => item.type === 'primitive').map((item) => item.id))
  const pathIds = new Set(leaves.filter((item) => item.type === 'path').map((item) => item.id))
  const paths = symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path)
  return {
    ...symbol,
    ...(paths ? { path: '', pathSubpaths: paths.map((item) => pathIds.has(item.id) ? { ...item, stroke: { ...fallbackStroke(symbol, item.stroke), ...style } } : item) } : {}),
    groups,
    primitives: symbol.primitives.map((item) => primitiveIds.has(item.id) ? { ...item, stroke: { ...fallbackStroke(symbol, item.stroke), ...style } } : item),
  }
}

function fallbackStroke(symbol: SymbolDefinition, current?: GraphicStrokeStyle): GraphicStrokeStyle {
  return { ...DEFAULT_GRAPHIC_STROKE, ...symbol.defaultStroke, ...current }
}

/** Move a mixed primitive/path/group selection as one vector operation. */
export function moveGraphicSelection(symbol: SymbolDefinition, selectedIds: string[], dx: number, dy: number): SymbolDefinition {
  const requestedGroups = new Set(selectedIds.filter((item) => item.startsWith('group:')).map((item) => item.slice(6)))
  const groupsInSelection = [...requestedGroups].filter((id) => {
    let group = (symbol.groups ?? []).find((item) => item.id === id)
    while (group) {
      const parent = (symbol.groups ?? []).find((item) => item.children.some((child) => child.type === 'group' && child.id === group!.id))
      if (!parent) break
      if (requestedGroups.has(parent.id)) return false
      group = parent
    }
    return true
  })
  const groupIds = new Set(groupsInSelection)
  const groups = clone(symbol.groups ?? [])
  for (const group of groups) if (groupIds.has(group.id)) { group.transform.x += dx; group.transform.y += dy }
  const leaves = graphicSelectionLeaves(symbol, selectedIds).filter((leaf) => !groupPathForChild(symbol, leaf.type, leaf.id).some((group) => requestedGroups.has(group.id)))
  const primitiveIds = new Set(leaves.filter((item) => item.type === 'primitive').map((item) => item.id))
  const pathIds = new Set(leaves.filter((item) => item.type === 'path').map((item) => item.id))
  return {
    ...symbol,
    groups,
    primitives: symbol.primitives.map((item) => {
      if (!primitiveIds.has(item.id)) return item
      if (item.transform) {
        const matrix = parseSvgMatrix(item.transform) ?? [1, 0, 0, 1, 0, 0]
        matrix[4] += dx; matrix[5] += dy
        return { ...item, transform: serializeSvgMatrix(matrix) }
      }
      const shiftCount = item.type === 'line' || item.type === 'polyline' ? item.points.length : 2
      return { ...item, points: item.points.map((value, index) => index < shiftCount ? value + (index % 2 ? dy : dx) : value) }
    }),
    pathSubpaths: (symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []).map((item) => {
      if (!pathIds.has(item.id)) return item
      if (item.transform) {
        const matrix = parseSvgMatrix(item.transform) ?? [1, 0, 0, 1, 0, 0]
        matrix[4] += dx; matrix[5] += dy
        return { ...item, transform: serializeSvgMatrix(matrix) }
      }
      return { ...item, offsetX: item.offsetX + dx, offsetY: item.offsetY + dy }
    }),
  }
}

export function groupTreeIds(symbol: SymbolDefinition, groupId: string): { groups: string[]; leaves: GraphicChild[] } {
  const groups: string[] = []
  const leaves: GraphicChild[] = []
  const visit = (id: string) => {
    const group = symbol.groups?.find((item) => item.id === id)
    if (!group || groups.includes(id)) return
    groups.push(id)
    for (const child of group.children) {
      if (child.type === 'group') visit(child.id)
      else leaves.push(child)
    }
  }
  visit(groupId)
  return { groups, leaves }
}

export function effectiveGroupStyle(symbol: SymbolDefinition, type: 'primitive' | 'path', id: string): GraphicGroup['style'] {
  return groupPathForChild(symbol, type, id).reduce<NonNullable<GraphicGroup['style']>>((style, group) => ({ ...style, ...group.style }), {})
}

export function groupRootIds(symbol: SymbolDefinition): string[] {
  const groups = symbol.groups ?? []
  const nested = new Set(groups.flatMap((group) => group.children.filter((child) => child.type === 'group').map((child) => child.id)))
  return groups.filter((group) => !nested.has(group.id)).map((group) => group.id)
}

export function graphicSelectionIds(symbol: SymbolDefinition): string[] {
  const groups = symbol.groups ?? []
  const nestedGroups = new Set(groups.flatMap((group) => group.children.filter((child) => child.type === 'group').map((child) => child.id)))
  const groupedLeaves = new Set(groups.flatMap((group) => group.children.filter((child) => child.type !== 'group').map((child) => `${child.type}:${child.id}`)))
  const paths = symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []
  return [
    ...groups.filter((group) => !nestedGroups.has(group.id)).map((group) => `group:${group.id}`),
    ...symbol.primitives.filter((item) => !groupedLeaves.has(`primitive:${item.id}`)).map((item) => item.id),
    ...paths.filter((item) => !groupedLeaves.has(`path:${item.id}`)).map((item) => `path:${item.id}`),
    ...(symbol.path && !splitSvgSubpaths(symbol.path) ? ['__base-path'] : []),
  ]
}

export function groupPathForChild(symbol: SymbolDefinition, type: 'primitive' | 'path', id: string): GraphicGroup[] {
  const find = (groupId: string, trail: GraphicGroup[]): GraphicGroup[] | null => {
    const group = (symbol.groups ?? []).find((item) => item.id === groupId)
    if (!group) return null
    const next = [...trail, group]
    if (group.children.some((child) => child.type === type && child.id === id)) return next
    for (const child of group.children.filter((item) => item.type === 'group')) {
      const result = find(child.id, next)
      if (result) return result
    }
    return null
  }
  const nested = new Set((symbol.groups ?? []).flatMap((group) => group.children.filter((child) => child.type === 'group').map((child) => child.id)))
  for (const group of (symbol.groups ?? []).filter((item) => !nested.has(item.id))) {
    const path = find(group.id, [])
    if (path) return path
  }
  return []
}

function boundsFor(symbol: SymbolDefinition, children: GraphicChild[]): GraphicGroup['bounds'] {
  const boxes: Array<{ x: number; y: number; width: number; height: number }> = []
  for (const child of children) {
    if (child.type === 'group') {
      const group = symbol.groups?.find((item) => item.id === child.id)
      if (group) boxes.push(transformedGroupBounds(group))
    } else if (child.type === 'primitive') {
      const bounds = graphicBounds(symbol, 'primitive', child.id)
      if (bounds) boxes.push(bounds)
    } else {
      const bounds = graphicBounds(symbol, 'path', child.id)
      if (bounds) boxes.push(bounds)
    }
  }
  if (!boxes.length) return { x: 0, y: 0, width: 1, height: 1 }
  const x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width)), bottom = Math.max(...boxes.map((box) => box.y + box.height))
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) }
}

export function groupGraphicSelection(symbol: SymbolDefinition, selectedIds: string[], id: string, name: string): SymbolDefinition {
  const groups = clone(symbol.groups ?? [])
  const children: GraphicChild[] = selectedIds.map((selected) => {
    if (selected.startsWith('group:')) return { type: 'group', id: selected.slice(6) }
    if (selected.startsWith('path:')) return { type: 'path', id: selected.slice(5) }
    return { type: 'primitive', id: selected }
  })
  if (children.length < 2) throw new Error('Selecciona al menos dos figuras para agrupar.')
  const valid = children.every((child) => child.type === 'group' ? groups.some((item) => item.id === child.id) : child.type === 'path' ? (symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []).some((item) => item.id === child.id) : symbol.primitives.some((item) => item.id === child.id))
  if (!valid) throw new Error('La selección contiene figuras que ya no existen.')
  const selectedKeys = new Set(children.map((child) => `${child.type}:${child.id}`))
  for (const other of groups) other.children = other.children.filter((child) => !selectedKeys.has(`${child.type}:${child.id}`))
  const group: GraphicGroup = { id, name, children, bounds: boundsFor(symbol, children), transform: { x: 0, y: 0, scaleX: 1, scaleY: 1 }, kind: 'fixed' }
  return { ...symbol, groups: [...groups, group] }
}

export function ungroupGraphic(symbol: SymbolDefinition, groupId: string): SymbolDefinition {
  const nextSymbol = clone(symbol)
  const groups = clone(nextSymbol.groups ?? [])
  const group = groups.find((item) => item.id === groupId)
  if (!group) return symbol
  const matrix = graphicGroupMatrix(group)
  const identity = matrix.every((value, index) => value === [1, 0, 0, 1, 0, 0][index])
  const groupStroke = group.style ?? {}
  for (const child of group.children) {
    if (child.type === 'group') {
      const nested = groups.find((item) => item.id === child.id)
      if (!nested) continue
      const combined = multiplySvgMatrices(matrix, graphicGroupMatrix(nested))
      nested.transform = {
        scaleX: combined[0], scaleY: combined[3],
        x: combined[4] - (1 - combined[0]) * (nested.bounds.x + nested.bounds.width / 2),
        y: combined[5] - (1 - combined[3]) * (nested.bounds.y + nested.bounds.height / 2),
      }
      nested.style = { ...groupStroke, ...nested.style }
    } else if (child.type === 'path') {
      const path = (nextSymbol.pathSubpaths ?? splitSvgSubpaths(nextSymbol.path) ?? []).find((item) => item.id === child.id)
      if (!path) continue
      const transform = identity ? path.transform : serializeSvgMatrix(multiplySvgMatrices(matrix, parseSvgMatrix(path.transform) ?? [1, 0, 0, 1, 0, 0]))
      const stroke = Object.keys(groupStroke).length ? { ...fallbackStroke(nextSymbol, path.stroke), ...groupStroke, ...path.stroke } : path.stroke
      const next = { ...path, ...(transform ? { transform } : {}), ...(stroke ? { stroke } : {}) }
      if (!nextSymbol.pathSubpaths) { nextSymbol.pathSubpaths = splitSvgSubpaths(nextSymbol.path) ?? []; nextSymbol.path = '' }
      const pathIndex = nextSymbol.pathSubpaths.findIndex((item) => item.id === child.id)
      if (pathIndex >= 0) nextSymbol.pathSubpaths[pathIndex] = next
    } else {
      const primitive = nextSymbol.primitives.find((item) => item.id === child.id)
      if (!primitive) continue
      const transform = identity ? primitive.transform : serializeSvgMatrix(multiplySvgMatrices(matrix, parseSvgMatrix(primitive.transform) ?? [1, 0, 0, 1, 0, 0]))
      const stroke = Object.keys(groupStroke).length ? { ...fallbackStroke(nextSymbol, primitive.stroke), ...groupStroke, ...primitive.stroke } : primitive.stroke
      const index = nextSymbol.primitives.findIndex((item) => item.id === child.id)
      nextSymbol.primitives[index] = { ...primitive, ...(transform ? { transform } : {}), ...(stroke ? { stroke } : {}) }
    }
  }
  const parent = groups.find((item) => item.children.some((child) => child.type === 'group' && child.id === groupId))
  if (parent) parent.children = parent.children.flatMap((child) => child.type === 'group' && child.id === groupId ? clone(group.children) : [child])
  return { ...nextSymbol, groups: groups.filter((item) => item.id !== groupId) }
}

export function graphicGroupMatrix(group: GraphicGroup): SvgMatrix {
  const centerX = group.bounds.x + group.bounds.width / 2, centerY = group.bounds.y + group.bounds.height / 2
  return [group.transform.scaleX, 0, 0, group.transform.scaleY, (1 - group.transform.scaleX) * centerX + group.transform.x, (1 - group.transform.scaleY) * centerY + group.transform.y]
}

export function moveGraphicGroup(symbol: SymbolDefinition, groupId: string, dx: number, dy: number): SymbolDefinition {
  const groups = clone(symbol.groups ?? [])
  const group = groups.find((item) => item.id === groupId)
  if (!group) return symbol
  group.transform.x += dx; group.transform.y += dy
  return { ...symbol, groups }
}

export function resizeGraphicGroup(symbol: SymbolDefinition, groupId: string, width: number, height: number, proportional = true): SymbolDefinition {
  const groups = clone(symbol.groups ?? [])
  const group = groups.find((item) => item.id === groupId)
  if (!group || width <= 0 || height <= 0) return symbol
  const sx = width / group.bounds.width, sy = height / group.bounds.height
  if (proportional) { const ratio = Math.min(sx, sy); group.transform.scaleX = ratio; group.transform.scaleY = ratio }
  else { group.transform.scaleX = sx; group.transform.scaleY = sy }
  return { ...symbol, groups }
}

export function groupStyleChain(symbol: SymbolDefinition, groupId: string): GraphicGroup[] {
  return ancestors(symbol.groups ?? [], groupId)
}

export function applyGraphicGroupStyle(symbol: SymbolDefinition, groupId: string, style: Partial<GraphicStrokeStyle> & { opacity?: number }, applyToAll = false): SymbolDefinition {
  const groups = clone(symbol.groups ?? [])
  const group = groups.find((item) => item.id === groupId)
  if (!group) return symbol
  group.style = { ...group.style, ...style }
  if (!applyToAll) return { ...symbol, groups }
  const descendants = groupDescendants(symbol, groupId)
  const primitiveIds = new Set(descendants.filter((item) => item.type === 'primitive').map((item) => item.id))
  const pathIds = new Set(descendants.filter((item) => item.type === 'path').map((item) => item.id))
  const stroke = Object.fromEntries(Object.entries(style).filter(([key]) => key !== 'opacity')) as Partial<GraphicStrokeStyle>
  return { ...symbol, groups, primitives: symbol.primitives.map((item) => primitiveIds.has(item.id) ? { ...item, stroke: { ...(item.stroke ?? { width: 1.8, color: '#1d3c4d', dash: 'solid', lineCap: 'round', lineJoin: 'round' }), ...stroke } } : item), pathSubpaths: symbol.pathSubpaths?.map((item) => pathIds.has(item.id) ? { ...item, stroke: { ...(item.stroke ?? { width: 1.8, color: '#1d3c4d', dash: 'solid', lineCap: 'round', lineJoin: 'round' }), ...stroke } } : item) }
}

export function transformedGroupBounds(group: GraphicGroup): GraphicGroup['bounds'] {
  const x = group.bounds.x + group.transform.x + (1 - group.transform.scaleX) * group.bounds.width / 2
  const y = group.bounds.y + group.transform.y + (1 - group.transform.scaleY) * group.bounds.height / 2
  const width = group.bounds.width * group.transform.scaleX, height = group.bounds.height * group.transform.scaleY
  return { x, y, width, height }
}

export function transformGroupBounds(bounds: GraphicGroup['bounds'], groups: GraphicGroup[]): GraphicGroup['bounds'] {
  let result = { ...bounds }
  for (const group of groups) {
    const centerX = group.bounds.x + group.bounds.width / 2, centerY = group.bounds.y + group.bounds.height / 2
    result = {
      x: centerX + (result.x - centerX) * group.transform.scaleX + group.transform.x,
      y: centerY + (result.y - centerY) * group.transform.scaleY + group.transform.y,
      width: result.width * group.transform.scaleX,
      height: result.height * group.transform.scaleY,
    }
  }
  return result
}

export function graphicBounds(symbol: SymbolDefinition, type: 'primitive' | 'path', id: string): GraphicGroup['bounds'] | null {
  let bounds: GraphicGroup['bounds'] | null = null
  if (type === 'primitive') {
    const primitive = symbol.primitives.find((item) => item.id === id)
    if (!primitive) return null
    const [x = 0, y = 0, a = 0, b = 0] = primitive.points
    if (primitive.type === 'circle') bounds = { x, y, width: a, height: primitive.ellipse ? b : a }
    else if (primitive.type === 'line' || primitive.type === 'polyline') {
      const raw = primitive.points
      const rotated = primitive.rotation && primitive.regularPolygon ? (() => { const xValues = raw.filter((_, index) => index % 2 === 0), yValues = raw.filter((_, index) => index % 2 === 1), cx = (Math.min(...xValues) + Math.max(...xValues)) / 2, cy = (Math.min(...yValues) + Math.max(...yValues)) / 2, radians = primitive.rotation! * Math.PI / 180; return raw.map((_, index) => { const pair = index - index % 2, px = raw[pair]! - cx, py = raw[pair + 1]! - cy; return index % 2 === 0 ? cx + px * Math.cos(radians) - py * Math.sin(radians) : cy + px * Math.sin(radians) + py * Math.cos(radians) }) })() : raw
      const xs = rotated.filter((_, index) => index % 2 === 0), ys = rotated.filter((_, index) => index % 2 === 1)
      if (!xs.length || !ys.length) return null
      const left = Math.min(...xs), top = Math.min(...ys)
      bounds = { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top }
    } else bounds = { x, y, width: a, height: primitive.type === 'rect' ? b : 0 }
    bounds = transformBounds(bounds, parseSvgMatrix(primitive.transform))
  } else {
    const path = (symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []).find((item) => item.id === id)
    if (!path) return null
    const parsed = svgPathBounds(path.d)
    if (!parsed) return null
    bounds = transformBounds({ ...parsed, x: parsed.x + path.offsetX, y: parsed.y + path.offsetY }, parseSvgMatrix(path.transform))
  }
  return transformGroupBounds(bounds, groupPathForChild(symbol, type, id))
}
