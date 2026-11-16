import { describe, expect, it } from 'vitest'
import { dia, shapes } from '@joint/core'
import { catalogRecordToSymbols } from './component-catalog/cad-adapter'
import { DEFAULT_CATALOG } from './component-catalog/catalog'
import { connectionFromLink, createComponentAtAnchor, createComponentCell } from './cad-operations'
import { deriveNetworks, parseProjectJson, type ComponentInstance, type ProjectDocument, type WireConnection } from './domain'

describe('flujo integrado CAD con JointJS y catálogo', () => {
  it('centra la instancia en el punto de inserción y conserva su posición/referencias al serializar', () => {
    const sourceRecord = DEFAULT_CATALOG.components.find((item) => item.id === 'generic.dc-source')!
    const definition = catalogRecordToSymbols(sourceRecord).find((item) => item.level === 3)!
    const anchor = { x: 520, y: 360 }
    const cell = createComponentAtAnchor(definition, anchor, { width: 2200, height: 1400 }, 'DC1', 'component-source-drop')
    const expectedPosition = { x: anchor.x - (definition.width ?? 90) / 2, y: anchor.y - (definition.height ?? 80) / 2 }
    expect(cell.position()).toEqual(expectedPosition)
    expect(cell.get('componentData')).toMatchObject({
      definitionId: sourceRecord.id,
      definitionRevisionId: sourceRecord.currentRevisionId,
      symbolLevel: 3,
      symbolVariantId: definition.variantId,
    })
    expect(cell.getPorts().map((port) => port.id)).toEqual(definition.ports.map((port) => port.id))

    const graph = new dia.Graph({}, { cellNamespace: shapes })
    graph.addCell(cell)
    const persisted = graph.toJSON()
    const reopened = new dia.Graph({}, { cellNamespace: shapes })
    reopened.fromJSON(persisted)
    const restored = reopened.getCell('component-source-drop') as dia.Element
    expect(restored.position()).toEqual(expectedPosition)
    expect(restored.get('componentData')).toMatchObject({ definitionId: sourceRecord.id, symbolLevel: 3, symbolVariantId: definition.variantId })
    expect(restored.getPorts().map((port) => port.id)).toEqual(definition.ports.map((port) => port.id))
  })

  it('crea hoja, inserta, conecta, mueve, rota, guarda y abre conservando topología y referencias entre hojas', () => {
    const resistorRecord = DEFAULT_CATALOG.components.find((item) => item.id === 'resistor')!
    const symbol = catalogRecordToSymbols(resistorRecord).find((item) => item.level === 3)!
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    const first = createComponentCell(symbol, 100, 120, 'R1', 'component-r1')
    const second = createComponentCell(symbol, 320, 120, 'R2', 'component-r2')
    graph.addCells([first, second])
    const link = new shapes.standard.Link({
      id: 'wire-r1-r2',
      source: { id: 'component-r1', port: symbol.ports[0]!.id },
      target: { id: 'component-r2', port: symbol.ports[1]!.id },
      router: { name: 'manhattan', args: { step: 20, padding: 12 } },
    })
    graph.addCell(link)
    const connection = connectionFromLink(graph, link)
    expect(connection).not.toBeNull()

    first.position(180, 220)
    first.rotate(90, true)
    const afterTransform = connectionFromLink(graph, link)!
    expect(afterTransform.source).toEqual({ elementId: 'component-r1', portId: symbol.ports[0]!.id })
    expect(afterTransform.target).toEqual({ elementId: 'component-r2', portId: symbol.ports[1]!.id })

    const secondSheet = new dia.Graph({}, { cellNamespace: shapes })
    secondSheet.addCell(createComponentCell(symbol, 40, 40, 'R3', 'component-r3'))
    const firstInstances: ComponentInstance[] = [first, second].map((cell) => {
      const position = cell.position()
      const data = cell.get('componentData') as { definitionId: string; definitionRevisionId: string; definitionVersion: string; symbolLevel: 1 | 2 | 3; symbolVariantId: string; tag: string }
      return { id: String(cell.id), definitionId: data.definitionId, definitionRevisionId: data.definitionRevisionId, definitionVersion: data.definitionVersion, symbolLevel: data.symbolLevel, symbolVariantId: data.symbolVariantId, tag: data.tag, x: position.x, y: position.y, rotation: cell.angle(), propertyOverrides: {} }
    })
    const secondCell = secondSheet.getCell('component-r3')!
    const secondData = secondCell.get('componentData') as { definitionId: string; tag: string }
    const secondPosition = secondCell.position()
    const secondInstances: ComponentInstance[] = [{ id: 'component-r3', definitionId: secondData.definitionId, tag: secondData.tag, x: secondPosition.x, y: secondPosition.y, rotation: 0, propertyOverrides: {} }]
    const connections: WireConnection[] = [afterTransform]
    const project: ProjectDocument = {
      schemaVersion: 1,
      drawingLevel: 3,
      id: 'integration-project',
      title: 'Prueba integrada',
      sheets: [
        { id: 'sheet-1', name: 'Hoja 1', drawingLevel: 3, pageSize: { width: 1600, height: 1000 } },
        { id: 'sheet-2', name: 'Hoja 2', drawingLevel: 3, pageSize: { width: 1600, height: 1000 } },
      ],
      activeSheetId: 'sheet-1',
      graph: graph.toJSON(),
      sheetGraphs: { 'sheet-1': graph.toJSON(), 'sheet-2': secondSheet.toJSON() },
      componentInstances: firstInstances,
      sheetComponentInstances: { 'sheet-1': firstInstances, 'sheet-2': secondInstances },
      connections,
      sheetConnections: { 'sheet-1': connections, 'sheet-2': [] },
      technicalReferences: [],
    }
    const restored = parseProjectJson(JSON.stringify(project))
    expect(restored.componentInstances.map((item) => item.id)).toEqual(['component-r1', 'component-r2'])
    expect(deriveNetworks(restored.connections)).toHaveLength(1)
    expect(restored.connections[0]).toMatchObject({ id: 'wire-r1-r2', source: afterTransform.source, target: afterTransform.target })

    const reopenedGraph = new dia.Graph({}, { cellNamespace: shapes })
    reopenedGraph.fromJSON(restored.sheetGraphs!['sheet-1']!)
    expect((reopenedGraph.getCell('component-r1') as dia.Element).position()).toEqual({ x: 180, y: 220 })
    expect((reopenedGraph.getCell('component-r1') as dia.Element).angle()).toBe(90)
    reopenedGraph.fromJSON(restored.sheetGraphs!['sheet-2']!)
    expect(reopenedGraph.getCell('component-r3')).toBeDefined()
    reopenedGraph.fromJSON(restored.sheetGraphs!['sheet-1']!)
    expect(reopenedGraph.getCell('component-r1')).toBeDefined()
    expect((reopenedGraph.getCell('wire-r1-r2') as dia.Link).get('source')).toEqual({ id: 'component-r1', port: symbol.ports[0]!.id })
  })

  it('deriva ATA y niveles de variantes reales del catálogo sin duplicar identidad maestra', () => {
    const resistor = DEFAULT_CATALOG.components.find((item) => item.id === 'resistor')!
    const record = structuredClone(resistor)
    const revision = record.revisions[0]!
    revision.ata = ['24', '26']
    revision.symbolVariants = [{ ...revision.symbol, path: 'M 20 20 H 70', level: 1, variantId: 'resistor-block' }]
    const variants = catalogRecordToSymbols(record)
    expect(variants).toHaveLength(2)
    expect(variants.map((item) => item.level)).toEqual([1, 3])
    expect(variants.every((item) => item.catalogComponentId === record.id && item.ata?.join(',') === '24,26')).toBe(true)
  })

  it('rechaza markup importado fuera de la plantilla gráfica segura', () => {
    const resistor = DEFAULT_CATALOG.components.find((item) => item.id === 'resistor')!
    const symbol = catalogRecordToSymbols(resistor)[0]!
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    graph.addCell(createComponentCell(symbol, 0, 0, 'R1', 'component-r1'))
    const project: ProjectDocument = {
      schemaVersion: 1, id: 'markup-project', title: 'Prueba', sheets: [{ id: 'sheet-1', name: 'Hoja 1', pageSize: { width: 100, height: 100 } }], activeSheetId: 'sheet-1', graph: graph.toJSON(),
      componentInstances: [{ id: 'component-r1', definitionId: 'resistor', tag: 'R1', x: 0, y: 0, rotation: 0, propertyOverrides: {} }], connections: [], technicalReferences: [],
    }
    const unsafe = structuredClone(project) as unknown as { graph: { cells: Array<Record<string, unknown>> } }
    const cell = unsafe.graph.cells[0]!
    const ports = cell.ports as { groups: Record<string, { markup: Array<{ tagName: string; selector: string }> }> }
    ports.groups.terminal!.markup = [{ tagName: 'script', selector: 'portBody' }]
    expect(() => parseProjectJson(JSON.stringify(unsafe))).toThrow(/markup SVG no permitido/)
  })
})
