import { beforeEach, describe, expect, it } from 'vitest'
import { CATALOG_STORAGE_KEY, DEFAULT_CATALOG, currentRevision } from '../component-catalog/catalog'
import { COMPONENT_LAB_STORAGE_KEY, connectLabPorts, createComponentLab, localComponentLabRepository, moveLabInstance } from './lab'
import { addOperationalTransition, defaultOperationalModel } from '../component-catalog/operational-model'

beforeEach(() => localStorage.clear())

describe('laboratorio aislado', () => {
  it('persiste snapshot y topología por ID sin modificar el catálogo maestro', () => {
    const source = DEFAULT_CATALOG.components.find((item) => item.id === 'resistor')!
    const revision = currentRevision(source)
    const original = JSON.stringify(source)
    let lab = createComponentLab(source.id, revision)
    lab = { ...lab, instances: [...lab.instances, { id: `${lab.id}-2`, x: 350, y: 150, rotation: 0 }] }
    lab = connectLabPorts(lab, { instanceId: lab.instances[0]!.id, portId: revision.ports[0]!.id }, { instanceId: lab.instances[1]!.id, portId: revision.ports[1]!.id })
    const connectionId = lab.connections[0]!.id
    lab = moveLabInstance(lab, lab.instances[0]!.id, 240, 180)
    localComponentLabRepository.save(lab)
    const reopened = localComponentLabRepository.load(lab.id)!
    expect(reopened.connections[0]).toMatchObject({ id: connectionId, source: { instanceId: lab.instances[0]!.id, portId: revision.ports[0]!.id } })
    expect(reopened.instances[0]).toMatchObject({ x: 240, y: 180 })
    expect(JSON.stringify(source)).toBe(original)
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(COMPONENT_LAB_STORAGE_KEY)).toContain(connectionId)
  })

  it('guarda y recupera múltiples geometrías, transiciones y terminales estables en el snapshot', () => {
    const source = DEFAULT_CATALOG.components.find((item) => item.id === 'resistor')!
    const revision = structuredClone(currentRevision(source))
    revision.behavior.states = ['rest', 'middle', 'actuated']
    let model = defaultOperationalModel(revision.behavior.states)
    model = addOperationalTransition(model, { id: 'rest-middle', fromPositionId: 'rest', toPositionId: 'middle', mode: 'directed', condition: null })
    model = addOperationalTransition(model, { id: 'middle-rest', fromPositionId: 'middle', toPositionId: 'rest', mode: 'directed', condition: null })
    revision.behavior.operationalModel = model
    revision.stateVariants = revision.behavior.states.map((stateId, index) => ({ stateId, symbol: { ...structuredClone(revision.symbol), path: `M ${10 + index} 10 L 20 20`, portPositions: { [revision.ports[0]!.id]: { x: 2 + index, y: 40 } } } }))
    const lab = createComponentLab(source.id, revision)
    localComponentLabRepository.save(lab)
    const reopened = localComponentLabRepository.load(lab.id)!
    expect(reopened.definitionSnapshot.behavior.operationalModel?.positions.map((item) => item.id)).toEqual(['rest', 'middle', 'actuated'])
    expect(reopened.definitionSnapshot.stateVariants?.map((item) => item.symbol.path)).toEqual(['M 10 10 L 20 20', 'M 11 10 L 20 20', 'M 12 10 L 20 20'])
    expect(reopened.definitionSnapshot.ports.map((port) => port.id)).toEqual(revision.ports.map((port) => port.id))
    expect(reopened.definitionSnapshot.stateVariants?.[1]?.symbol.portPositions?.[revision.ports[0]!.id]).toEqual({ x: 3, y: 40 })
  })
})
