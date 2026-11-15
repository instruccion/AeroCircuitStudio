import type { GraphicGroup, SvgPathSubpath, SymbolDefinition } from './types'
import { splitSvgSubpaths } from './vector-geometry'
import { groupTreeIds } from './vector-groups'

export type VectorClipboard =
  | { kind: 'representation'; symbol: SymbolDefinition }
  | { kind: 'selection'; primitives: SymbolDefinition['primitives']; pathSubpaths: SvgPathSubpath[]; path: string; groups?: GraphicGroup[] }

let internalClipboard: VectorClipboard | null = null

const clone = <T,>(value: T): T => structuredClone(value)
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`
const reidentify = (symbol: SymbolDefinition): SymbolDefinition => {
  const base = clone(symbol)
  delete base.pathSubpaths
  delete base.svgParts
  const paths = symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path)
  const primitiveIds = new Map(symbol.primitives.map((item) => [item.id, newId('shape')]))
  const pathIds = new Map((paths ?? []).map((item) => [item.id, newId('path')]))
  const groupIds = new Map((symbol.groups ?? []).map((item) => [item.id, newId('group')]))
  return {
    ...base,
    path: paths ? '' : symbol.path,
    primitives: symbol.primitives.map((item) => ({ ...clone(item), id: primitiveIds.get(item.id)! })),
    ...(paths ? { pathSubpaths: paths.map((item) => ({ ...clone(item), id: pathIds.get(item.id)! })) } : {}),
    ...(symbol.svgParts ? { svgParts: symbol.svgParts.map((item) => ({ ...clone(item), id: newId('svg-part') })) } : {}),
    ...(symbol.groups ? { groups: symbol.groups.map((group) => ({ ...clone(group), id: groupIds.get(group.id)!, children: group.children.map((child) => ({ ...child, id: child.type === 'group' ? groupIds.get(child.id)! : child.type === 'path' ? pathIds.get(child.id)! : primitiveIds.get(child.id)! })) })) } : {}),
  }
}

export function writeVectorClipboard(value: VectorClipboard | null): void {
  internalClipboard = value ? clone(value) : null
}

export function readVectorClipboard(): VectorClipboard | null {
  return internalClipboard ? clone(internalClipboard) : null
}

export function copyGraphicSelection(symbol: SymbolDefinition, selected: string[], includeWholeRepresentation = true): VectorClipboard | null {
  if (!selected.length) return null
  const paths = symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []
  const groups = symbol.groups ?? []
  const childGroupIds = new Set(groups.flatMap((group) => group.children.filter((child) => child.type === 'group').map((child) => child.id)))
  const allIds = [
    ...groups.filter((group) => !childGroupIds.has(group.id)).map((group) => `group:${group.id}`),
    ...symbol.primitives.map((item) => item.id),
    ...paths.map((item) => `path:${item.id}`),
    ...(symbol.path && !splitSvgSubpaths(symbol.path) ? ['__base-path'] : []),
  ]
  if (includeWholeRepresentation && allIds.length > 0 && allIds.every((id) => selected.includes(id)) && selected.length === allIds.length) {
    return { kind: 'representation', symbol: clone(symbol) }
  }
  const selectedGroupIds = selected.filter((item) => item.startsWith('group:')).map((item) => item.slice(6))
  const includedGroupIds = new Set<string>()
  const primitiveIds = new Set(selected.filter((item) => !item.startsWith('group:') && !item.startsWith('path:') && item !== '__base-path'))
  const pathIds = new Set(selected.filter((item) => item.startsWith('path:')).map((item) => item.slice(5)))
  for (const groupId of selectedGroupIds) {
    const subtree = groupTreeIds(symbol, groupId)
    subtree.groups.forEach((id) => includedGroupIds.add(id))
    for (const child of subtree.leaves) {
      if (child.type === 'path') pathIds.add(child.id)
      else primitiveIds.add(child.id)
    }
  }
  const primitives = symbol.primitives.filter((item) => primitiveIds.has(item.id))
  const pathSubpaths = paths.filter((item) => pathIds.has(item.id))
  const copiedGroups = groups.filter((group) => includedGroupIds.has(group.id)).map(clone)
  const path = selected.includes('__base-path') ? symbol.path : ''
  if (!primitives.length && !pathSubpaths.length && !path && !copiedGroups.length) return null
  return { kind: 'selection', primitives: clone(primitives), pathSubpaths: clone(pathSubpaths), path, ...(copiedGroups.length ? { groups: copiedGroups } : {}) }
}

export function pasteGraphicClipboard(target: SymbolDefinition, clipboard: VectorClipboard, offset = 0): { symbol: SymbolDefinition; selectedIds: string[] } {
  if (clipboard.kind === 'representation') {
    const pasted = reidentify(clipboard.symbol)
    const dx = offset, dy = offset
    const shifted = {
      ...pasted,
      level: target.level,
      primitives: pasted.primitives.map((item) => ({ ...item, points: item.points.map((value, index) => index < (item.type === 'line' || item.type === 'polyline' ? item.points.length : 2) ? value + (index % 2 ? dy : dx) : value) })),
      ...(pasted.pathSubpaths ? { pathSubpaths: pasted.pathSubpaths.map((item) => ({ ...item, offsetX: item.offsetX + dx, offsetY: item.offsetY + dy })) } : {}),
    }
    const paths = shifted.pathSubpaths ?? splitSvgSubpaths(shifted.path) ?? []
    return { symbol: shifted, selectedIds: [...shifted.primitives.map((item) => item.id), ...paths.map((item) => `path:${item.id}`), ...(shifted.path && !paths.length ? ['__base-path'] : [])] }
  }
  const primitiveIds = new Map(clipboard.primitives.map((item) => [item.id, newId('shape')]))
  const oldPaths = clipboard.pathSubpaths.map((item) => item.id)
  const pathIds = new Map(oldPaths.map((id) => [id, newId('path')]))
  const groupIds = new Map((clipboard.groups ?? []).map((item) => [item.id, newId('group')]))
  const primitives = clipboard.primitives.map((item) => {
    const copy = { ...clone(item), id: primitiveIds.get(item.id)! }
    const count = item.type === 'line' || item.type === 'polyline' ? item.points.length : 2
    return { ...copy, points: copy.points.map((value, index) => index < count ? value + offset : value) }
  })
  const copiedPaths = [...clipboard.pathSubpaths, ...(clipboard.path ? [{ id: newId('path'), d: clipboard.path, offsetX: 0, offsetY: 0 }] : [])]
  const paths = copiedPaths.map((item) => ({ ...clone(item), id: pathIds.get(item.id) ?? newId('path'), offsetX: item.offsetX + offset, offsetY: item.offsetY + offset }))
  const existingPaths = target.pathSubpaths ?? splitSvgSubpaths(target.path) ?? (target.path ? [{ id: newId('path'), d: target.path, offsetX: 0, offsetY: 0 }] : [])
  const groups = (clipboard.groups ?? []).map((group) => ({ ...clone(group), id: groupIds.get(group.id)!, transform: { ...group.transform, x: group.transform.x + offset, y: group.transform.y + offset }, children: group.children.map((child) => ({ ...child, id: child.type === 'group' ? groupIds.get(child.id)! : child.type === 'path' ? pathIds.get(child.id)! : primitiveIds.get(child.id)! })) }))
  const nextSymbol = { ...target, path: '', pathSubpaths: [...clone(existingPaths), ...paths], primitives: [...clone(target.primitives), ...primitives], ...(groups.length ? { groups: [...(target.groups ?? []), ...groups] } : {}) }
  return { symbol: nextSymbol, selectedIds: [...(groups.filter((group) => !groups.some((parent) => parent.children.some((child) => child.type === 'group' && child.id === group.id))).map((group) => `group:${group.id}`)), ...(!groups.length ? [...primitives.map((item) => item.id), ...paths.map((item) => `path:${item.id}`), ...(clipboard.path ? ['__base-path'] : [])] : [])] }
}

export function appendGraphicRepresentation(target: SymbolDefinition, source: SymbolDefinition): SymbolDefinition {
  const sourceCopy = reidentify(source)
  const fallbackPath = (d: string): SvgPathSubpath[] => d ? [{ id: newId('path'), d, offsetX: 0, offsetY: 0 }] : []
  const sourcePaths = sourceCopy.pathSubpaths ?? splitSvgSubpaths(sourceCopy.path) ?? fallbackPath(sourceCopy.path)
  const targetPaths = target.pathSubpaths ?? splitSvgSubpaths(target.path) ?? fallbackPath(target.path)
  const paths = [...clone(targetPaths), ...clone(sourcePaths)]
  return {
    ...target,
    primitives: [...clone(target.primitives), ...sourceCopy.primitives],
    path: '',
    ...(paths.length ? { pathSubpaths: paths } : {}),
    defaultStroke: target.defaultStroke ?? sourceCopy.defaultStroke,
  }
}

export function replaceGraphicRepresentation(target: SymbolDefinition, source: SymbolDefinition): SymbolDefinition {
  const replacement = reidentify(source)
  return { ...replacement, level: target.level }
}

export function removeGraphicSelection(symbol: SymbolDefinition, selected: string[]): SymbolDefinition {
  const groupIds = selected.filter((item) => item.startsWith('group:')).map((item) => item.slice(6))
  const removedGroups = new Set<string>(groupIds)
  const removedPrimitives = new Set(selected.filter((item) => !item.startsWith('group:') && !item.startsWith('path:') && item !== '__base-path'))
  const removedPaths = new Set(selected.filter((item) => item.startsWith('path:')).map((item) => item.slice(5)))
  for (const id of groupIds) {
    const subtree = groupTreeIds(symbol, id)
    subtree.groups.forEach((groupId) => removedGroups.add(groupId))
    for (const child of subtree.leaves) {
      if (child.type === 'path') removedPaths.add(child.id)
      else removedPrimitives.add(child.id)
    }
  }
  const paths = symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []
  if (selected.includes('__base-path')) return { ...symbol, path: '', primitives: symbol.primitives.filter((item) => !removedPrimitives.has(item.id)), groups: (symbol.groups ?? []).filter((group) => !removedGroups.has(group.id)) }
  const remaining = paths.filter((item) => !removedPaths.has(item.id))
  const removesPath = paths.some((item) => removedPaths.has(item.id))
  let groups = (symbol.groups ?? []).filter((group) => !removedGroups.has(group.id)).map((group) => ({ ...group, children: group.children.filter((child) => child.type === 'group' ? !removedGroups.has(child.id) : child.type === 'path' ? !removedPaths.has(child.id) : !removedPrimitives.has(child.id)) }))
  while (groups.some((group) => group.children.length === 0)) {
    const emptyIds = new Set(groups.filter((group) => group.children.length === 0).map((group) => group.id))
    groups = groups.filter((group) => !emptyIds.has(group.id)).map((group) => ({ ...group, children: group.children.filter((child) => child.type !== 'group' || !emptyIds.has(child.id)) }))
  }
  return {
    ...symbol,
    primitives: symbol.primitives.filter((item) => !removedPrimitives.has(item.id)),
    groups,
    ...(removesPath ? { path: remaining.length ? symbol.path : '', pathSubpaths: remaining } : {}),
  }
}
