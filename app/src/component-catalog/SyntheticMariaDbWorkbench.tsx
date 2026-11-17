import { useEffect, useState } from 'react'
import type { ComponentRecord, ComponentRevision, SymbolDefinition } from './types'
import SymbolVectorEditor from './SymbolVectorEditor'
import { defaultOperationalModel } from './operational-model'
import { parseSafeSvgGeometry } from './svg-import'
import { MariaDbSyntheticClient, componentDraftSha256, syntheticModeRequested } from './mariadb-test-client'
import type { ComponentIdentity, PersistenceStatus, SyntheticComponentDraft } from './mariadb-test-client'
import { fromSyntheticPersistence, toSyntheticPersistence } from './mariadb-component-mapper'
import type { PersistedRevision } from './mariadb-component-mapper'
import { makeDb03SyntheticDraft } from './synthetic-fixture'
import { clearPendingSyntheticDraftIfMatches, comparePendingWithServer, hasUnrecognizedPendingSyntheticDraft, readPendingSyntheticDraft, storePendingSyntheticDraft } from './synthetic-pending-recovery'
import type { PendingSyntheticDraft } from './synthetic-pending-recovery'
import './SyntheticMariaDbWorkbench.css'

const API_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:3301'
const client = new MariaDbSyntheticClient(API_URL, syntheticModeRequested())
const initialPending = readPendingSyntheticDraft()
const messageForStatus: Record<PersistenceStatus, string> = {
  'sin-cambios': 'Sin cambios', 'cambios-pendientes': 'Cambios pendientes', guardando: 'Guardando en MariaDB…',
  guardado: 'Guardado en MariaDB', error: 'Error al guardar · borrador temporal conservado', conflicto: 'Conflicto · no se sobrescribieron cambios remotos',
}

function decodeRevision(value: Record<string, unknown>): PersistedRevision {
  const row = value as unknown as Record<string, unknown>
  return {
    revision_id: String(row.revision_id), revision_number: Number(row.revision_number), version_label: String(row.version_label), lifecycle: String(row.lifecycle),
    metadata: row.metadata as Record<string, unknown>,
    representations: (row.representations as Array<Record<string, unknown>>).map((item) => ({ representation_id: String(item.representation_id), symbol_level: Number(item.symbol_level) as 1 | 2 | 3, variant_id: String(item.variant_id), width: Number(item.width), height: Number(item.height), geometry: item.geometry as Record<string, unknown> })),
    terminals: (row.terminals as Array<Record<string, unknown>>).map((item) => ({ terminal_id: String(item.terminal_id), properties: item.properties as Record<string, unknown> })),
    positions: (row.positions as Array<Record<string, unknown>>).map((item) => ({ representation_id: String(item.representation_id), terminal_id: String(item.terminal_id), x: item.x as number | string, y: item.y as number | string })),
    states: (row.states as Array<Record<string, unknown>>).map((item) => ({ state_id: String(item.state_id), label: String(item.label), state_kind: String(item.state_kind), is_initial: item.is_initial as boolean | number, data: item.data as Record<string, unknown> })),
    transitions: (row.transitions as Array<Record<string, unknown>>).map((item) => ({ transition_id: String(item.transition_id), from_state_id: String(item.from_state_id), to_state_id: String(item.to_state_id), data: item.data as Record<string, unknown> })),
  }
}

function recordFromPending(pending: PendingSyntheticDraft): ComponentRecord {
  const snapshot = pending.draft.revision.metadata.frontendRevision
  const frontendId = pending.draft.revision.metadata.frontendRecordId
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) || typeof frontendId !== 'string') throw new Error('El diario temporal no contiene una revisión sintética completa.')
  const revision = structuredClone(snapshot) as ComponentRevision
  if (revision.revisionId !== pending.sourceRevisionId || revision.lifecycle !== 'draft') throw new Error('El diario temporal no coincide con su revisión de origen.')
  return { id: frontendId, currentRevisionId: pending.sourceRevisionId, revisions: [revision] }
}

