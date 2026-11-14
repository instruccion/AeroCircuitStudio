export type InteractionCommand = 'toggle' | 'press' | 'release' | 'set_parameter' | 'inject_failure' | 'reset'
export type InteractionEventKind = 'action_applied' | 'action_rejected' | 'state_reset'
export type RuntimeValue = string | number | boolean | null

export interface InteractionAction {
  id: string
  targetInstanceId: string
  command: InteractionCommand
  requestedAt: string
  value?: RuntimeValue
}

export interface InteractionEvent {
  id: string
  targetInstanceId: string
  kind: InteractionEventKind
  command: InteractionCommand
  requestedAt: string
  previousState: string
  resultingState: string
  diagnostic: string | null
  physicalCalculation: false
}

export interface ControlDefinition {
  id: string
  label: string
  command: InteractionCommand
  enabled: boolean
  pendingReason?: string
}

export interface StateVariable {
  id: string
  name: string
  value: RuntimeValue
  unit: string | null
  source: 'requested_command' | 'operational_state' | 'calculated_result' | 'visual_representation'
  calculated: boolean
}

export interface ObservableVariable extends StateVariable {
  observedAt: string
}

export interface InteractionConstraint {
  id: string
  description: string
  validation: 'enforced' | 'pending'
}

export interface FailureDefinition {
  id: string
  name: string
  available: boolean
  validation: 'demonstration_only' | 'pending_review'
  reason: string
}

export interface RuntimeComponentState {
  instanceId: string
  definitionId: string
  initialState: string
  requestedCommand: InteractionCommand | null
  operationalState: string
  result: { kind: 'discrete_demonstration'; calculated: false }
  variables: StateVariable[]
  observables: ObservableVariable[]
  visualState: string
  activeFailureIds: string[]
}

export type InteractionDiagnosticCode = 'ACTION_APPLIED' | 'INVALID_COMMAND' | 'UNSUPPORTED_COMPONENT' | 'FEATURE_PENDING'
export interface InteractionResult {
  state: RuntimeComponentState
  event: InteractionEvent
  accepted: boolean
  code: InteractionDiagnosticCode
}
