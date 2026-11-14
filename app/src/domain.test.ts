import { describe, expect, it } from 'vitest'
import { dia, shapes } from '@joint/core'
import { deriveNetworks, filterSymbolDefinitions, isPortCompatible, parseProjectJson, reflectPortLayout, removeCellsAndIncidentWires, SYMBOL_TEST_FIXTURES } from './domain'

describe('modelo semántico del esquema', () => {
  it('define seis símbolos geométricos originales con terminales identificadas y valores desconocidos', () => {
    expect(SYMBOL_TEST_FIXTURES).toHaveLength(6)
    for (const definition of SYMBOL_TEST_FIXTURES) {
      expect(definition.svgPath).toMatch(/^M /)
      expect(definition.ports.map((port) => port.id)).toEqual(expect.arrayContaining([expect.any(String), expect.any(String)]))
      expect(new Set(definition.ports.map((port) => port.id)).size).toBe(definition.ports.length)
      expect(definition.validationStatus).toBe('unvalidated')
      expect(definition.behaviorModelRef).toBeNull()
    }
    expect(SYMBOL_TEST_FIXTURES.find((item) => item.id === 'resistor')?.properties.resistance).toBeNull()
  })

  it('rechaza unión entre dominios diferentes y permite terminales eléctricos compatibles', () => {
    const power = SYMBOL_TEST_FIXTURES[0].ports[0]
    const signal = { ...power, domain: 'electrical_signal' as const }
    expect(isPortCompatible(power, SYMBOL_TEST_FIXTURES[1].ports[0])).toBe(true)
    expect(isPortCompatible(power, signal)).toBe(false)
  })

  it('filtra variantes de símbolo por nivel y ATA sin convertir el nivel en zoom', () => {
    const variants = [
      { ...SYMBOL_TEST_FIXTURES[0], id: 'block', level: 1 as const, ata: ['24'] },
      { ...SYMBOL_TEST_FIXTURES[0], id: 'scheme', level: 2 as const, ata: ['24'] },
      { ...SYMBOL_TEST_FIXTURES[0], id: 'system', level: 3 as const, ata: ['33'] },
    ]
    expect(filterSymbolDefinitions(variants, { level: 1, ata: '24', category: 'Todas', query: '' }).map((item) => item.id)).toEqual(['block'])
    expect(filterSymbolDefinitions(variants, { level: 3, ata: '24', category: 'Todas', query: '' })).toEqual([])
  })

  it('refleja posición gráfica de terminales sin cambiar su identidad', () => {
    const ports = [{ id: 'P1', label: 'P1', domain: 'hydraulic' as const, direction: 'inout' as const, x: 10, y: 20 }]
    const mirrored = reflectPortLayout(ports, 100, 80, true, false)
    expect(mirrored[0]).toMatchObject({ id: 'P1', x: 90, y: 20 })
    expect(ports[0]).toMatchObject({ id: 'P1', x: 10, y: 20 })
  })

  it('mantiene nets separados cuando las rutas solo se cruzan visualmente', () => {
    const crossingWires = [
      { id: 'horizontal', source: { elementId: 'a', portId: 'p1' }, target: { elementId: 'b', portId: 'p2' }, domain: 'electrical_power' as const, route: 'orthogonal' as const },
      { id: 'vertical', source: { elementId: 'c', portId: 'p1' }, target: { elementId: 'd', portId: 'p2' }, domain: 'electrical_power' as const, route: 'orthogonal' as const },
    ]
    expect(deriveNetworks(crossingWires)).toHaveLength(2)
  })

  it('une enlaces únicamente a través del puerto de una unión explícita', () => {
    const networks = deriveNetworks([
      { id: 'w-1', source: { elementId: 'component-a', portId: 'p1' }, target: { elementId: 'j-1', portId: 'junction' }, domain: 'electrical_power', route: 'orthogonal' },
      { id: 'w-2', source: { elementId: 'component-b', portId: 'p2' }, target: { elementId: 'j-1', portId: 'junction' }, domain: 'electrical_power', route: 'orthogonal' },
    ])
    expect(networks).toHaveLength(1)
    expect(networks[0].wireIds).toEqual(['w-1', 'w-2'])
    expect(networks[0].junctionIds).toEqual(['j-1'])
  })

  it('conserva referencias terminales después de mover, rotar y serializar', () => {
    const graph = new dia.Graph()
    const part = new shapes.standard.Rectangle({ id: 'part-1', position: { x: 20, y: 30 }, ports: { items: [{ id: 'terminal-a' }] } })
    const end = new shapes.standard.Rectangle({ id: 'part-2', ports: { items: [{ id: 'terminal-b' }] } })
    const wire = new shapes.standard.Link({ id: 'wire-1', source: { id: 'part-1', port: 'terminal-a' }, target: { id: 'part-2', port: 'terminal-b' } })
    graph.addCells([part, end, wire])
    part.position(120, 180)
    part.rotate(90, true)
    const json = graph.toJSON()
    const restored = new dia.Graph({}, { cellNamespace: shapes })
    restored.fromJSON(json)
    const restoredWire = restored.getCell('wire-1') as dia.Link
    expect(restoredWire.get('source')).toEqual({ id: 'part-1', port: 'terminal-a' })
    expect(restoredWire.get('target')).toEqual({ id: 'part-2', port: 'terminal-b' })
    expect((restored.getCell('part-1') as dia.Element).position()).toEqual({ x: 120, y: 180 })
    expect((restored.getCell('part-1') as dia.Element).angle()).toBe(90)
  })

  it('rechaza JSON incompleto y acepta un proyecto válido sin perder topología', () => {
    expect(() => parseProjectJson('{"schemaVersion":9}')).toThrow(/incompatible/)
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    graph.addCells([
      new shapes.standard.Path({ id: 'a', ports: { items: [{ id: 'terminal-1' }, { id: 'terminal-2' }] }, componentData: { definitionId: 'resistor', ports: [{ id: 'terminal-1', label: '1', domain: 'electrical_power', direction: 'inout' }, { id: 'terminal-2', label: '2', domain: 'electrical_power', direction: 'inout' }] } }),
      new shapes.standard.Path({ id: 'b', ports: { items: [{ id: 'terminal-1' }, { id: 'terminal-2' }] }, componentData: { definitionId: 'resistor', ports: [{ id: 'terminal-1', label: '1', domain: 'electrical_power', direction: 'inout' }, { id: 'terminal-2', label: '2', domain: 'electrical_power', direction: 'inout' }] } }),
      new shapes.standard.Link({ id: 'wire-stable', source: { id: 'a', port: 'terminal-1' }, target: { id: 'b', port: 'terminal-2' } }),
    ])
    const project = { schemaVersion: 1, id: 'project-1', title: 'Prueba', sheets: [{ id: 'sheet-1', name: 'Hoja 1', pageSize: { width: 100, height: 100 } }], activeSheetId: 'sheet-1', graph: graph.toJSON(), technicalReferences: [] }
    const projectWithConnections = { ...project, componentInstances: [{ id: 'a', definitionId: 'resistor', tag: 'R1', x: 20, y: 40, rotation: 90, propertyOverrides: { resistance: 'unknown' } }, { id: 'b', definitionId: 'resistor', tag: 'R2', x: 220, y: 40, rotation: 0, propertyOverrides: {} }], connections: [{ id: 'wire-stable', source: { elementId: 'a', portId: 'terminal-1' }, target: { elementId: 'b', portId: 'terminal-2' }, domain: 'electrical_power', route: 'orthogonal' }] }
    const restored = parseProjectJson(JSON.stringify(projectWithConnections))
    expect(deriveNetworks(restored.connections)[0].wireIds).toEqual(['wire-stable'])
    expect(restored.componentInstances[0]).toEqual(projectWithConnections.componentInstances[0])
    const unsafe = structuredClone(projectWithConnections)
    unsafe.graph.cells[0].onload = 'alert(1)'
    expect(() => parseProjectJson(JSON.stringify(unsafe))).toThrow(/atributo de gráfico no permitido/i)
  })

  it('abre una instancia de biblioteca propia usando el snapshot de terminales del grafo', () => {
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    graph.addCells([
      new shapes.standard.Path({ id: 'custom-1', componentData: { definitionId: 'custom.valve', definitionRevisionId: 'custom.valve@0.1.0', definitionVersion: '0.1.0', definitionSnapshot: { name: 'Válvula genérica', ports: [{ id: 'P', domain: 'hydraulic', interfaceId: 'hydraulic_line' }] }, ports: [{ id: 'P', label: 'P', domain: 'hydraulic', direction: 'inout', interfaceId: 'hydraulic_line' } ] }, ports: { items: [{ id: 'P' }] } }),
      new shapes.standard.Path({ id: 'custom-2', componentData: { definitionId: 'custom.valve', ports: [{ id: 'P', label: 'P', domain: 'hydraulic', direction: 'inout', interfaceId: 'hydraulic_line' } ] }, ports: { items: [{ id: 'P' }] } }),
      new shapes.standard.Link({ id: 'custom-wire', source: { id: 'custom-1', port: 'P' }, target: { id: 'custom-2', port: 'P' } }),
    ])
    const project = { schemaVersion: 1, id: 'custom-project', title: 'Personalizado', sheets: [{ id: 'sheet', name: 'Hoja', pageSize: { width: 100, height: 100 } }], activeSheetId: 'sheet', graph: graph.toJSON(), componentInstances: [
      { id: 'custom-1', definitionId: 'custom.valve', definitionRevisionId: 'custom.valve@0.1.0', definitionVersion: '0.1.0', tag: 'V1', x: 1, y: 2, rotation: 0, propertyOverrides: {} },
      { id: 'custom-2', definitionId: 'custom.valve', definitionRevisionId: 'custom.valve@0.1.0', definitionVersion: '0.1.0', tag: 'V2', x: 3, y: 4, rotation: 0, propertyOverrides: {} },
    ], connections: [{ id: 'custom-wire', source: { elementId: 'custom-1', portId: 'P' }, target: { elementId: 'custom-2', portId: 'P' }, domain: 'hydraulic', route: 'orthogonal' }], technicalReferences: [] }
    const restored = parseProjectJson(JSON.stringify(project))
    expect(restored.componentInstances[0].definitionRevisionId).toBe('custom.valve@0.1.0')
    expect(restored.connections[0].source.portId).toBe('P')
    expect((restored.graph.cells.find((cell) => cell.id === 'custom-1') as unknown as { componentData: { definitionSnapshot: { name: string } } }).componentData.definitionSnapshot.name).toBe('Válvula genérica')
  })

  it('conserva guías geométricas sin convertirlas en componentes ni cables', () => {
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    graph.addCell(new shapes.standard.Path({ id: 'guide-h', position: { x: 0, y: 100 }, size: { width: 800, height: 2 }, attrs: { body: { d: 'M 0 1 L 800 1', strokeDasharray: '7 5' } }, guideData: { axis: 'horizontal', coordinate: 100, visualOnly: true } }))
    const project = { schemaVersion: 1, id: 'guide-project', title: 'Con guías', sheets: [{ id: 'sheet', name: 'Hoja', pageSize: { width: 100, height: 100 } }], activeSheetId: 'sheet', graph: graph.toJSON(), componentInstances: [], connections: [], technicalReferences: [] }
    const restored = parseProjectJson(JSON.stringify(project))
    expect(restored.componentInstances).toEqual([])
    expect((restored.graph.cells[0] as unknown as { guideData: { coordinate: number } }).guideData.coordinate).toBe(100)
  })

  it('elimina los cables incidentes al borrar un componente', () => {
    const graph = new dia.Graph()
    graph.addCells([
      new shapes.standard.Rectangle({ id: 'delete-me' }),
      new shapes.standard.Rectangle({ id: 'keep-me' }),
      new shapes.standard.Link({ id: 'wire-delete', source: { id: 'delete-me', port: 'a' }, target: { id: 'keep-me', port: 'b' } }),
    ])
    removeCellsAndIncidentWires(graph, ['delete-me'])
    expect(graph.getCell('delete-me')).toBeUndefined()
    expect(graph.getCell('wire-delete')).toBeUndefined()
    expect(graph.getCell('keep-me')).toBeDefined()
  })
})
