import { beforeEach, describe, expect, it } from 'vitest'
import type { SyntheticComponentDraft } from './mariadb-test-client'
import { clearPendingSyntheticDraftIfMatches, comparePendingWithServer, readPendingSyntheticDraft, storePendingSyntheticDraft, SYNTHETIC_PENDING_KEY } from './synthetic-pending-recovery'

const makeDraft = (): SyntheticComponentDraft => ({
  componentId: 'db03-ui-synthetic-pending-test', code: 'DB03-PENDING', expectedRowVersion: 4,
  revision: {
    revisionId: 'db03-ui-synthetic-pending-test@0.1.0', revisionNumber: 1, versionLabel: '0.1.0', lifecycle: 'draft',
    metadata: { synthetic: true, testScope: 'DB-03', frontendRecordId: 'db03-ui-synthetic-pending-test', frontendRevision: { revisionId: 'db03-ui-synthetic-pending-test@0.1.0' } },
    representations: [], terminals: [], states: [], transitions: [],
  },
})

describe('diario temporal de borradores DB-03', () => {
  beforeEach(() => localStorage.clear())

  it('persists only the isolated synthetic key and restores its identity/version', () => {
    localStorage.setItem('aerocircuit.component-catalog.v1', 'original-untouched')
    const saved = storePendingSyntheticDraft(makeDraft(), new Date('2026-11-16T12:00:00.000Z'))
    expect(readPendingSyntheticDraft()).toEqual(saved)
    expect(saved).toMatchObject({ componentId: 'db03-ui-synthetic-pending-test', sourceRevisionId: 'db03-ui-synthetic-pending-test@0.1.0', expectedRowVersion: 4 })
    expect(localStorage.getItem('aerocircuit.component-catalog.v1')).toBe('original-untouched')
    expect(localStorage.getItem(SYNTHETIC_PENDING_KEY)).not.toBeNull()
  })

  it('rejects non-synthetic, published or unversioned content without writing', () => {
    const original = makeDraft()
    expect(() => storePendingSyntheticDraft({ ...original, componentId: 'real-component' })).toThrow(/Solo se puede recuperar/)
    expect(() => storePendingSyntheticDraft({ ...original, expectedRowVersion: undefined })).toThrow(/Solo se puede recuperar/)
    expect(() => storePendingSyntheticDraft({ ...original, revision: { ...original.revision, lifecycle: 'published' } })).toThrow(/Solo se puede recuperar/)
    expect(localStorage.getItem(SYNTHETIC_PENDING_KEY)).toBeNull()
  })

  it('clears only the exact version acknowledged by the server', () => {
    const saved = makeDraft()
    storePendingSyntheticDraft(saved)
    expect(clearPendingSyntheticDraftIfMatches({ ...saved, revision: { ...saved.revision, versionLabel: 'different' } })).toBe(false)
    expect(readPendingSyntheticDraft()).not.toBeNull()
    expect(clearPendingSyntheticDraftIfMatches(saved)).toBe(true)
    expect(readPendingSyntheticDraft()).toBeNull()
  })

  it('recovers a lost response after commit only when the complete server receipt hash matches', () => {
    const pending = storePendingSyntheticDraft(makeDraft())
    expect(comparePendingWithServer(pending, { rowVersion: 5, currentRevisionId: pending.sourceRevisionId, lifecycle: 'draft', contentSha256: 'sha-mismatch' }, 'sha-expected')).toEqual({ matchesPending: false, canRetry: false, conflict: true })
    expect(readPendingSyntheticDraft()).not.toBeNull()
    expect(comparePendingWithServer(pending, { rowVersion: 5, currentRevisionId: pending.sourceRevisionId, lifecycle: 'draft', contentSha256: 'sha-expected' }, 'sha-expected')).toEqual({ matchesPending: true, canRetry: false, conflict: false })
    expect(clearPendingSyntheticDraftIfMatches(pending.draft)).toBe(true)
    expect(readPendingSyntheticDraft()).toBeNull()
  })

  it('allows retry only at the exact base version and never overrides another session or a published revision', () => {
    const pending = storePendingSyntheticDraft(makeDraft())
    expect(comparePendingWithServer(pending, { rowVersion: 4, currentRevisionId: pending.sourceRevisionId, lifecycle: 'draft', contentSha256: 'old' }, 'new')).toEqual({ matchesPending: false, canRetry: true, conflict: false })
    expect(comparePendingWithServer(pending, { rowVersion: 5, currentRevisionId: pending.sourceRevisionId, lifecycle: 'draft', contentSha256: 'other-session' }, 'new').conflict).toBe(true)
    expect(comparePendingWithServer(pending, { rowVersion: 5, currentRevisionId: pending.sourceRevisionId, lifecycle: 'published', contentSha256: 'new' }, 'new').conflict).toBe(true)
    expect(readPendingSyntheticDraft()).not.toBeNull()
  })
})
