import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, currentRevision } from '../component-catalog/catalog'
import { defaultOperationalModel } from '../component-catalog/operational-model'
import ComponentLab from './ComponentLab'
import { localComponentLabRepository } from './lab'

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); localStorage.clear() })

describe('posiciones gráficas en laboratorio', () => {
  it('cambia representación y ancla los mismos terminales sin borrar la conexión', () => {
    const record = structuredClone(DEFAULT_CATALOG.components.find((item) => item.id === 'generic.dc-source')!)
    const revision = currentRevision(record)
    revision.behavior.states = ['operated']
    revision.behavior.operationalModel = defaultOperationalModel(['operated'])
    const positiveId = revision.ports[0]!.id
    revision.stateVariants = [{ stateId: 'operated', symbol: { ...structuredClone(revision.symbol), path: 'M 10 40 L 70 40', portPositions: { [positiveId]: { x: 12, y: 35 } } } }]
    render(<ComponentLab record={record} revision={revision} onBack={() => undefined}/> )
    fireEvent.click(screen.getByRole('button', { name: /Crear ensayo desde/ }))
    fireEvent.change(screen.getByLabelText('Estado de ensayo'), { target: { value: 'base' } })
    fireEvent.click(screen.getByRole('button', { name: '＋ Instancia de ensayo' }))
    let endpoints = document.querySelectorAll('[data-lab-port]')
    const identitiesBefore = [...endpoints].map((item) => item.getAttribute('data-lab-port'))
    fireEvent.click(endpoints[0]!)
    fireEvent.click(endpoints[2]!)
    expect(screen.getByText('1 conexión(es) topológicas')).toBeTruthy()
    const wire = document.querySelector('svg.lab-canvas line')!
    expect(wire.getAttribute('x1')).toBe('140')
    fireEvent.change(screen.getByLabelText('Estado de ensayo'), { target: { value: 'operated' } })
    expect(wire.getAttribute('x1')).toBe('152')
    endpoints = document.querySelectorAll('[data-lab-port]')
    expect([...endpoints].map((item) => item.getAttribute('data-lab-port'))).toEqual(identitiesBefore)
    expect(screen.getByText('1 conexión(es) topológicas')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar ensayo' }))
    const saved = localComponentLabRepository.list()[0]!
    expect(saved.definitionSnapshot.stateVariants?.[0]?.symbol.portPositions?.[positiveId]).toEqual({ x: 12, y: 35 })
    expect(saved.connections[0]?.source.portId).toBe(positiveId)
  })

  it('previsualiza origen y destino completos y guarda la transición en el snapshot', () => {
    const record = structuredClone(DEFAULT_CATALOG.components.find((item) => item.id === 'generic.dc-source')!)
    const revision = currentRevision(record)
    revision.behavior.states = ['open', 'closed']
    revision.behavior.operationalModel = {
      ...defaultOperationalModel(['open', 'closed']),
      transitions: [{ id: 't-open-close', fromPositionId: 'open', toPositionId: 'closed', mode: 'directed', command: 'orden demo', condition: null }],
    }
    revision.stateVariants = [
      { stateId: 'open', symbol: { ...structuredClone(revision.symbol), path: 'M 10 10 L 30 10' } },
      { stateId: 'closed', symbol: { ...structuredClone(revision.symbol), path: 'M 10 20 L 30 20' } },
    ]
    render(<ComponentLab record={record} revision={revision} onBack={() => undefined}/> )
    fireEvent.click(screen.getByRole('button', { name: /Crear ensayo desde/ }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Instancia de ensayo' }))
    fireEvent.change(screen.getByLabelText('Vista previa de transición'), { target: { value: 't-open-close' } })
    fireEvent.click(screen.getByRole('button', { name: /Destino · closed/ }))
    expect(document.querySelector('.lab-symbol-instance path')?.getAttribute('d')).toBe('M 10 20 L 30 20')
    fireEvent.click(screen.getByRole('button', { name: /Origen · open/ }))
    expect(document.querySelector('.lab-symbol-instance path')?.getAttribute('d')).toBe('M 10 10 L 30 10')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar ensayo' }))
    expect(localComponentLabRepository.list()[0]?.definitionSnapshot.behavior.operationalModel?.transitions[0]?.command).toBe('orden demo')
    fireEvent.change(screen.getByLabelText('Abrir ensayo'), { target: { value: localComponentLabRepository.list()[0]!.id } })
    fireEvent.change(screen.getByLabelText('Transición de ensayo'), { target: { value: 't-open-close' } })
    fireEvent.click(screen.getByRole('button', { name: /Destino · closed/ }))
    expect(document.querySelector('.lab-symbol-instance path')?.getAttribute('d')).toBe('M 10 20 L 30 20')
  })
})
