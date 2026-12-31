import type { ComponentPort, ComponentRevision, ParameterDefinition } from './types'

export function movePort(revision: ComponentRevision, portId: string, x: number, y: number): ComponentRevision {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('La posición del terminal debe ser finita.')
  if (!revision.ports.some((port) => port.id === portId)) throw new Error('El terminal seleccionado ya no existe.')
  const nextX = Math.max(0, Math.min(revision.symbol.width, x))
  const nextY = Math.max(0, Math.min(revision.symbol.height, y))
  return { ...revision, ports: revision.ports.map((port) => port.id === portId ? { ...port, x: nextX, y: nextY } : port) }
}

export function validateParameterDefinition(parameter: ParameterDefinition): string[] {
  const errors: string[] = []
  if (parameter.minimum !== null && parameter.maximum !== null && parameter.minimum > parameter.maximum) errors.push('El mínimo no puede superar el máximo.')
  if (parameter.dataType === 'number' && parameter.nominal !== null && typeof parameter.nominal !== 'number') errors.push('El valor nominal debe ser numérico o quedar sin determinar.')
  if (parameter.dataType === 'number' && typeof parameter.nominal === 'number') {
    if (parameter.minimum !== null && parameter.nominal < parameter.minimum) errors.push('El valor nominal es menor que el mínimo.')
    if (parameter.maximum !== null && parameter.nominal > parameter.maximum) errors.push('El valor nominal supera el máximo.')
  }
  return errors
}

export function setDefaultInlinePorts(revision: ComponentRevision, firstPortId: string, secondPortId: string): ComponentRevision {
  if (firstPortId === secondPortId) throw new Error('Los dos terminales predeterminados deben ser distintos.')
  const first: ComponentPort | undefined = revision.ports.find((port) => port.id === firstPortId)
  const second: ComponentPort | undefined = revision.ports.find((port) => port.id === secondPortId)
  if (!first || !second) throw new Error('Seleccione dos terminales existentes.')
  if (first.domain !== second.domain || first.interfaceId !== second.interfaceId) throw new Error('Los terminales predeterminados deben declarar la misma interfaz.')
  if (!['passive', 'bidirectional'].includes(first.direction) || !['passive', 'bidirectional'].includes(second.direction)) throw new Error('La inserción en línea automática solo admite, por ahora, terminales pasivos o bidireccionales.')
  return { ...revision, defaultInlinePorts: { firstPortId, secondPortId } }
}
