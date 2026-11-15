export type ComponentDomain = 'electrical_power' | 'electrical_signal' | 'electronic' | 'hydraulic' | 'pneumatic' | 'fuel' | 'mechanical' | 'thermal' | 'control' | 'data'
export type PortDirection = 'input' | 'output' | 'bidirectional' | 'passive' | 'not_applicable'
export type ValidationState = 'draft' | 'reviewed' | 'validated' | 'unknown' | 'not_validated'
export type ConnectionStatus = 'valid' | 'invalid' | 'conditional' | 'not_evaluable'

export interface GraphicStrokeStyle {
  width: number
  color: string
  dash: 'solid' | 'dashed' | 'dotted'
  lineCap: 'butt' | 'square' | 'round'
  lineJoin: 'miter' | 'round' | 'bevel'
  opacity?: number
  fill?: string
  fillOpacity?: number
  dashLength?: number
  dashGap?: number
  markerStart?: 'none' | 'arrow' | 'circle' | 'square'
  markerEnd?: 'none' | 'arrow' | 'circle' | 'square'
  markerSize?: number
}

export interface SvgPathSubpath {
  id: string
  d: string
  offsetX: number
  offsetY: number
  stroke?: GraphicStrokeStyle
  transform?: string
}
export interface GraphicGroup {
  id: string
  name: string
  children: Array<{ type: 'primitive' | 'path' | 'group'; id: string }>
  bounds: { x: number; y: number; width: number; height: number }
  transform: { x: number; y: number; scaleX: number; scaleY: number }
  style?: Partial<GraphicStrokeStyle> & { opacity?: number }
  kind: 'fixed' | 'movable' | 'indicator' | 'decorative'
}

export interface ComponentPort {
  id: string; name: string; label: string; x: number; y: number
  domain: ComponentDomain; interfaceId: string; role: string; direction: PortDirection
  causality: 'causal' | 'non_causal' | 'unknown'
  referenceConvention: { positiveFlow: string | null; positiveEffort: string | null }
  variables: Array<{ name: string; unit: string | null; description: string }>
  constraints: Record<string, string | number | boolean | null>
  multiplicity: { min: number; max: number | null }
  validation: ValidationState
}
export interface ParameterDefinition {
  id: string; name: string; dataType: 'number' | 'string' | 'boolean' | 'enum'; unit: string | null
  nominal: string | number | boolean | null; minimum: number | null; maximum: number | null
  condition: string | null; description: string; source: { reference: string | null; note: string }
  validation: ValidationState
}
export interface SymbolDefinition {
  width: number; height: number; path: string; level?: 1 | 2 | 3
  primitives: Array<{ id: string; type: 'line' | 'polyline' | 'rect' | 'circle' | 'text'; points: number[]; text?: string; closed?: boolean; ellipse?: boolean; regularPolygon?: { sides: number }; rotation?: number; transform?: string; stroke?: GraphicStrokeStyle }>
  pathSubpaths?: SvgPathSubpath[]
  defaultStroke?: GraphicStrokeStyle
  svgParts?: SvgPathSubpath[]
  groups?: GraphicGroup[]
  mirrorX: boolean; mirrorY: boolean
  portPositions?: Record<string, { x: number; y: number }>
}
export interface ComponentReviewWorkflow {
  stage: 'draft' | 'in_test' | 'reviewed' | 'approved_for_library'
  tester: string | null
  reviewer: string | null
  approver: string | null
  evidence: string[]
  externalApproval: 'none' | 'manufacturer' | 'authority'
}
export interface ComponentRevision {
  revisionId: string; revision: number; version: string; createdAt: string
  lifecycle: 'draft' | 'in_review' | 'validated' | 'published' | 'rejected' | 'obsolete'
  code: string; name: string; family: string; domains: ComponentDomain[]; ata: string[]
  manufacturer: string | null; manufacturerReference: string | null
  symbol: SymbolDefinition; symbolVariants?: Array<SymbolDefinition & { variantId: string }>; ports: ComponentPort[]; parameters: ParameterDefinition[]
  reviewWorkflow?: ComponentReviewWorkflow
  defaultInlinePorts?: { firstPortId: string; secondPortId: string }
  stateVariants?: Array<{ stateId: string; symbol: SymbolDefinition }>
  behavior: { modelId: string | null; version: string | null; kind: 'logical' | 'physical' | 'unknown'; states: string[]; commands: string[]; observations: string[]; validation: ValidationState; operationalModel?: OperationalModel }
  failures: Array<{ id: string; name: string; effect: string | null; verification: string | null; validation: ValidationState }>
  applicability: Array<{ manufacturer: string | null; aircraftFamily: string | null; configuration: string | null; source: string | null }>
  validation: { graphics: ValidationState; connectivity: ValidationState; physics: ValidationState; references: string[] }
}
export interface OperatingPosition {
  id: string
  label: string
  kind: 'discrete' | 'intermediate' | 'continuous_reference'
  initial: boolean
  controlValue: number | null
}
export interface OperationalTransition {
  id: string
  fromPositionId: string
  toPositionId: string
  mode: 'directed' | 'bidirectional' | 'conditional' | 'not_applicable'
  command?: string | null
  condition: string | null
}
export interface OperationalModel {
  functionalNature: 'active' | 'passive' | 'unknown'
  controlVariable: { name: string; unit: string | null } | null
  observableVariables: Array<{ name: string; unit: string | null }>
  positions: OperatingPosition[]
  transitions: OperationalTransition[]
  continuousRange: { minimum: number | null; maximum: number | null; unit: string | null; interpolation: 'not_defined' }
}
export interface ComponentRecord { id: string; currentRevisionId: string; revisions: ComponentRevision[] }
export interface ComponentCatalog { schemaVersion: 1; catalogId: string; components: ComponentRecord[] }

export interface ConnectionContext { converter?: { componentId: string; reviewed: boolean }; sourceParameters?: Record<string, unknown>; targetParameters?: Record<string, unknown> }
export interface ConnectionDiagnostic { status: ConnectionStatus; code: string; explanation: string; violations: string[]; warnings: string[] }
export interface ConnectionInterfaceDefinition {
  id: string; domain: ComponentDomain; label: string; requiredProperties: string[]; description: string
}
