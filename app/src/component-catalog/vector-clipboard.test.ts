import { afterEach, describe, expect, it } from 'vitest'
import { appendGraphicRepresentation, copyGraphicSelection, pasteGraphicClipboard, readVectorClipboard, replaceGraphicRepresentation, writeVectorClipboard } from './vector-clipboard'
import { splitSvgSubpaths } from './vector-geometry'
import type { SymbolDefinition } from './types'

const graphic = (patch: Partial<SymbolDefinition> = {}): SymbolDefinition => ({
  width: 90, height: 80, path: 'M 5 5 L 25 5', level: 3, primitives: [{ id: 'line-original', type: 'line', points: [10, 20, 30, 20], stroke: { width: 2, color: '#123456', dash: 'solid', lineCap: 'round', lineJoin: 'round' } }],
  mirrorX: false, mirrorY: false, portPositions: { P1: { x: 2, y: 5 } }, ...patch,
})

afterEach(() => writeVectorClipboard(null))

describe('portapapeles vectorial', () => {
  it('copia toda una representación con estilos y coordenadas y reasigna IDs gráficos al pegar', () => {
    const source = graphic()
    const pathId = splitSvgSubpaths(source.path)![0]!.id
    const all = copyGraphicSelection(source, ['line-original', `path:${pathId}`])
    expect(all?.kind).toBe('representation')
    writeVectorClipboard({ kind: 'representation', symbol: source })
    expect(readVectorClipboard()?.kind).toBe('representation')
    const pasted = pasteGraphicClipboard(graphic({ primitives: [], path: '' }), readVectorClipboard()!)
    expect(pasted.symbol.primitives[0]?.points).toEqual([10, 20, 30, 20])
    expect(pasted.symbol.primitives[0]?.id).not.toBe('line-original')
    expect(pasted.symbol.primitives[0]?.stroke?.color).toBe('#123456')
    expect(pasted.symbol.portPositions).toEqual({ P1: { x: 2, y: 5 } })
  })

  it('pega selección parcial en la posición original con nueva identidad y permite offset explícito', () => {
    const source = graphic()
    const copied = copyGraphicSelection(source, ['line-original'])!
    expect(copied.kind).toBe('selection')
    const pasted = pasteGraphicClipboard(graphic({ primitives: [], path: '' }), copied)
    expect(pasted.symbol.primitives[0]?.points).toEqual(source.primitives[0]?.points)
    expect(pasted.symbol.primitives[0]?.id).not.toBe('line-original')
    expect(pasteGraphicClipboard(graphic({ primitives: [], path: '' }), copied, 5).symbol.primitives[0]?.points).toEqual([15, 25, 35, 25])
  })

  it('reemplaza y agrega geometría en copias sin compartir IDs ni mutar fuentes', () => {
    const source = graphic()
    const target = graphic({ path: '', primitives: [{ id: 'target', type: 'circle', points: [2, 3, 8] }] })
    const replacement = replaceGraphicRepresentation(target, source)
    const appended = appendGraphicRepresentation(target, source)
    expect(replacement.primitives[0]?.id).not.toBe(source.primitives[0]?.id)
    expect(appended.primitives.map((item) => item.type)).toEqual(['circle', 'line'])
    expect(appended.path).toBe('')
    expect(appended.pathSubpaths?.map((item) => item.d)).toContain('M 5 5 L 25 5')
    appended.primitives[1]!.points[0] = 999
    expect(source.primitives[0]?.points[0]).toBe(10)
  })
})
