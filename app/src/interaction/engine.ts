import type { ControlDefinition, FailureDefinition, InteractionAction, InteractionEvent, InteractionResult, ObservableVariable, RuntimeComponentState, StateVariable } from './contracts'

export const DEMO_INTERACTION_DEFINITIONS = {
  'demo.interaction.spst.v1': { initialState: 'open', definitionId: 'spst-switch' },
  'demo.interaction.momentary-button.v1': { initialState: 'released', definitionId: 'generic.momentary-button' },
  // Compatibility for local component catalogs created before these demo references were added.
  'spst-switch': { initialState: 'open', definitionId: 'spst-switch' },
  'generic.momentary-button': { initialState: 'released', definitionId: 'generic.momentary-button' },
}

export const PENDING_INTERACTION_CONTROLS: ControlDefinition[] = [
  { id: 'set-parameter', label: 'Modificar parámetro de prueba', command: 'set_parameter', enabled: false, pendingReason: 'La definición no tiene parámetros de interacción revisados.' },
  { id: 'inject-failure', label: 'Preparar inyección de falla', command: 'inject_failure', enabled: false, pendingReason: 'La inyección de fallas requiere un modelo lógico revisado.' },
]

export const DEMONSTRATION_FAILURES: FailureDefinition[] = [
  { id: 'demo.open-contact', name: 'Contacto no cierra', available: false, validation: 'pending_review', reason: 'No se define un efecto operacional hasta disponer de modelo revisado.' },
]

export const DEMONSTRATION_CONSTRAINTS = [
  { id: 'no-topology-edits', description: 'La interacción no modifica componentes, terminales ni conexiones.', validation: 'enforced' as const },
  { id: 'no-physical-calculation', description: 'No se calculan tensión, corriente, flujo ni movimiento físico.', validation: 'enforced' as const },
]

export function createRuntimeComponentState(instanceId: string, definitionId: string, behaviorModelId?: string | null): RuntimeComponentState | null {
  const definition = DEMO_INTERACTION_DEFINITIONS[(behaviorModelId || definitionId) as keyof typeof DEMO_INTERACTION_DEFINITIONS]
  if (!definition) return null
  return {
    instanceId,
    definitionId,
    initialState: definition.initialState,
    requestedCommand: null,
    operationalState: definition.initialState,
    result: { kind: 'discrete_demonstration', calculated: false },
    variables: [
      { id: 'requested-command', name: 'Último comando solicitado', value: null, unit: null, source: 'requested_command', calculated: false },
      { id: 'operational-state', name: 'Estado operativo', value: definition.initialState, unit: null, source: 'operational_state', calculated: false },
    ],
    observables: [{ id: 'operational-state', name: 'Estado operativo observado', value: definition.initialState, unit: null, source: 'operational_state', calculated: false, observedAt: new Date().toISOString() }],
    visualState: definition.initialState,
    activeFailureIds: [],
  }
}

export function applyInteractionAction(state: RuntimeComponentState, action: InteractionAction): InteractionResult {
  let nextState = state.operationalState
  let accepted = false
  let code: InteractionResult['code'] = 'INVALID_COMMAND'
  let diagnostic: string | null = 'La acción no está permitida para este componente.'
  let kind: InteractionEvent['kind'] = 'action_rejected'

  if (action.targetInstanceId !== state.instanceId) {
    diagnostic = 'El comando apunta a otra instancia.'
  } else if (action.command === 'set_parameter' || action.command === 'inject_failure') {
    code = 'FEATURE_PENDING'
    diagnostic = action.command === 'set_parameter' ? 'La modificación de parámetros está pendiente de definiciones revisadas.' : 'La inyección de fallas está pendiente de un modelo lógico revisado.'
  } else if (action.command === 'reset') {
    nextState = state.initialState
    accepted = true
    code = 'ACTION_APPLIED'
    kind = 'state_reset'
    diagnostic = null
  } else if (state.definitionId === 'spst-switch' && action.command === 'toggle') {
    nextState = state.operationalState === 'open' ? 'closed' : 'open'
    accepted = true
  } else if (state.definitionId === 'generic.momentary-button' && action.command === 'press' && state.operationalState === 'released') {
    nextState = 'pressed'
    accepted = true
  } else if (state.definitionId === 'generic.momentary-button' && action.command === 'release' && state.operationalState === 'pressed') {
    nextState = 'released'
    accepted = true
  }

  if (accepted && kind !== 'state_reset') {
    code = 'ACTION_APPLIED'
    kind = 'action_applied'
    diagnostic = null
  }
  const next: RuntimeComponentState = {
    ...state,
    requestedCommand: action.command,
    operationalState: accepted ? nextState : state.operationalState,
    result: { kind: 'discrete_demonstration', calculated: false },
    variables: state.variables.map((variable): StateVariable => variable.id === 'requested-command'
      ? { ...variable, value: action.command }
      : variable.id === 'operational-state' && accepted ? { ...variable, value: nextState } : variable),
    observables: state.observables.map((variable): ObservableVariable => variable.id === 'operational-state' && accepted ? { ...variable, value: nextState, observedAt: action.requestedAt } : variable),
    visualState: accepted ? nextState : state.visualState,
  }
  const event: InteractionEvent = {
    id: action.id,
    targetInstanceId: state.instanceId,
    kind,
    command: action.command,
    requestedAt: action.requestedAt,
    previousState: state.operationalState,
    resultingState: accepted ? nextState : state.operationalState,
    diagnostic,
    physicalCalculation: false,
  }
  return { state: next, event, accepted, code }
}
