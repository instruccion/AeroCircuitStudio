import { describe, expect, it } from 'vitest'
import { dia, shapes } from '@joint/core'
import type { ComponentPort } from '../component-catalog/types'
import { parseProjectJson, type WireConnection } from '../domain'
import { SnapshotHistory } from '../history'
import { createAndGatePorts, evaluateAnd, validateAndInputCount } from './logic'
import { applySeriesInsertion, isSimpleLineCandidate, planSeriesInsertion } from './series-insertion'
import { renderWireAnimation } from './visual-animation'

const port = (id: string, interfaceId = 'electrical_conductor_dc'): ComponentPort => ({
  id, name: id, label: id, x: 0, y: 0, domain: 'electrical_power', interfaceId, role: 'pasivo', direction: 'passive', causality: 'non_causal', referenceConvention: { positiveFlow: null, positiveEffort: null }, variables: [], constraints: {}, multiplicity: { min: 0, max: null }, validation: 'not_validated',
})
const wire: WireConnection = { id: 'wire-original', source: { elementId: 'left', portId: 'out' }, target: { elementId: 'right', portId: 'in' }, domain: 'electrical_power', interfaceId: 'electrical_conductor_dc', route: 'orthogonal' }

describe('conectividad e indicación visual', () => {
  it('divide atómicamente una conexión simple conservando el ID del primer tramo y extremos originales', () => {
    const result = planSeriesInsertion({ wire, allWires: [wire], componentId: 'resistor-1', ports: [port('a'), port('b')], secondWireId: 'wire-second', segmentIsSimple: true })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.wires).toEqual([
      { ...wire, target: { elementId: 'resistor-1', portId: 'a' } },
      { ...wire, id: 'wire-second', source: { elementId: 'resistor-1', portId: 'b' } },
    ])
    expect(wire).toEqual({ id: 'wire-original', source: { elementId: 'left', portId: 'out' }, target: { elementId: 'right', portId: 'in' }, domain: 'electrical_power', interfaceId: 'electrical_conductor_dc', route: 'orthogonal' })
  })

  it('rechaza interfaces incompatibles, ramas, uniones y geometría compleja', () => {
    expect(planSeriesInsertion({ wire, allWires: [wire], componentId: 'x', ports: [port('a', 'electrical_signal_discrete'), port('b', 'electrical_signal_discrete')], secondWireId: 'w2', segmentIsSimple: true })).toMatchObject({ status: 'rejected', code: 'NO_COMPATIBLE_PORT_PAIR' })
    const branch: WireConnection = { ...wire, id: 'branch', source: { ...wire.source }, target: { elementId: 'third', portId: 'in' } }
    expect(planSeriesInsertion({ wire, allWires: [wire, branch], componentId: 'x', ports: [port('a'), port('b')], secondWireId: 'w2', segmentIsSimple: true })).toMatchObject({ status: 'rejected', code: 'BRANCH_TOPOLOGY' })
    expect(planSeriesInsertion({ wire: { ...wire, target: { elementId: 'junction-1', portId: 'junction' } }, allWires: [wire], componentId: 'x', ports: [port('a'), port('b')], secondWireId: 'w2', segmentIsSimple: true })).toMatchObject({ status: 'rejected', code: 'JUNCTION_ENDPOINT' })
    expect(planSeriesInsertion({ wire, allWires: [wire], componentId: 'x', ports: [port('a'), port('b')], secondWireId: 'w2', segmentIsSimple: false })).toMatchObject({ status: 'rejected', code: 'COMPLEX_SEGMENT' })
    expect(isSimpleLineCandidate(['M', 'L'], 0, 2, 8)).toBe(true)
    expect(isSimpleLineCandidate(['M', 'L', 'L'], 0, 2, 8)).toBe(false)
    expect(isSimpleLineCandidate(['M', 'L'], 1, 2, 8)).toBe(false)
    expect(isSimpleLineCandidate(['M', 'L'], 0, 12, 8)).toBe(false)
  })

  it('requiere selección explícita si hay más de un par compatible', () => {
    const ports = [port('a'), port('b'), port('c')]
    expect(planSeriesInsertion({ wire, allWires: [wire], componentId: 'x', ports, secondWireId: 'w2', segmentIsSimple: true })).toMatchObject({ status: 'ambiguous' })
    expect(planSeriesInsertion({ wire, allWires: [wire], componentId: 'x', ports, selectedPortIds: ['a', 'b'], secondWireId: 'w2', segmentIsSimple: true })).toMatchObject({ status: 'ready' })
  })

  it('sustituye el link en el grafo y el round-trip de snapshot permite undo/redo', () => {
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    const left = new shapes.standard.Path({ id: 'left', ports: { groups: { p: { position: 'absolute' } }, items: [{ id: 'out', group: 'p' }] } })
    const right = new shapes.standard.Path({ id: 'right', ports: { groups: { p: { position: 'absolute' } }, items: [{ id: 'in', group: 'p' }] } })
    left.set('componentData', { definitionId: 'test-left', ports: [{ id: 'out' }] })
    right.set('componentData', { definitionId: 'test-right', ports: [{ id: 'in' }] })
    const original = new shapes.standard.Link({ id: wire.id, source: { id: 'left', port: 'out' }, target: { id: 'right', port: 'in' }, router: { name: 'manhattan' } })
    graph.addCells([left, right, original])
    const before = graph.toJSON()
    const history = new SnapshotHistory<string>()
    history.reset(JSON.stringify({ graph: before, wires: [wire] }))
    const plan = planSeriesInsertion({ wire, allWires: [wire], componentId: 'resistor-1', ports: [port('a'), port('b')], secondWireId: 'wire-second', segmentIsSimple: true })
    expect(plan.status).toBe('ready')
    if (plan.status !== 'ready') return
    const component = new shapes.standard.Path({ id: 'resistor-1', ports: { groups: { p: { position: 'absolute' } }, items: [{ id: 'a', group: 'p' }, { id: 'b', group: 'p' }] } })
    component.set('componentData', { definitionId: 'resistor', ports: [{ id: 'a' }, { id: 'b' }] })
    applySeriesInsertion(graph, wire.id, component, plan)
    expect(graph.getCell(wire.id)).toBeDefined()
    expect(graph.getCell('wire-second')).toBeDefined()
    expect(graph.getCell('resistor-1')).toBeDefined()
    expect(graph.getLinks()).toHaveLength(2)
    component.position(160, 200)
    component.rotate(90, true)
    expect((graph.getCell('wire-original') as dia.Link).get('target')).toEqual({ id: 'resistor-1', port: 'a' })
    expect((graph.getCell('wire-second') as dia.Link).get('source')).toEqual({ id: 'resistor-1', port: 'b' })
    const after = graph.toJSON()
    history.push(JSON.stringify({ graph: after, wires: plan.wires }))
    const undone = JSON.parse(history.undo()!) as { graph: dia.Graph.JSON; wires: WireConnection[] }
    graph.fromJSON(undone.graph)
    expect(graph.getLinks()).toHaveLength(1)
    expect(undone.wires).toHaveLength(1)
    const redone = JSON.parse(history.redo()!) as { graph: dia.Graph.JSON; wires: WireConnection[] }
    graph.fromJSON(redone.graph)
    expect(graph.getLinks()).toHaveLength(2)
    expect(redone.wires.map((item) => item.id)).toEqual(['wire-original', 'wire-second'])
    expect((graph.getCell('wire-original') as dia.Link).get('source')).toEqual({ id: 'left', port: 'out' })
    expect((graph.getCell('resistor-1') as dia.Element).angle()).toBe(90)
    const instances = [left, right, component].map((cell) => ({ id: String(cell.id), definitionId: String((cell.get('componentData') as { definitionId: string }).definitionId), tag: String(cell.id), x: cell.position().x, y: cell.position().y, rotation: cell.angle(), propertyOverrides: {} }))
    const reopened = parseProjectJson(JSON.stringify({ schemaVersion: 1, id: 'series-project', title: 'Serie', sheets: [{ id: 'sheet-1', name: 'Hoja 1', pageSize: { width: 800, height: 600 } }], activeSheetId: 'sheet-1', graph: redone.graph, componentInstances: instances, connections: redone.wires, technicalReferences: [] }))
    expect(reopened.connections.map((item) => item.id)).toEqual(['wire-original', 'wire-second'])
    expect(reopened.connections[0]?.target).toEqual({ elementId: 'resistor-1', portId: 'a' })
  })

  it('calcula solo lógica AND demostrativa y trata X/Z como indeterminado', () => {
    expect(evaluateAnd([1, 1, 1])).toBe(1)
    expect(evaluateAnd([1, 0])).toBe(0)
    expect(evaluateAnd([1, 'unknown'])).toBe('unknown')
    expect(evaluateAnd([1, 'high_impedance'])).toBe('unknown')
    expect(validateAndInputCount(2)).toBe(true)
    expect(validateAndInputCount(1)).toBe(false)
    const configurablePorts = createAndGatePorts(4)
    expect(configurablePorts.map((item) => item.id)).toEqual(['input-1', 'input-2', 'input-3', 'input-4', 'output'])
    expect(configurablePorts.every((item) => item.validation === 'not_validated')).toBe(true)
  })

  it('anima la ruta SVG ortogonal sin mutar el enlace y respeta movimiento reducido', () => {
    const paper = document.createElement('div')
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    const link = new shapes.standard.Link({ source: { x: 0, y: 0 }, target: { x: 100, y: 60 }, vertices: [{ x: 100, y: 0 }] })
    graph.addCell(link)
    const view = { el: paper } as unknown as dia.LinkView
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('class', 'connection')
    path.setAttribute('d', 'M 0 0 L 100 0 L 100 60')
    paper.append(path)
    const before = structuredClone(link.toJSON())
    const overlay = renderWireAnimation(view, { color: '#ff0000', speedSeconds: 1.4, direction: 'reverse', state: 'active' })
    expect(overlay?.getAttribute('stroke')).toBe('#ff0000')
    expect(overlay?.querySelector('animate')?.getAttribute('from')).toBe('11')
    expect(link.toJSON()).toEqual(before)
    const reduced = renderWireAnimation(view, { color: '#00ff00', speedSeconds: 1, direction: 'forward', state: 'indeterminate', reducedMotion: true })
    expect(reduced?.querySelector('animate')).toBeNull()
    expect(reduced?.getAttribute('aria-label')).toContain('no calculada')
    expect(renderWireAnimation(view, { color: '#000000', speedSeconds: 1, direction: 'forward', state: 'inactive' })).toBeNull()
  })
})
