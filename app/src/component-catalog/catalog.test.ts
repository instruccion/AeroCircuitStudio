import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assertValidCatalog, availableSymbolVariants, currentRevision, DEFAULT_CATALOG, localComponentRepository } from './catalog'
import { validatePortConnection } from './connection-validation'
import type { ComponentPort } from './types'

function port(domain: ComponentPort['domain'], interfaceId: string, validation: ComponentPort['validation'] = 'reviewed'): ComponentPort {
  const requirements: Record<string, string[]> = { hydraulic_line: ['fluid', 'pressureRange', 'flowRange', 'temperatureRange'], pneumatic_line: ['medium', 'pressureRange', 'flowRange', 'temperatureRange'], electrical_conductor_dc: ['voltageClass', 'conductorCount'], electrical_signal_analog: ['signalRange', 'reference'], electrical_signal_discrete: ['logicConvention'] }
  const constraints = Object.fromEntries((requirements[interfaceId] ?? []).map((name) => [name, 'declared-in-test']))
  return { id: crypto.randomUUID(), name: 'Puerto', label: 'P', x: 0, y: 0, domain, interfaceId, role: 'pasivo', direction: 'bidirectional', causality: 'non_causal', referenceConvention: { positiveFlow: null, positiveEffort: null }, variables: [], constraints, multiplicity: { min: 0, max: null }, validation }
}

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('Catálogo de componentes', () => {
  it('incluye componentes genéricos de prueba con valores técnicos sin definir', () => {
    expect(DEFAULT_CATALOG.components).toHaveLength(12)
    expect(DEFAULT_CATALOG.components.map((item) => currentRevision(item).name)).toContain('Válvula hidráulica genérica')
    expect(DEFAULT_CATALOG.components.every((item) => currentRevision(item).lifecycle === 'draft')).toBe(true)
    expect(DEFAULT_CATALOG.components.every((item) => currentRevision(item).parameters.length === 0)).toBe(true)
    expect(() => assertValidCatalog(DEFAULT_CATALOG)).not.toThrow()
  })

  it('serializa, importa y rechaza una revisión sin identidad actual', () => {
    const json = localComponentRepository.exportJson(DEFAULT_CATALOG)
    expect(localComponentRepository.importJson(json)).toEqual(DEFAULT_CATALOG)
    const invalid = structuredClone(DEFAULT_CATALOG)
    invalid.components[0]!.currentRevisionId = 'missing'
    expect(() => assertValidCatalog(invalid)).toThrow(/revisión actual/)
  })

  it('guarda y recupera el catálogo desde el repositorio local', () => {
    localComponentRepository.save(DEFAULT_CATALOG)
    expect(localComponentRepository.load()).toEqual(DEFAULT_CATALOG)
  })

  it('rechaza rutas de símbolo que incluyan marcado o URL', () => {
    const unsafe = structuredClone(DEFAULT_CATALOG)
    unsafe.components[0]!.revisions[0]!.symbol.path = 'M 0 0 url(javascript:alert(1))'
    expect(() => assertValidCatalog(unsafe)).toThrow(/Ruta SVG no permitida/)
  })

  it('declara válidas las interfaces coincidentes sin afirmar seguridad física', () => {
    const result = validatePortConnection(port('hydraulic', 'hydraulic_line'), port('hydraulic', 'hydraulic_line'))
    expect(result.status).toBe('valid')
    expect(result.warnings[0]).toMatch(/seguridad física/)
  })

  it('publica solo variantes gráficas explícitas por nivel', () => {
    const revision = structuredClone(currentRevision(DEFAULT_CATALOG.components[0]!))
    revision.symbolVariants = [{ ...revision.symbol, level: 1, variantId: 'resistor:block-v1', path: 'M 5 5 H 85 V 75 H 5 Z' }]
    const variants = availableSymbolVariants(revision)
    expect(variants.map((item) => item.level).sort()).toEqual([1, 3])
    expect(new Set(variants.map((item) => item.path)).size).toBe(2)
  })

  it('rechaza mezclar interfaces hidráulicas y neumáticas sin conversor explícito', () => {
    const result = validatePortConnection(port('hydraulic', 'hydraulic_line'), port('pneumatic', 'pneumatic_line'))
    expect(result.status).toBe('invalid')
    expect(result.code).toBe('INTERFACE_MISMATCH')
  })

  it('comprueba interfaces eléctricas separadas para potencia y señales', () => {
    expect(validatePortConnection(port('electrical_power', 'electrical_conductor_dc'), port('electrical_power', 'electrical_conductor_dc')).status).toBe('valid')
    expect(validatePortConnection(port('electrical_signal', 'electrical_signal_analog'), port('electrical_signal', 'electrical_signal_discrete')).status).toBe('invalid')
  })

  it('marca conversores no revisados como no evaluables', () => {
    const result = validatePortConnection(port('electrical_signal', 'discrete'), port('electrical_power', 'dc'), { converter: { componentId: 'converter-1', reviewed: false } })
    expect(result.status).toBe('not_evaluable')
  })

  it('no evalúa puertos coincidentes que siguen en borrador', () => {
    const result = validatePortConnection(port('electrical_power', 'conductor', 'draft'), port('electrical_power', 'conductor', 'draft'))
    expect(result.status).toBe('not_evaluable')
  })
})
