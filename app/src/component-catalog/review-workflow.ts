import type { ComponentRevision, ComponentReviewWorkflow } from './types'

export type ReviewActionResult = { ok: true; revision: ComponentRevision } | { ok: false; reason: string }

export function transitionReviewWorkflow(revision: ComponentRevision, action: 'begin_test' | 'review' | 'approve', responsible: string, evidence: string[] = []): ReviewActionResult {
  const name = responsible.trim()
  const workflow: ComponentReviewWorkflow = structuredClone(revision.reviewWorkflow ?? {
    stage: 'draft', tester: null, reviewer: null, approver: null, evidence: [], externalApproval: 'none',
  })
  if (!name) return { ok: false, reason: 'Indique el responsable de esta etapa.' }
  if (action === 'begin_test') {
    if (workflow.stage !== 'draft') return { ok: false, reason: 'El ensayo solo puede comenzar desde Borrador.' }
    workflow.stage = 'in_test'; workflow.tester = name
  } else if (action === 'review') {
    if (workflow.stage !== 'in_test') return { ok: false, reason: 'La revisión requiere una ficha en ensayo.' }
    const references = evidence.map((item) => item.trim()).filter(Boolean)
    if (references.length === 0) return { ok: false, reason: 'Agregue al menos una evidencia de revisión.' }
    workflow.stage = 'reviewed'; workflow.reviewer = name; workflow.evidence = [...new Set([...workflow.evidence, ...references])]
  } else {
    if (workflow.stage !== 'reviewed') return { ok: false, reason: 'La aprobación requiere una revisión completada.' }
    if (workflow.evidence.length === 0) return { ok: false, reason: 'La aprobación requiere evidencia registrada.' }
    workflow.stage = 'approved_for_library'; workflow.approver = name; workflow.externalApproval = 'none'
  }
  return { ok: true, revision: { ...structuredClone(revision), reviewWorkflow: workflow, ...(action === 'approve' ? { lifecycle: 'published' as const } : {}) } }
}
