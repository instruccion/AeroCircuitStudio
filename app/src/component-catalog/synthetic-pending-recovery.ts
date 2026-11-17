import type { SyntheticComponentDraft } from './mariadb-test-client'

export const SYNTHETIC_PENDING_KEY = 'aerocircuit.db03.synthetic.pending.v1'
const SYNTHETIC_PREFIX = 'db03-ui-synthetic-'
const stableJson = (value: unknown): string => JSON.stringify(value, (_key, child: unknown) => child && typeof child === 'object' && !Array.isArray(child) ? Object.fromEntries(Object.entries(child).sort(([a], [b]) => a.localeCompare(b))) : child)

export interface PendingSyntheticDraft {
  schemaVersion: 1
  componentId: string
  sourceRevisionId: string
  expectedRowVersion: number
  savedLocallyAt: string
  draft: SyntheticComponentDraft
}

export interface PendingServerState { rowVersion: number; currentRevisionId: string; lifecycle: string; contentSha256: string }
export interface PendingComparisonResult { matchesPending: boolean; canRetry: boolean; conflict: boolean }

/** Reconciles a possibly committed request without authorizing an overwrite. */
export function comparePendingWithServer(pending: PendingSyntheticDraft, server: PendingServerState, localSha256: string): PendingComparisonResult {
  const sameRevision = server.currentRevisionId === pending.sourceRevisionId
  const matchesPending = sameRevision && server.lifecycle === 'draft'
    && server.rowVersion === pending.expectedRowVersion + 1
    && server.contentSha256 === localSha256
  const canRetry = sameRevision && server.lifecycle === 'draft'
    && server.rowVersion === pending.expectedRowVersion
  return { matchesPending, canRetry, conflict: !matchesPending && !canRetry }
}

function isPending(value: unknown): value is PendingSyntheticDraft {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<PendingSyntheticDraft>
  const draft = item.draft
  return item.schemaVersion === 1
    && typeof item.componentId === 'string' && item.componentId.startsWith(SYNTHETIC_PREFIX)
    && typeof item.sourceRevisionId === 'string' && item.sourceRevisionId.length > 0
    && Number.isInteger(item.expectedRowVersion) && Number(item.expectedRowVersion) > 0
    && Boolean(draft && draft.componentId === item.componentId
      && draft.expectedRowVersion === item.expectedRowVersion
      && draft.revision.revisionId === item.sourceRevisionId
      && draft.revision.lifecycle === 'draft'
      && draft.revision.metadata.synthetic === true
      && draft.revision.metadata.testScope === 'DB-03')
}

/** Writes only the isolated DB-03 recovery key. This is a pending-work journal,
 * never a catalog repository or a fallback used to populate the local catalog. */
export function storePendingSyntheticDraft(draft: SyntheticComponentDraft, now = new Date()): PendingSyntheticDraft {
  if (!draft.componentId.startsWith(SYNTHETIC_PREFIX)
    || !Number.isInteger(draft.expectedRowVersion) || Number(draft.expectedRowVersion) < 1
    || draft.revision.lifecycle !== 'draft'
    || draft.revision.metadata.synthetic !== true
    || draft.revision.metadata.testScope !== 'DB-03') {
    throw new Error('Solo se puede recuperar un borrador sintético DB-03; no se escribió almacenamiento local.')
  }
  const entry: PendingSyntheticDraft = {
    schemaVersion: 1,
    componentId: draft.componentId,
    sourceRevisionId: draft.revision.revisionId,
    expectedRowVersion: Number(draft.expectedRowVersion),
    savedLocallyAt: now.toISOString(),
    draft: structuredClone(draft),
  }
  try { localStorage.setItem(SYNTHETIC_PENDING_KEY, JSON.stringify(entry)) }
  catch { throw new Error('No se pudo guardar el borrador temporal recuperable; los cambios siguen solo en memoria y no se enviaron.') }
  return entry
}

export function readPendingSyntheticDraft(): PendingSyntheticDraft | null {
  let raw: string | null
  try { raw = localStorage.getItem(SYNTHETIC_PENDING_KEY) }
  catch { return null }
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    return isPending(value) ? value : null
  } catch {
    return null
  }
}

export function hasUnrecognizedPendingSyntheticDraft(): boolean {
  try {
    const raw = localStorage.getItem(SYNTHETIC_PENDING_KEY)
    return raw !== null && !readPendingSyntheticDraft()
  } catch { return true }
}

/** Remove only the exact payload whose server receipt was validated. If the
 * user has typed a newer snapshot since that request began, retain it. */
export function clearPendingSyntheticDraftIfMatches(draft: SyntheticComponentDraft): boolean {
  const current = readPendingSyntheticDraft()
  if (!current || stableJson(current.draft) !== stableJson(draft)) return false
  try { localStorage.removeItem(SYNTHETIC_PENDING_KEY); return true }
  catch { return false }
}
