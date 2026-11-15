import { describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, currentRevision } from './catalog'
import { applyGraphicGroupStyle, applyGraphicSelectionStyle, graphicBounds, graphicSelectionLeaves, graphicSelectionStyle, groupDescendants, groupGraphicSelection, groupPathForChild, moveGraphicGroup, moveGraphicSelection, resizeGraphicGroup, transformedGroupBounds, ungroupGraphic } from './vector-groups'
import { assertValidCatalog } from './catalog'
import type { SymbolDefinition } from './types'

const symbol = (): SymbolDefinition => ({ width: 100, height: 80, path: '', mirrorX: false, mirrorY: false, primitives: [
  { id: 'circle', type: 'circle', points: [10, 10, 20] },
  { id: 'line-a', type: 'line', points: [0, 20, 10, 20] },
  { id: 'line-b', type: 'line', points: [30, 20, 40, 20] },
] })

describe('grupos vectoriales', () => {
  it('agrupa y desagrupa por referencia conservando primitivas e IDs originales', () => {
    const original = symbol()
    const grouped = groupGraphicSelection(original, ['circle', 'line-a', 'line-b'], 'g-main', 'Conjunto')
    expect(grouped.primitives.map((item) => item.id)).toEqual(['circle', 'line-a', 'line-b'])
    expect(grouped.groups?.[0]?.children).toHaveLength(3)
    expect(groupDescendants(grouped, 'g-main')).toHaveLength(3)
    expect(groupPathForChild(grouped, 'primitive', 'line-a').map((item) => item.id)).toEqual(['g-main'])
    expect(ungroupGraphic(grouped, 'g-main').groups).toEqual([])
  })

  it('admite grupos anidados y conserva la jerarquía al desagrupar', () => {
    const first = groupGraphicSelection(symbol(), ['line-a', 'line-b'], 'g-lines', 'Líneas')
    const nested = groupGraphicSelection(first, ['group:g-lines', 'circle'], 'g-symbol', 'Símbolo')
    expect(nested.groups?.find((item) => item.id === 'g-symbol')?.children.map((child) => child.type)).toEqual(['group', 'primitive'])
    expect(groupDescendants(nested, 'g-symbol').map((child) => child.id).sort()).toEqual(['circle', 'line-a', 'line-b'])
    const opened = ungroupGraphic(nested, 'g-symbol')
    expect(opened.groups?.find((item) => item.id === 'g-lines')).toBeTruthy()
  })

  it('mueve y escala vectorialmente, con proporción bloqueada por defecto', () => {
    const grouped = groupGraphicSelection(symbol(), ['circle', 'line-a'], 'g-main', 'Símbolo')
    const moved = moveGraphicGroup(grouped, 'g-main', 8, -3)
    expect(moved.groups?.[0]?.transform.x).toBe(8)
    const resized = resizeGraphicGroup(grouped, 'g-main', 20, 10)
    expect(resized.groups?.[0]?.transform.scaleX).toBe(resized.groups?.[0]?.transform.scaleY)
    const free = resizeGraphicGroup(grouped, 'g-main', 20, 10, false)
    expect(free.groups?.[0]?.transform.scaleX).not.toBe(free.groups?.[0]?.transform.scaleY)
    expect(transformedGroupBounds(moved.groups![0]!).x).toBe(grouped.groups![0]!.bounds.x + 8)
  })

  it('hereda estilo del grupo o lo aplica explícitamente sin tocar terminales', () => {
    const grouped = groupGraphicSelection(symbol(), ['circle', 'line-a'], 'g-main', 'Símbolo')
    const inherited = applyGraphicGroupStyle(grouped, 'g-main', { color: '#ff0000', opacity: 0.4 })
    expect(inherited.primitives[0]?.stroke).toBeUndefined()
    const applied = applyGraphicGroupStyle(inherited, 'g-main', { width: 3 }, true)
    expect(applied.primitives[0]?.stroke?.width).toBe(3)
    const catalog = structuredClone(DEFAULT_CATALOG)
    const revision = currentRevision(catalog.components.find((item) => item.id === 'generic.dc-source')!)
    revision.symbol = { ...revision.symbol, path: '', pathSubpaths: [], primitives: structuredClone(symbol().primitives), groups: structuredClone(grouped.groups) }
    expect(() => assertValidCatalog(catalog)).not.toThrow()
    expect(revision.ports.map((port) => port.id)).toEqual(['positive', 'negative'])
  })

  it('aplica una propiedad a todos los IDs seleccionados y conserva los demás valores de estilo', () => {
    const original = { ...symbol(), pathSubpaths: [
      { id: 'arc', d: 'M 10 10 A 5 5 0 1 0 20 10', offsetX: 0, offsetY: 0, stroke: { width: 2, color: '#ff0000', dash: 'dotted' as const, lineCap: 'square' as const, lineJoin: 'bevel' as const } },
      { id: 'mark', d: 'M 30 10 L 40 10', offsetX: 0, offsetY: 0 },
    ] }
    const selected = ['circle', 'line-a', 'path:arc', 'path:mark']
    const state = graphicSelectionStyle(original, selected, { width: 1.8, color: '#1d3c4d', dash: 'solid', lineCap: 'round', lineJoin: 'round' })
    expect(state.mixed).toContain('color')
    expect(state.mixed).toContain('width')
    const blue = applyGraphicSelectionStyle(original, selected, { color: '#0000ff' })
    expect(blue.primitives.filter((item) => ['circle', 'line-a'].includes(item.id)).every((item) => item.stroke?.color === '#0000ff')).toBe(true)
    expect(blue.pathSubpaths?.every((item) => item.stroke?.color === '#0000ff')).toBe(true)
    expect(blue.pathSubpaths?.[0]?.stroke).toMatchObject({ width: 2, dash: 'dotted', lineCap: 'square', lineJoin: 'bevel' })
    const thick = applyGraphicSelectionStyle(blue, selected, { width: 3 })
    expect(thick.primitives.filter((item) => ['circle', 'line-a'].includes(item.id)).every((item) => item.stroke?.width === 3)).toBe(true)
    expect(thick.pathSubpaths?.every((item) => item.stroke?.width === 3)).toBe(true)
  })

  it('aplica estilo y movimiento a grupos anidados y selecciones mixtas sin mover los hijos dos veces', () => {
    const initial = { ...symbol(), pathSubpaths: [{ id: 'path-a', d: 'M 5 5 L 15 5', offsetX: 0, offsetY: 0 }] }
    const inner = groupGraphicSelection(initial, ['circle', 'path:path-a'], 'g-inner', 'Interior')
    const outer = groupGraphicSelection(inner, ['group:g-inner', 'line-a'], 'g-outer', 'Exterior')
    const styled = applyGraphicSelectionStyle(outer, ['group:g-outer'], { color: '#0000ff', width: 3, opacity: 0.5 })
    expect(graphicSelectionLeaves(styled, ['group:g-outer'])).toHaveLength(3)
    expect(styled.groups?.find((item) => item.id === 'g-outer')?.style).toMatchObject({ color: '#0000ff', width: 3, opacity: 0.5 })
    expect(styled.primitives.filter((item) => ['circle', 'line-a'].includes(item.id)).every((item) => item.stroke?.color === '#0000ff' && item.stroke.width === 3 && item.stroke.opacity === 0.5)).toBe(true)
    const moved = moveGraphicSelection(styled, ['group:g-outer'], 7, 4)
    expect(moved.groups?.find((item) => item.id === 'g-outer')?.transform).toMatchObject({ x: 7, y: 4 })
    expect(moved.groups?.find((item) => item.id === 'g-inner')?.transform).toMatchObject({ x: 0, y: 0 })
    expect(moved.pathSubpaths?.[0]?.offsetX).toBe(0)
    const standalone = moveGraphicSelection(styled, ['group:g-inner', 'line-b'], 2, 1)
    expect(standalone.groups?.find((item) => item.id === 'g-inner')?.transform).toMatchObject({ x: 2, y: 1 })
    expect(standalone.primitives.find((item) => item.id === 'line-b')?.points).toEqual([32, 21, 42, 21])
  })

  it('mantiene color, opacidad, jerarquía e IDs tras serializar un grupo anidado', () => {
    const grouped = applyGraphicSelectionStyle(groupGraphicSelection(symbol(), ['circle', 'line-a'], 'g-main', 'Fuente'), ['group:g-main'], { color: '#0000ff', opacity: 0.6 })
    const restored = JSON.parse(JSON.stringify(grouped)) as SymbolDefinition
    expect(restored.groups?.[0]?.children.map((child) => child.id)).toEqual(['circle', 'line-a'])
    expect(restored.primitives.map((item) => item.id)).toEqual(['circle', 'line-a', 'line-b'])
    expect(restored.primitives.slice(0, 2).map((item) => item.stroke)).toEqual(expect.arrayContaining([expect.objectContaining({ color: '#0000ff', opacity: 0.6 })]))
  })

  it('desagrupa una selección transformada conservando coordenadas visibles, estilos y IDs', () => {
    const initial = { ...symbol(), pathSubpaths: [{ id: 'arc', d: 'M 10 10 A 5 5 0 1 0 20 10', offsetX: 0, offsetY: 0 }] }
    const grouped = groupGraphicSelection(initial, ['circle', 'path:arc'], 'g-transform', 'Conjunto')
    const moved = moveGraphicGroup(grouped, 'g-transform', 6, 4)
    const scaled = resizeGraphicGroup(moved, 'g-transform', 15, 15, true)
    const before = transformedGroupBounds(scaled.groups![0]!)
    const ungrouped = ungroupGraphic(scaled, 'g-transform')
    const path = ungrouped.pathSubpaths?.[0]
    const circle = ungrouped.primitives.find((item) => item.id === 'circle')
    expect(ungrouped.groups).toEqual([])
    expect(path?.id).toBe('arc')
    expect(path?.transform).toMatch(/^matrix\(/)
    expect(circle?.id).toBe('circle')
    expect(circle?.points).toEqual(initial.primitives[0]?.points)
    expect(circle?.transform).toMatch(/^matrix\(/)
    const pathBounds = graphicBounds(ungrouped, 'path', 'arc')!
    const circleBounds = graphicBounds(ungrouped, 'primitive', 'circle')!
    const x = Math.min(pathBounds.x, circleBounds.x), y = Math.min(pathBounds.y, circleBounds.y)
    expect(x).toBeCloseTo(before.x)
    expect(y).toBeCloseTo(before.y)
    expect(Math.max(pathBounds.x + pathBounds.width, circleBounds.x + circleBounds.width)).toBeCloseTo(before.x + before.width)
    expect(Math.max(pathBounds.y + pathBounds.height, circleBounds.y + circleBounds.height)).toBeCloseTo(before.y + before.height)
  })
})
