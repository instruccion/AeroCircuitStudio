import { describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, currentRevision } from './catalog'
import { transitionReviewWorkflow } from './review-workflow'

const revision = currentRevision(DEFAULT_CATALOG.components[0]!)

describe('aprobación interna', () => {
  it('requiere responsable y evidencia, conserva transiciones explícitas y no modifica el origen', () => {
    expect(transitionReviewWorkflow(revision, 'begin_test', ' ')).toMatchObject({ ok: false })
    const testing = transitionReviewWorkflow(revision, 'begin_test', 'Técnico A')
    expect(testing.ok).toBe(true)
    if (!testing.ok) return
    expect(transitionReviewWorkflow(testing.revision, 'review', 'Revisor B')).toMatchObject({ ok: false })
    const reviewed = transitionReviewWorkflow(testing.revision, 'review', 'Revisor B', ['Registro de prueba local'])
    expect(reviewed.ok).toBe(true)
    if (!reviewed.ok) return
    const approved = transitionReviewWorkflow(reviewed.revision, 'approve', 'Responsable C')
    expect(approved.ok && approved.revision.reviewWorkflow).toMatchObject({ stage: 'approved_for_library', externalApproval: 'none', approver: 'Responsable C' })
    expect(revision.lifecycle).not.toBe('published')
  })
})