interface ServerComparison { rowVersion: number; lifecycle: string; currentRevisionId: string; path: string; terminals: string; canRetry: boolean; matchesPending: boolean }

export default function SyntheticMariaDbWorkbench({ onBack }: { onBack: () => void }) {
  const [identities, setIdentities] = useState<ComponentIdentity[]>([])
  const [pending, setPending] = useState<PendingSyntheticDraft | null>(initialPending)
  const [record, setRecord] = useState<ComponentRecord | null>(() => initialPending ? recordFromPending(initialPending) : null)
  const [selectedId, setSelectedId] = useState(initialPending?.componentId ?? '')
  const [rowVersion, setRowVersion] = useState(initialPending?.expectedRowVersion ?? 0)
  const [status, setStatus] = useState<PersistenceStatus>(initialPending ? 'cambios-pendientes' : 'sin-cambios')
  const [notice, setNotice] = useState(initialPending ? `Se recuperó el borrador local de ${initialPending.componentId}; aún no está confirmado por MariaDB.` : 'Este espacio aislado contiene únicamente componentes sintéticos DB-03.')
  const [busy, setBusy] = useState(false)
  const [journalReady, setJournalReady] = useState(!hasUnrecognizedPendingSyntheticDraft())
  const [recoveredPending, setRecoveredPending] = useState(Boolean(initialPending))
  const [comparison, setComparison] = useState<ServerComparison | null>(null)
  const [comparisonOpen, setComparisonOpen] = useState(false)
  const [editorVisualState, setEditorVisualState] = useState('base')
  const [representationLevel, setRepresentationLevel] = useState<number | 'base'>('base')
  const revision = record?.revisions.find((item) => item.revisionId === record.currentRevisionId) ?? null
  const editable = revision?.lifecycle === 'draft'
  const requiresComparison = recoveredPending || status === 'error' || status === 'conflicto'

  const refresh = async (preferredId?: string) => {
    setBusy(true)
    try {
      const all = await client.listComponents()
      const synthetic = all.filter((item) => item.componentId.startsWith('db03-ui-synthetic-') && item.currentRevisionId)
      setIdentities(synthetic)
      const localPending = readPendingSyntheticDraft()
      if (localPending) {
        setPending(localPending)
        setSelectedId(localPending.componentId)
        setRowVersion(localPending.expectedRowVersion)
        setStatus((current) => current === 'error' || current === 'conflicto' ? current : 'cambios-pendientes')
        setNotice(`Borrador local recuperado de ${localPending.componentId}. Compara con MariaDB antes de reintentar.`)
        return
      }
      const nextId = preferredId && synthetic.some((item) => item.componentId === preferredId) ? preferredId : synthetic[0]?.componentId ?? ''
      setSelectedId(nextId)
      if (!nextId) { setRecord(null); setRowVersion(0); setStatus('sin-cambios'); return }
      const identity = synthetic.find((item) => item.componentId === nextId)!
      const stored = await client.getRevision(nextId, identity.currentRevisionId!)
      setRepresentationLevel('base')
      setEditorVisualState('base')
      setRecord(fromSyntheticPersistence(decodeRevision(stored)))
      setRowVersion(identity.rowVersion)
      setStatus('sin-cambios')
      setNotice(`Revisión ${identity.currentRevisionId} recuperada desde MariaDB.`)
    } catch (error) {
      setStatus(client.status === 'sin-cambios' ? 'error' : client.status)
      setNotice(error instanceof Error ? error.message : 'No se pudo consultar MariaDB; no se cargó un catálogo predeterminado.')
    } finally { setBusy(false) }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(initialPending?.componentId) }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  const openSelected = async (id: string) => {
    if (pending) return
    setSelectedId(id)
    setRepresentationLevel('base')
    setEditorVisualState('base')
    const identity = identities.find((item) => item.componentId === id)
    if (!identity?.currentRevisionId) return
    setBusy(true)
    try {
      setRecord(fromSyntheticPersistence(decodeRevision(await client.getRevision(id, identity.currentRevisionId))))
      setRowVersion(identity.rowVersion)
      setStatus('sin-cambios')
      setNotice(`Recuperado ${identity.code} · ${identity.currentRevisionId}`)
    } catch (error) { setStatus(client.status); setNotice(error instanceof Error ? error.message : 'No se pudo abrir la revisión.') }
    finally { setBusy(false) }
  }

  const changeRevision = (update: (current: ComponentRevision) => ComponentRevision) => {
    if (!record || !revision || !editable || busy) return
    const nextRecord = { ...record, revisions: record.revisions.map((item) => item.revisionId === revision.revisionId ? update(item) : item) }
    const nextRevision = nextRecord.revisions.find((item) => item.revisionId === revision.revisionId)!
    setRecord(nextRecord)
    setComparison(null)
    try {
      const entry = storePendingSyntheticDraft(toSyntheticPersistence(nextRecord, nextRevision, rowVersion))
      setPending(entry)
      setJournalReady(true)
      setStatus('cambios-pendientes')
      setNotice('Cambios escritos en el diario temporal local; todavía no están confirmados por MariaDB.')
    } catch (error) {
      setJournalReady(false)
      setStatus('error')
      setNotice(error instanceof Error ? error.message : 'No se pudo conservar el borrador temporal.')
    }
  }

  const createFixture = async () => {
    setBusy(true)
    const draft = makeDb03SyntheticDraft()
    try {
      setStatus('guardando')
      const receipt = await client.saveDraft(draft)
      const id = String(receipt.aggregateId)
      setStatus('guardado')
      await refresh(id)
    } catch (error) { setStatus(client.status); setNotice(error instanceof Error ? error.message : 'No se pudo crear el componente sintético.') }
    finally { setBusy(false) }
  }

  const compareWithServer = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const identity = await client.getComponentIdentity(pending.componentId)
      if (!identity.currentRevisionId) throw new Error('MariaDB no tiene una revisión vigente para comparar.')
      const remote = await client.getRevision(pending.componentId, identity.currentRevisionId)
      const remoteLifecycle = String(remote.lifecycle)
      const remoteRecord = fromSyntheticPersistence(decodeRevision(remote))
      const remoteRevision = remoteRecord.revisions.find((item) => item.revisionId === identity.currentRevisionId)
      if (!remoteRevision) throw new Error('La revisión del servidor no se pudo reconstruir íntegramente.')
      const localHash = await componentDraftSha256(pending.componentId, pending.draft.revision)
      const remoteDraft = toSyntheticPersistence(remoteRecord, remoteRevision, pending.expectedRowVersion)
      const remoteHash = await componentDraftSha256(pending.componentId, remoteDraft.revision)
      const result = comparePendingWithServer(pending, { rowVersion: identity.rowVersion, currentRevisionId: identity.currentRevisionId, lifecycle: remoteLifecycle, contentSha256: remoteHash }, localHash)
      const { matchesPending, canRetry } = result
      const remoteRepresentations = Array.isArray(remote.representations) ? remote.representations as Array<Record<string, unknown>> : []
      const geometry = remoteRepresentations[0]?.geometry && typeof remoteRepresentations[0].geometry === 'object' ? remoteRepresentations[0].geometry as Record<string, unknown> : {}
      setComparison({
        rowVersion: identity.rowVersion,
        lifecycle: remoteLifecycle,
        currentRevisionId: identity.currentRevisionId,
        path: String(geometry.path ?? ''),
        terminals: JSON.stringify(remote.terminals, null, 2),
        canRetry,
        matchesPending,
      })
      if (matchesPending) {
        if (!clearPendingSyntheticDraftIfMatches(pending.draft)) throw new Error('El servidor ya confirmó exactamente el contenido, pero el diario local cambió; se conserva para revisión.')
        setPending(null); setRecoveredPending(false); setRecord(remoteRecord); setRowVersion(identity.rowVersion); setStatus('guardado')
        setNotice('La operación ya estaba confirmada en MariaDB con el mismo SHA-256; se retiró el diario exacto sin repetir el guardado.')
      } else {
        setStatus(canRetry ? 'cambios-pendientes' : 'conflicto')
        setNotice(canRetry ? 'La versión del servidor coincide con la base del borrador; puedes reintentar explícitamente.' : 'El servidor cambió de versión o estado. Se bloqueó el reintento para proteger los cambios remotos.')
      }
    } catch (error) {
      setStatus(client.status)
      setNotice(error instanceof Error ? error.message : 'No se pudo comparar con MariaDB; el borrador local se conserva.')
    } finally { setBusy(false) }
  }

  const save = async () => {
    if (!record || !revision || !editable || busy || !journalReady || (requiresComparison && !comparison?.canRetry)) return
    const draft: SyntheticComponentDraft = toSyntheticPersistence(record, revision, rowVersion)
    if (pending && (pending.componentId !== draft.componentId || pending.sourceRevisionId !== draft.revision.revisionId || pending.expectedRowVersion !== draft.expectedRowVersion)) {
      setStatus('conflicto'); setNotice('La identidad o versión esperada del diario cambió; no se envió el borrador.'); return
    }
    setBusy(true)
    try {
      setStatus('guardando')
      const identity = await client.getComponentIdentity(draft.componentId)
      if (identity.rowVersion !== rowVersion || identity.currentRevisionId !== draft.revision.revisionId) throw Object.assign(new Error('MariaDB cambió desde la versión de origen; compara antes de reintentar.'), { code: 'VERSION_CONFLICT' })
      const remote = await client.getRevision(draft.componentId, draft.revision.revisionId)
      if (remote.lifecycle !== 'draft') throw Object.assign(new Error('La revisión dejó de ser draft; el borrador local se conserva y no se sobrescribirá.'), { code: 'VERSION_CONFLICT' })
      const expectedHash = await componentDraftSha256(draft.componentId, draft.revision)
      const receipt = await client.updateDraft(draft)
      if (receipt.aggregateId !== draft.componentId || Number(receipt.rowVersion) !== rowVersion + 1 || receipt.contentSha256 !== expectedHash) throw Object.assign(new Error('El recibo no coincide con el contenido/version esperado; se mantiene el borrador temporal.'), { code: 'RECEIPT_MISMATCH' })
      const removed = clearPendingSyntheticDraftIfMatches(draft)
      if (!removed && pending) throw Object.assign(new Error('MariaDB confirmó esta versión, pero existe un diario local más reciente que se conserva.'), { code: 'NEWER_LOCAL_DRAFT' })
      setPending(null)
      setRecoveredPending(false)
      setComparison(null)
      setRowVersion(Number(receipt.rowVersion))
      setStatus('guardado')
      setNotice('Transacción confirmada por MariaDB; SHA-256 y rowVersion verificados. El diario exacto se retiró.')
      await refresh(record.id)
    } catch (error) {
      setStatus(client.status === 'conflicto' || (error as { code?: string })?.code === 'VERSION_CONFLICT' ? 'conflicto' : 'error')
      if ((error as { code?: string })?.code === 'VERSION_CONFLICT') setRecoveredPending(true)
      setNotice(error instanceof Error ? error.message : 'Error al guardar; el diario temporal sigue disponible.')
    } finally { setBusy(false) }
  }

  const selectedRepresentation = revision ? (representationLevel !== 'base' ? revision.symbolVariants?.find((item) => item.level === representationLevel) ?? revision.symbol : revision.symbol) : undefined
  const editorRevision = revision && selectedRepresentation ? { ...revision, symbol: selectedRepresentation } : revision
  const localSummary = revision ? JSON.stringify({ symbol: selectedRepresentation, ports: revision.ports }, null, 2) : ''
  const addSyntheticRepresentation = () => {
    if (!revision || !editable || busy || pending) return
    const occupied = new Set([revision.symbol.level ?? 3, ...(revision.symbolVariants ?? []).map((item) => item.level)])
    const level = ([1, 2, 3] as const).find((item) => !occupied.has(item))
    if (!level) { setNotice('La revisión sintética ya tiene los tres niveles de representación.'); return }
    const variantId = `db03-synthetic-level-${level}`
    const variant: SymbolDefinition & { variantId: string } = { ...structuredClone(revision.symbol), level, variantId }
    changeRevision((current) => ({ ...current, symbolVariants: [...(current.symbolVariants ?? []).filter((item) => item.level !== level), variant] }))
    setRepresentationLevel(level)
    setEditorVisualState('base')
  }

  return <main className="db03-workbench">
    <header><button type="button" onClick={onBack}>← Volver</button><div><b>AEROCIRCUIT STUDIO / ENSAYO DE PERSISTENCIA</b><strong>MariaDB · aerocircuit_studio_test · datos sintéticos</strong></div><span className={`db03-status db03-${status}`}>{messageForStatus[status]}</span></header>
    <section className="db03-panel">
      <h1>Estudio de Componentes · modo sintético</h1>
      <p>Este espacio aislado usa IDs <code>db03-ui-synthetic-*</code>. Un diario temporal separado conserva cambios no confirmados; no contiene ni sustituye el catálogo original.</p>
      {hasUnrecognizedPendingSyntheticDraft() && <p role="alert">Hay datos en el espacio de recuperación que no se reconocen. No se sobrescribirán ni se cargarán parcialmente.</p>}
      <div className="db03-toolbar"><label>Componente de ensayo<select aria-label="Componente sintético de ensayo" value={selectedId} disabled={busy || Boolean(pending)} onChange={(event) => void openSelected(event.target.value)}><option value="">Selecciona un componente sintético</option>{identities.map((item) => <option key={item.componentId} value={item.componentId}>{item.code} · {item.componentId}</option>)}</select></label><button type="button" disabled={busy} onClick={() => void refresh(selectedId || undefined)}>Recargar desde MariaDB</button><button type="button" disabled={busy || Boolean(pending) || !journalReady} onClick={() => void createFixture()}>Crear componente sintético</button></div>
      {record && revision ? <>
        <div className="db03-meta"><span>ID: <code>{record.id}</code></span><span>Revisión: <code>{revision.revisionId}</code></span><span>Estado: <b>{revision.lifecycle}</b></span><span>rowVersion base: <b>{rowVersion}</b></span>{pending && <span>Origen local: <b>{new Date(pending.savedLocallyAt).toLocaleString()}</b></span>}</div>
        <div className="db03-editor"><label>Nombre<input value={revision.name} disabled={!editable || busy || !journalReady} onChange={(event) => changeRevision((current) => ({ ...current, name: event.target.value }))}/></label></div>
        <div className="db03-representation-controls"><label>Representación sintética<select aria-label="Representación sintética" value={representationLevel} disabled={!editable || busy || !journalReady} onChange={(event) => { setRepresentationLevel(event.target.value === 'base' ? 'base' : Number(event.target.value)); setEditorVisualState('base') }}><option value="base">Base · Nivel {revision.symbol.level ?? 3}</option>{(revision.symbolVariants ?? []).map((item) => <option key={item.variantId} value={item.level}>Variante · Nivel {item.level}</option>)}</select></label><button type="button" disabled={!editable || busy || !journalReady || (revision.symbolVariants?.length ?? 0) >= 2} onClick={addSyntheticRepresentation}>Añadir variante gráfica sintética</button></div>
        <SymbolVectorEditor key={`${revision.revisionId}:${representationLevel}:${editorVisualState}`} revision={editorRevision!} symbol={selectedRepresentation!} stateOptions={representationLevel === 'base' ? (revision.behavior.operationalModel?.positions ?? defaultOperationalModel(revision.behavior.states).positions).map((position) => ({ id: position.id, label: position.label })) : []} activeState={editorVisualState} onStateChange={setEditorVisualState} onOpenStates={() => setNotice('Las posiciones operativas se mantienen en el modelo de comportamiento; este modo permite editar sus representaciones gráficas existentes.')} readOnly={!editable || busy || !journalReady} onChange={(patch) => changeRevision((current) => {
          if (representationLevel === 'base') return editorVisualState === 'base' ? { ...current, symbol: patch.symbol, ports: patch.ports } : { ...current, stateVariants: [...(current.stateVariants ?? []).filter((item) => item.stateId !== editorVisualState), { stateId: editorVisualState, symbol: patch.symbol }], ports: patch.ports }
          const updatedVariant: SymbolDefinition & { variantId: string } = { ...patch.symbol, level: representationLevel as 1 | 2 | 3, variantId: current.symbolVariants?.find((item) => item.level === representationLevel)?.variantId ?? `db03-synthetic-level-${representationLevel}` }
          return { ...current, symbolVariants: [...(current.symbolVariants ?? []).filter((item) => item.level !== representationLevel), updatedVariant], ports: patch.ports }
        })} onImportSvg={(file) => { if (!file || !revision) return; void file.text().then((source) => { const geometry = parseSafeSvgGeometry(source, selectedRepresentation?.level ?? 3); changeRevision((current) => representationLevel === 'base' ? ({ ...current, symbol: geometry }) : ({ ...current, symbolVariants: [...(current.symbolVariants ?? []).filter((item) => item.level !== representationLevel), { ...geometry, level: representationLevel as 1 | 2 | 3, variantId: current.symbolVariants?.find((item) => item.level === representationLevel)?.variantId ?? `db03-synthetic-level-${representationLevel}` }] })) }).catch((error: unknown) => setNotice(error instanceof Error ? error.message : 'No se pudo importar la geometría SVG sintética.')) }} onConvertSelection={() => setNotice('Convertir una selección en un componente nuevo no forma parte del ensayo de persistencia.')} />
        <h2>Terminales con identidad estable</h2><table><thead><tr><th>ID</th><th>Etiqueta</th><th>X</th><th>Y</th></tr></thead><tbody>{revision.ports.map((port) => <tr key={port.id}><td><code>{port.id}</code></td><td><input aria-label={`Etiqueta ${port.id}`} value={port.label} disabled={!editable || busy || !journalReady} onChange={(event) => changeRevision((current) => ({ ...current, ports: current.ports.map((item) => item.id === port.id ? { ...item, label: event.target.value, name: event.target.value } : item) }))}/></td><td>{port.x}</td><td>{port.y}</td></tr>)}</tbody></table>
        {pending && <button type="button" disabled={busy} onClick={() => void compareWithServer()}>Comparar borrador con MariaDB</button>}
        <button type="button" className="db03-save" disabled={!editable || busy || status === 'sin-cambios' || status === 'guardado' || !journalReady || (requiresComparison && !comparison?.canRetry)} onClick={() => void save()}>{requiresComparison ? 'Reintentar guardado verificado' : 'Guardar borrador en MariaDB'}</button>
        {comparison && <><button type="button" onClick={() => setComparisonOpen((value) => !value)}>{comparisonOpen ? 'Ocultar comparación' : 'Ver comparación'}</button>{comparisonOpen && <section aria-label="Comparación de versiones"><h3>Servidor · rowVersion {comparison.rowVersion} · {comparison.lifecycle} · {comparison.currentRevisionId}</h3><pre>{JSON.stringify({ path: comparison.path, terminals: JSON.parse(comparison.terminals) }, null, 2)}</pre><h3>Borrador local pendiente</h3><pre>{localSummary}</pre></section>}</>}
        {!editable && <p role="status">La revisión no es draft y se muestra en solo lectura.</p>}
      </> : <p>No hay componente DB-03 guardado todavía. Crea uno sintético o recupera desde la lista.</p>}
      <p className="db03-notice" role="status">{busy ? 'Comunicando con la API…' : notice}</p>
    </section>
  </main>
}
