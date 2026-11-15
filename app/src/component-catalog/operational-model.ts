import type { ComponentPort, OperatingPosition, OperationalModel, OperationalTransition, SymbolDefinition } from './types'

export function portsForRepresentation(ports: ComponentPort[], symbol: SymbolDefinition): ComponentPort[] {
  return ports.map((port) => ({ ...port, ...(symbol.portPositions?.[port.id] ?? {}) }))
}

export function defaultOperationalModel(states: string[] = []): OperationalModel {
  return {
    functionalNature: 'unknown', controlVariable: null, observableVariables: [],
    positions: states.map((id, index) => ({ id, label: id, kind: 'discrete', initial: index === 0, controlValue: null })),
    transitions: [], continuousRange: { minimum: null, maximum: null, unit: null, interpolation: 'not_defined' },
  }
}

export function addOperatingPosition(model: OperationalModel, position: OperatingPosition): OperationalModel {
  if (!position.id.trim() || !position.label.trim() || model.positions.some((item) => item.id === position.id || item.label.trim().toLowerCase() === position.label.trim().toLowerCase())) throw new Error('La posición requiere un identificador y nombre únicos.')
  const makeInitial = position.initial || model.positions.length === 0
  return { ...model, positions: [...model.positions.map((item) => makeInitial ? { ...item, initial: false } : item), { ...position, initial: makeInitial }] }
}

export function addOperationalTransition(model: OperationalModel, transition: OperationalTransition): OperationalModel {
  const ids = new Set(model.positions.map((position) => position.id))
  if (!ids.has(transition.fromPositionId) || !ids.has(transition.toPositionId)) throw new Error('La transición debe referenciar dos posiciones existentes.')
  if (transition.fromPositionId === transition.toPositionId) throw new Error('El origen y destino de una transición deben ser distintos.')
  if (transition.mode === 'conditional' && !transition.condition?.trim()) throw new Error('La transición condicional requiere una condición documentada.')
  return { ...model, transitions: [...model.transitions, transition] }
}

export function setInitialPosition(model: OperationalModel, positionId: string): OperationalModel {
  if (!model.positions.some((item) => item.id === positionId)) throw new Error('La posición inicial debe existir.')
  return { ...model, positions: model.positions.map((item) => ({ ...item, initial: item.id === positionId })) }
}
