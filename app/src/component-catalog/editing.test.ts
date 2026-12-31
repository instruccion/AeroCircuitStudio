import { describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, currentRevision } from './catalog'
import { movePort, setDefaultInlinePorts, validateParameterDefinition } from './editing'

const revision = currentRevision(DEFAULT_CATALOG.components.find((item) => item.id === 'resistor')!)

describe('edición de símbolo', () => {
  it('mueve un terminal dentro de coordenadas locales conservando su ID', () => {
    const moved = movePort(revision, 'terminal-1', 1000, -10)
    expect(moved.ports.find((port) => port.id === 'terminal-1')).toMatchObject({ id: 'terminal-1', x: revision.symbol.width, y: 0 })
    expect(revision.ports.find((port) => port.id === 'terminal-1')?.x).toBe(0)
  })
  it('rechaza terminales predeterminados con interfaces distintas', () => {
    expect(() => setDefaultInlinePorts(revision, 'terminal-1', 'missing')).toThrow('Seleccione dos terminales existentes')
  })
  it('valida tipo y límites de parámetros sin inventar nominales', () => {
    expect(validateParameterDefinition({ id: 'p', name: 'Demo', dataType: 'number', unit: null, nominal: null, minimum: null, maximum: null, condition: null, description: '', source: { reference: null, note: '' }, validation: 'unknown' })).toEqual([])
    expect(validateParameterDefinition({ id: 'p', name: 'Demo', dataType: 'number', unit: null, nominal: 11, minimum: null, maximum: 10, condition: null, description: '', source: { reference: null, note: '' }, validation: 'unknown' })).toContain('El valor nominal supera el máximo.')
  })
})
