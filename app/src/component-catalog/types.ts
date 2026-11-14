export type ComponentDomain = 'electrical_power' | 'electrical_signal' | 'electronic' | 'hydraulic' | 'pneumatic' | 'fuel' | 'mechanical' | 'thermal' | 'control' | 'data'
export type PortDirection = 'input' | 'output' | 'bidirectional' | 'passive' | 'not_applicable'
export type ValidationState = 'draft' | 'reviewed' | 'validated' | 'unknown' | 'not_validated'
export type ConnectionStatus = 'valid' | 'invalid' | 'conditional' | 'not_evaluable'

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
  primitives: Array<{ id: string; type: 'line' | 'polyline' | 'rect' | 'circle' | 'text'; points: number[]; text?: string }>
  mirrorX: boolean; mirrorY: boolean
  portPositions?: Record<string, { x: number; y: number }>
}
export interface ComponentRevision {
  revisionId: string; revision: number; version: string; createdAt: string
  lifecycle: 'draft' | 'in_review' | 'validated' | 'published' | 'rejected' | 'obsolete'
  code: string; name: string; family: string; domains: ComponentDomain[]; ata: string[]
  manufacturer: string | null; manufacturerReference: string | null
  symbol: SymbolDefinition; symbolVariants?: Array<SymbolDefinition & { variantId: string }>; ports: ComponentPort[]; parameters: ParameterDefinition[]
  behavior: { modelId: string | null; version: string | null; kind: 'logical' | 'physical' | 'unknown'; states: string[]; commands: string[]; observations: string[]; validation: ValidationState }
  failures: Array<{ id: string; name: string; effect: string | null; verification: string | null; validation: ValidationState }>
  applicability: Array<{ manufacturer: string | null; aircraftFamily: string | null; configuration: string | null; source: string | null }>
  validation: { graphics: ValidationState; connectivity: ValidationState; physics: ValidationState; references: string[] }
}
export interface ComponentRecord { id: string; currentRevisionId: string; revisions: ComponentRevision[] }
export interface ComponentCatalog { schemaVersion: 1; catalogId: string; components: ComponentRecord[] }

export interface ConnectionContext { converter?: { componentId: string; reviewed: boolean }; sourceParameters?: Record<string, unknown>; targetParameters?: Record<string, unknown> }
export interface ConnectionDiagnostic { status: ConnectionStatus; code: string; explanation: string; violations: string[]; warnings: string[] }
export interface ConnectionInterfaceDefinition {
  id: string; domain: ComponentDomain; label: string; requiredProperties: string[]; description: string
}
