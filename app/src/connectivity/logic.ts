import type { ComponentPort } from '../component-catalog/types'

export type LogicValue = 0 | 1 | 'unknown' | 'high_impedance'

/** Demonstration-only AND logic: high impedance is unresolved, not coerced to a Boolean value. */
export function evaluateAnd(inputs: LogicValue[]): LogicValue {
  if (inputs.length === 0 || inputs.some((value) => value === 'high_impedance')) return 'unknown'
  if (inputs.some((value) => value === 0)) return 0
  if (inputs.every((value) => value === 1)) return 1
  return 'unknown'
}

export function validateAndInputCount(count: number): boolean {
  return Number.isInteger(count) && count >= 2
}

/** Generic demonstration gate ports; logic convention and defaults remain unspecified/unknown. */
export function createAndGatePorts(inputCount: number): ComponentPort[] {
  if (!validateAndInputCount(inputCount)) throw new Error('La puerta AND requiere al menos dos entradas enteras.')
  const makePort = (id: string, label: string, x: number, y: number, direction: ComponentPort['direction']): ComponentPort => ({
    id, name: label, label, x, y, domain: 'electrical_signal', interfaceId: 'electrical_signal_discrete', role: direction === 'input' ? 'logic_input' : 'logic_output', direction, causality: 'causal', referenceConvention: { positiveFlow: null, positiveEffort: null }, variables: [{ name: 'logic_value', unit: null, description: 'Valor discreto 0, 1, unknown o high_impedance.' }], constraints: { defaultValue: 'unknown' }, multiplicity: { min: 0, max: null }, validation: 'not_validated',
  })
  const inputs = Array.from({ length: inputCount }, (_, index) => makePort(`input-${index + 1}`, `IN${index + 1}`, 0, 20 + index * 20, 'input'))
  const output = makePort('output', 'OUT', 90, 20 + (inputCount - 1) * 10, 'output')
  return [...inputs, output]
}
