import { describe, expect, it } from 'vitest'
import { addOperatingPosition, addOperationalTransition, defaultOperationalModel, portsForRepresentation, setInitialPosition } from './operational-model'
import { assertValidCatalog, DEFAULT_CATALOG } from './catalog'

describe('modelo de posiciones operativas', () => {
  it('no impone límite de estados ni valores de control y separa la naturaleza funcional', () => {
    let model = defaultOperationalModel()
    for (const label of ['Reposo', 'Accionado', 'Intermedia', 'Posición extra']) model = addOperatingPosition(model, { id: label.toLowerCase(), label, kind: label === 'Intermedia' ? 'intermediate' : 'discrete', initial: false, controlValue: null })
    expect(model.positions).toHaveLength(4)
    expect(model.positions[0]?.initial).toBe(true)
    expect(model.controlVariable).toBeNull()
    expect(model.continuousRange.interpolation).toBe('not_defined')
    expect(model.functionalNature).toBe('unknown')
  })

  it('configura inicio, transiciones reversibles y condiciones sin inventar dinámica', () => {
    let model = defaultOperationalModel(['reposo', 'accionado', 'intermedio'])
    model = setInitialPosition(model, 'reposo')
    model = addOperationalTransition(model, { id: 't1', fromPositionId: 'reposo', toPositionId: 'intermedio', mode: 'directed', condition: null })
    model = addOperationalTransition(model, { id: 't2', fromPositionId: 'intermedio', toPositionId: 'reposo', mode: 'directed', condition: null })
    model = addOperationalTransition(model, { id: 't3', fromPositionId: 'intermedio', toPositionId: 'accionado', mode: 'conditional', condition: 'condición de ensayo' })
    expect(model.transitions.map((item) => item.mode)).toEqual(['directed', 'directed', 'conditional'])
    expect(() => addOperationalTransition(model, { id: 'bad', fromPositionId: 'reposo', toPositionId: 'missing', mode: 'bidirectional', condition: null })).toThrow()
  })

  it('valida el snapshot y rechaza transiciones a posiciones inexistentes', () => {
    const catalog = structuredClone(DEFAULT_CATALOG)
    const revision = catalog.components[0]!.revisions[0]!
    revision.behavior.states = ['rest', 'open']
    revision.behavior.operationalModel = defaultOperationalModel(revision.behavior.states)
    revision.behavior.operationalModel.transitions = [{ id: 't', fromPositionId: 'rest', toPositionId: 'open', mode: 'bidirectional', condition: null }]
    assertValidCatalog(catalog)
    revision.behavior.operationalModel.transitions[0]!.toPositionId = 'missing'
    expect(() => assertValidCatalog(catalog)).toThrow(/transición operativa/)
  })

  it('mapea posiciones gráficas de terminales sin alterar los IDs semánticos', () => {
    const ports = [{ id: 'terminal-a', name: 'A', label: 'A', x: 1, y: 2, domain: 'electrical_power' as const, interfaceId: 'declared', role: 'passive', direction: 'passive' as const, causality: 'unknown' as const, referenceConvention: { positiveFlow: null, positiveEffort: null }, variables: [], constraints: {}, multiplicity: { min: 0, max: null }, validation: 'not_validated' as const }]
    const mapped = portsForRepresentation(ports, { width: 90, height: 80, path: '', primitives: [], mirrorX: false, mirrorY: false, portPositions: { 'terminal-a': { x: 12.5, y: 20 } } })
    expect(mapped[0]).toMatchObject({ id: 'terminal-a', x: 12.5, y: 20, domain: 'electrical_power' })
    expect(ports[0]).toMatchObject({ id: 'terminal-a', x: 1, y: 2 })
  })
})
