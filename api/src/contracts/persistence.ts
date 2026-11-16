export interface PersistedRevisionRef {
  componentId: string
  revisionId: string
  representationId: string
}

export interface SaveReceipt {
  aggregateId: string
  rowVersion: number
  savedAt: string
  contentSha256: string
}

export interface ExpectedVersion { expectedRowVersion: number }

export interface ComponentRepositoryContract {
  getCurrent(componentId: string): Promise<unknown | null>
  getRevision(ref: PersistedRevisionRef): Promise<unknown | null>
  appendRevision(componentId: string, expectedRowVersion: number, immutableRevision: unknown): Promise<SaveReceipt>
}

export interface SchematicRepositoryContract {
  loadDocument(documentId: string): Promise<unknown | null>
  saveDocument(documentId: string, expectedRowVersion: number | null, validatedDocument: unknown): Promise<SaveReceipt>
}

export interface PersistenceErrorPayload { error: 'DATABASE_UNAVAILABLE' | 'VERSION_CONFLICT' | 'VALIDATION_FAILED' | 'NOT_FOUND' | 'INTERNAL_ERROR'; message: string }

// No method returns defaults on missing rows or database errors. The caller must preserve its current state and surface the failure.
export function requirePersisted<T>(value: T | null, entity: string): T {
  if (value === null) throw Object.assign(new Error(`${entity} no encontrado en la persistencia.`), { code: 'NOT_FOUND' as const })
  return value
}
