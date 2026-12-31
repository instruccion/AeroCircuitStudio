/** API client for the explicitly selected synthetic-data mode. It is intentionally
 * not wired into the user's localStorage catalog or library registry. */
export type PersistenceStatus = 'sin-cambios' | 'cambios-pendientes' | 'guardando' | 'guardado' | 'error' | 'conflicto'

export interface ComponentIdentity {
  componentId: string
  code: string
  currentRevisionId: string | null
  rowVersion: number
}

export interface RevisionPayload {
  revisionId: string
  revisionNumber: number
  versionLabel: string
  lifecycle: 'draft' | 'in_review' | 'published' | string
  metadata: Record<string, unknown>
  representations: Array<{ representationId: string; level: 1 | 2 | 3; variantId: string; width: number; height: number; geometry: Record<string, unknown>; positions: Array<{ terminalId: string; x: number; y: number }> }>
  terminals: Array<{ terminalId: string; domain: string; interfaceId: string; direction: string; roleName: string; properties: Record<string, unknown> }>
  states: Array<{ stateId: string; label: string; kind: string; initial: boolean; data: Record<string, unknown> }>
  transitions: Array<{ transitionId: string; fromStateId: string; toStateId: string; data: Record<string, unknown> }>
}

export interface SyntheticComponentDraft {
  componentId: string
  code: string
  expectedRowVersion?: number
  revision: RevisionPayload
}

export interface LibraryRegistryDto {
  schemaVersion: 1
  libraries: Array<{ id: string; name: string; description: string | null; status: string; order: number }>
  categories: Array<{ id: string; libraryId: string; parentId: string | null; name: string; order: number }>
  memberships: Array<{ symbolDefinitionId: string; libraryId: string; categoryId: string | null }>
}

export class MariaDbSyntheticClient {
  readonly baseUrl: string
  readonly explicitlySynthetic: boolean
  status: PersistenceStatus = 'sin-cambios'

  constructor(baseUrl: string, explicitlySynthetic: boolean) {
    const url = new URL(baseUrl)
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('El modo DB de ensayo solo admite una API HTTP local.')
    this.baseUrl = url.toString().replace(/\/$/, '')
    this.explicitlySynthetic = explicitlySynthetic
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    if (!this.explicitlySynthetic) throw new Error('Activa explícitamente el modo de datos sintéticos antes de usar MariaDB.')
    let response: Response
    try {
      response = await fetch(`${this.baseUrl}${path}`, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } })
    } catch {
      this.status = 'error'
      throw new Error('MariaDB no está disponible; los cambios sintéticos siguen pendientes.')
    }
    const payload = await response.json().catch(() => ({})) as { error?: string; message?: string }
    if (!response.ok) {
      this.status = response.status === 409 ? 'conflicto' : 'error'
      throw Object.assign(new Error(payload.message ?? `La API respondió HTTP ${response.status}.`), { code: payload.error ?? 'API_ERROR', status: response.status })
    }
    return payload as T
  }

  async listComponents(): Promise<ComponentIdentity[]> {
    const result = await this.request<{ components: ComponentIdentity[] }>('/api/v1/components')
    return result.components
  }

  async getRevision(componentId: string, revisionId: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v1/components/${encodeURIComponent(componentId)}/revisions/${encodeURIComponent(revisionId)}`)
  }

  async getComponentIdentity(componentId: string): Promise<ComponentIdentity> {
    return this.request(`/api/v1/components/${encodeURIComponent(componentId)}`)
  }

  async getLibraries(): Promise<LibraryRegistryDto> {
    return this.request('/api/v1/libraries')
  }

  async saveDraft(draft: SyntheticComponentDraft): Promise<Record<string, unknown>> {
    this.status = 'guardando'
    const creating = draft.expectedRowVersion === undefined
    const path = creating ? '/api/v1/components' : `/api/v1/components/${encodeURIComponent(draft.componentId)}/revisions`
    const receipt = await this.request<Record<string, unknown>>(path, { method: 'POST', body: JSON.stringify(draft) })
    this.status = 'guardado'
    return receipt
  }

  async updateDraft(draft: SyntheticComponentDraft): Promise<Record<string, unknown>> {
    if (draft.expectedRowVersion === undefined) throw new Error('La actualización draft requiere una rowVersion leída.')
    this.status = 'guardando'
    const path = `/api/v1/components/${encodeURIComponent(draft.componentId)}/revisions/${encodeURIComponent(draft.revision.revisionId)}/draft`
    const receipt = await this.request<Record<string, unknown>>(path, { method: 'PUT', body: JSON.stringify(draft) })
    this.status = 'guardado'
    return receipt
  }

  markDirty(): void { this.status = 'cambios-pendientes' }
}

export function syntheticModeRequested(search = window.location.search): boolean {
  return new URLSearchParams(search).get('dbMode') === 'synthetic'
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, child: unknown) => child && typeof child === 'object' && !Array.isArray(child) ? Object.fromEntries(Object.entries(child).sort(([a], [b]) => a.localeCompare(b))) : child)
}

export async function componentDraftSha256(componentId: string, revision: RevisionPayload): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Este navegador no permite verificar el recibo SHA-256; el borrador sigue pendiente.')
  const bytes = new TextEncoder().encode(canonical({ componentId, revision }))
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('')
}
