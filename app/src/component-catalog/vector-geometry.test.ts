import { describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, assertValidCatalog } from './catalog'
import { catalogRecordToSymbols } from './cad-adapter'
import { DEFAULT_GRAPHIC_STROKE, boundsContained, boundsIntersect, linearPathNodes, serializeLinearPathNodes, splitSvgSubpaths, svgPathBounds } from './vector-geometry'
import { applyGraphicSelectionStyle, graphicBounds, groupGraphicSelection, moveGraphicGroup, moveGraphicSelection, resizeGraphicGroup } from './vector-groups'
import { createComponentCell } from '../cad-operations'

describe('geometría vectorial editable', () => {
  it('segmenta por comandos M conservando el texto original y asigna IDs estables', () => {
    const path = 'M 1 2 L 3 4 M 10 20 H 30'
    const first = splitSvgSubpaths(path)!
    expect(first).toHaveLength(2)
    expect(first.map((item) => item.d)).toEqual(['M 1 2 L 3 4', 'M 10 20 H 30'])
    expect(splitSvgSubpaths(path)?.map((item) => item.id)).toEqual(first.map((item) => item.id))
  })

  it('expone nodos para sintaxis lineal y deja curvas o rutas cerradas sin edición de nodos', () => {
    const nodes = linearPathNodes('M 1 2 h 3 v 4')!
    expect(nodes).toEqual([{ x: 1, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 6 }])
    expect(linearPathNodes('M 1 2 C 3 4 5 6 7 8')).toBeNull()
    expect(linearPathNodes('M 1 2 L 3 4 Z')).toBeNull()
    expect(linearPathNodes(serializeLinearPathNodes(nodes))).toEqual(nodes)
  })

  it('calcula bounds de círculos y rutas cerradas aunque no tengan nodos editables', () => {
    expect(svgPathBounds('M 10 10 A 10 10 0 1 1 10 30 A 10 10 0 1 1 10 10 Z')).toEqual({ x: 0, y: 10, width: 20, height: 20 })
    expect(svgPathBounds('M 10 10 C 30 10 30 30 50 30 Z')).toEqual({ x: 10, y: 10, width: 40, height: 20 })
    expect(linearPathNodes('M 10 10 C 30 10 30 30 50 30 Z')).toBeNull()
    const box = { x: 0, y: 0, width: 60, height: 40 }
    expect(boundsContained(svgPathBounds('M 10 10 C 30 10 30 30 50 30 Z')!, box)).toBe(true)
    expect(boundsIntersect(svgPathBounds('M 10 10 C 30 10 30 30 50 30 Z')!, box)).toBe(true)
    expect(svgPathBounds('M0 0 Q50 100 100 0')?.height).toBeCloseTo(50)
    expect(svgPathBounds('M0 0 Q50 100 100 0 T200 0')?.height).toBeGreaterThan(50)
    expect(svgPathBounds('M0 0 C10 20 30 20 40 0 S70 -20 80 0')?.height).toBeGreaterThan(20)
    expect(svgPathBounds('M0 0 S40 80 80 0')?.height).toBeCloseTo(35.5556, 3)
    expect(svgPathBounds('M 1e1 2e1 L 3e1 4e1')?.x).toBe(10)
  })

  it('incluye círculos, rutas curvas y grupos anidados transformados en bounds de área', () => {
    const symbol = {
      width: 100, height: 80, path: '', mirrorX: false, mirrorY: false,
      pathSubpaths: [{ id: 'circle-path', d: 'M 20 10 A 10 10 0 1 1 20 30 A 10 10 0 1 1 20 10 Z', offsetX: 0, offsetY: 0 }],
      primitives: [{ id: 'circle-shape', type: 'circle' as const, points: [40, 10, 20] }],
    }
    expect(graphicBounds(symbol, 'path', 'circle-path')).toEqual({ x: 10, y: 10, width: 20, height: 20 })
    expect(graphicBounds(symbol, 'primitive', 'circle-shape')).toEqual({ x: 40, y: 10, width: 20, height: 20 })
    const grouped = groupGraphicSelection(symbol, ['path:circle-path', 'circle-shape'], 'inner', 'Interno')
    const withExtra = { ...grouped, primitives: [...grouped.primitives, { id: 'extra', type: 'line' as const, points: [70, 10, 80, 10] }] }
    const nested = groupGraphicSelection(withExtra, ['group:inner', 'extra'], 'outer', 'Exterior')
    const moved = moveGraphicGroup(nested, 'outer', 5, -2)
    const scaled = resizeGraphicGroup(moved, 'outer', 40, 40)
    const transformedBounds = graphicBounds(scaled, 'primitive', 'circle-shape')!
    expect(transformedBounds.width).toBeLessThan(20)
    expect(transformedBounds.height).toBeLessThan(20)
    expect(transformedBounds.x).toBeGreaterThan(0)
  })

  it('mantiene intacta y mide la geometría original de la Fuente DC genérica', () => {
    const revision = DEFAULT_CATALOG.components.find((item) => item.id === 'generic.dc-source')!.revisions[0]!
    const original = revision.symbol.path
    const circle = splitSvgSubpaths(original)!.find((item) => item.d.includes(' A '))!
    const bounds = svgPathBounds(circle.d)!
    expect(bounds.x).toBeCloseTo(11, 1)
    expect(bounds.y).toBeCloseTo(40)
    expect(bounds.width).toBeCloseTo(34)
    expect(bounds.height).toBeCloseTo(34)
    expect(revision.symbol.path).toBe(original)
    expect(revision.ports.map((port) => port.id)).toEqual(['positive', 'negative'])
  })

  it('conserva estilos de trazos en round-trip del catálogo y la representación JointJS', () => {
    const catalog = structuredClone(DEFAULT_CATALOG)
    const revision = catalog.components[0]!.revisions[0]!
    revision.symbol.pathSubpaths = [{ id: 'part-a', d: 'M 1 2 L 5 6', offsetX: 0.1, offsetY: 0, stroke: { width: 3.4, color: '#123456', dash: 'dashed', lineCap: 'square', lineJoin: 'bevel' } }]
    const serialized = JSON.stringify(catalog)
    const restored = JSON.parse(serialized)
    assertValidCatalog(restored)
    const record = restored.components[0]!
    const symbol = catalogRecordToSymbols(record)[0]!
    expect(symbol.svgParts?.[0]?.stroke?.width).toBe(3.4)
    expect(symbol.svgParts?.[0]?.stroke?.dash).toBe('dashed')
    const cell = createComponentCell(symbol, 0, 0)
    expect(cell.get('markup')).toEqual([{ tagName: 'path', selector: 'vectorPart0' }])
    expect(cell.attr('vectorPart0/strokeDasharray')).toBe('6 4')
    expect(cell.attr('vectorPart0/transform')).toBe('translate(0.1 0)')
  })

  it('conserva óvalos y rotación de polígonos regulares en JSON y el adaptador CAD', () => {
    const masterBefore = JSON.stringify(DEFAULT_CATALOG)
    const catalog = structuredClone(DEFAULT_CATALOG)
    const revision = catalog.components[0]!.revisions[0]!
    revision.symbol.primitives = [
      { id: 'oval-test', type: 'circle', points: [10, 20, 40, 18], ellipse: true, stroke: { ...DEFAULT_GRAPHIC_STROKE, color: '#124578' } },
      { id: 'polygon-test', type: 'polyline', points: [20, 20, 40, 10, 60, 20, 60, 40, 20, 40], closed: true, regularPolygon: { sides: 5 }, rotation: 25 },
    ]
    const restored = JSON.parse(JSON.stringify(catalog))
    assertValidCatalog(restored)
    expect(restored.components[0]!.revisions[0]!.symbol.primitives[0]).toMatchObject({ ellipse: true, points: [10, 20, 40, 18] })
    expect(restored.components[0]!.revisions[0]!.symbol.primitives[1]).toMatchObject({ rotation: 25, regularPolygon: { sides: 5 } })
    const cad = catalogRecordToSymbols(restored.components[0]!)[0]!
    expect(cad.svgParts?.some((part) => part.d.includes('a 20 9'))).toBe(true)
    const rotatedPolygon = cad.svgParts?.find((part) => part.id === 'primitive-1')
    expect(rotatedPolygon?.d).toBeTruthy()
    expect(rotatedPolygon?.d).not.toContain('M 20 20 L 40 10')
    expect(JSON.stringify(DEFAULT_CATALOG)).toBe(masterBefore)
  })

  it('conserva color, grosor, opacidad y transformación de grupo en la representación SVG exportable', () => {
    const catalog = structuredClone(DEFAULT_CATALOG)
    const revision = catalog.components[0]!.revisions[0]!
    const initial = { ...revision.symbol, path: '', pathSubpaths: [{ id: 'arc', d: 'M 10 10 A 5 5 0 1 0 20 10', offsetX: 1, offsetY: 2 }], groups: [], primitives: [{ id: 'mark', type: 'line' as const, points: [20, 10, 25, 10] }] }
    const grouped = groupGraphicSelection(initial, ['path:arc', 'mark'], 'group-export', 'Grupo de prueba')
    const moved = moveGraphicSelection(grouped, ['group:group-export'], 3, 4)
    const styled = applyGraphicSelectionStyle(moved, ['group:group-export'], { color: '#0000ff', width: 3, opacity: 0.5 })
    revision.symbol = styled
    assertValidCatalog(catalog)
    const definition = catalogRecordToSymbols(catalog.components[0]!)[0]!
    const cell = createComponentCell(definition, 0, 0)
    expect(definition.svgParts).toHaveLength(2)
    expect(cell.attr('vectorPart0/stroke')).toBe('#0000ff')
    expect(cell.attr('vectorPart0/strokeWidth')).toBe(3)
    expect(cell.attr('vectorPart0/opacity')).toBe(0.5)
    expect(String(cell.attr('vectorPart0/transform'))).toContain('matrix(')
    expect(cell.attr('vectorPart1/stroke')).toBe('#0000ff')
    expect(cell.attr('vectorPart1/opacity')).toBe(0.5)
  })
})
