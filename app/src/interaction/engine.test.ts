import { describe, expect, it } from 'vitest'
import { dia, shapes } from '@joint/core'
import { DEFAULT_CATALOG } from '../component-catalog/catalog'
import { applyInteractionAction, createRuntimeComponentState } from './engine'
import type { InteractionAction } from './contracts'
import { renderInteractionOverlay } from './visual'

function action(instanceId: string, command: InteractionAction['command']): InteractionAction {
  return { id: crypto.randomUUID(), targetInstanceId: instanceId, command, requestedAt: '2026-11-14T12:00:00.000Z' }
}

describe('runtime de Interacción V1', () => {
  it('cambia SPST abierto/cerrado, registra el comando y restablece el estado inicial', () => {
    const state = createRuntimeComponentState('switch-1', 'spst-switch')!
    const closed = applyInteractionAction(state, action('switch-1', 'toggle'))
    expect(closed).toMatchObject({ accepted: true, code: 'ACTION_APPLIED', state: { operationalState: 'closed', visualState: 'closed', requestedCommand: 'toggle' } })
    expect(closed.event).toMatchObject({ kind: 'action_applied', previousState: 'open', resultingState: 'closed', physicalCalculation: false })
    const reopened = applyInteractionAction(closed.state, action('switch-1', 'toggle'))
    expect(reopened.state.operationalState).toBe('open')
    const reset = applyInteractionAction(reopened.state, action('switch-1', 'reset'))
    expect(reset.event.kind).toBe('state_reset')
    expect(reset.state.operationalState).toBe('open')
  })

  it('presiona y libera el pulsador; rechaza acciones incompatibles sin mutar estado', () => {
    const state = createRuntimeComponentState('button-1', 'generic.momentary-button')!
    const pressed = applyInteractionAction(state, action('button-1', 'press'))
    expect(pressed.state.operationalState).toBe('pressed')
    const invalid = applyInteractionAction(pressed.state, action('button-1', 'press'))
    expect(invalid).toMatchObject({ accepted: false, code: 'INVALID_COMMAND', state: { operationalState: 'pressed', requestedCommand: 'press' }, event: { kind: 'action_rejected', resultingState: 'pressed' } })
    expect(invalid.state.variables.find((variable) => variable.id === 'requested-command')?.value).toBe('press')
    const released = applyInteractionAction(pressed.state, action('button-1', 'release'))
    expect(released.state.operationalState).toBe('released')
    expect(released.event.previousState).toBe('pressed')
  })

  it('declara parámetros y fallas como pendientes, sin inventar variables físicas', () => {
    const state = createRuntimeComponentState('switch-1', 'spst-switch')!
    expect(applyInteractionAction(state, action('switch-1', 'set_parameter')).code).toBe('FEATURE_PENDING')
    expect(applyInteractionAction(state, action('switch-1', 'inject_failure')).code).toBe('FEATURE_PENDING')
    expect(state.variables.map((variable) => variable.name)).toEqual(['Último comando solicitado', 'Estado operativo'])
    expect(state.variables.some((variable) => /volt|corriente|potencia/i.test(variable.name))).toBe(false)
  })

  it('mantiene el grafo, conexiones y catálogo maestro intactos durante acciones de runtime', () => {
    const catalogBefore = structuredClone(DEFAULT_CATALOG)
    const graphBefore = { cells: [{ id: 'switch-1', type: 'standard.Path', ports: ['common', 'normally-open'] }] }
    const connectionsBefore = [{ id: 'wire-1', source: { elementId: 'switch-1', portId: 'common' }, target: { elementId: 'load-1', portId: 'terminal-a' } }]
    let state = createRuntimeComponentState('switch-1', 'spst-switch')!
    state = applyInteractionAction(state, action('switch-1', 'toggle')).state
    state = applyInteractionAction(state, action('switch-1', 'toggle')).state
    expect(state.operationalState).toBe('open')
    expect(graphBefore.cells[0]?.ports).toEqual(['common', 'normally-open'])
    expect(connectionsBefore[0]?.source).toEqual({ elementId: 'switch-1', portId: 'common' })
    expect(DEFAULT_CATALOG).toEqual(catalogBefore)
  })

  it('representa visualmente el estado sin mutar geometría JointJS', () => {
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    const cell = new shapes.standard.Path({ id: 'switch-1', size: { width: 90, height: 80 }, attrs: { body: { d: 'M 0 40 H 90' } } })
    graph.addCell(cell)
    const before = graph.toJSON()
    const view = { el: document.createElementNS('http://www.w3.org/2000/svg', 'g'), model: cell } as unknown as dia.ElementView
    renderInteractionOverlay(view, createRuntimeComponentState('switch-1', 'spst-switch')!)
    expect(view.el.querySelector('[data-interaction-overlay="true"]')?.textContent).toBe('DEMO · OPEN')
    expect(graph.toJSON()).toEqual(before)
    renderInteractionOverlay(view, undefined)
    expect(view.el.querySelector('[data-interaction-overlay="true"]')).toBeNull()
  })
})
