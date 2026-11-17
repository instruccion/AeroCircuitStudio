import { useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { assertValidCatalog, CONNECTION_INTERFACES, currentRevision, DEFAULT_CATALOG, localComponentRepository } from './component-catalog/catalog'
import type { ComponentCatalog, ComponentDomain, ComponentPort, ComponentRecord, ComponentRevision, ParameterDefinition, SymbolDefinition } from './component-catalog/types'
import type { OperatingPosition, OperationalTransition, SymbolDefinition as GraphicDefinition } from './component-catalog/types'
import { addOperatingPosition, addOperationalTransition, defaultOperationalModel, setInitialPosition as setInitialOperationalPosition } from './component-catalog/operational-model'
import ComponentLab from './component-lab/ComponentLab'
import SymbolVectorEditor from './component-catalog/SymbolVectorEditor'
import { transitionReviewWorkflow } from './component-catalog/review-workflow'
import { setDefaultInlinePorts, validateParameterDefinition } from './component-catalog/editing'
import { parseSafeSvgGeometry } from './component-catalog/svg-import'
import { appendGraphicRepresentation, replaceGraphicRepresentation } from './component-catalog/vector-clipboard'
import { groupPathForChild } from './component-catalog/vector-groups'
import { DEFAULT_GRAPHIC_STROKE, splitSvgSubpaths, svgDashArray } from './component-catalog/vector-geometry'
import { addLibraryMemberships, createLibrary, createLibraryCategory, DEFAULT_LIBRARY_REGISTRY, localLibraryRepository, removeLibraryMembership, renameLibrary, renameLibraryCategory } from './component-catalog/libraries'
import type { LibraryCategory, LibraryMembership, LibraryRegistry } from './component-catalog/libraries'
import SyntheticMariaDbWorkbench from './component-catalog/SyntheticMariaDbWorkbench'
import { syntheticModeRequested } from './component-catalog/mariadb-test-client'
import './ComponentStudio.css'

const tabs = ['Identificación', 'Símbolo', 'Terminales', 'Características', 'Estados y posiciones', 'Comportamiento', 'Fallas', 'Validación'] as const
type Tab = typeof tabs[number]
const domains: ComponentDomain[] = ['electrical_power', 'electrical_signal', 'electronic', 'hydraulic', 'pneumatic', 'fuel', 'mechanical', 'thermal', 'control', 'data']
const labels: Record<ComponentDomain, string> = { electrical_power: 'Eléctrico · potencia', electrical_signal: 'Eléctrico · señal', electronic: 'Electrónico', hydraulic: 'Hidráulico', pneumatic: 'Neumático', fuel: 'Combustible', mechanical: 'Mecánico', thermal: 'Térmico', control: 'Control', data: 'Datos' }
const freshSymbol = (level: 1 | 2 | 3 = 3): SymbolDefinition => ({ width: 90, height: 80, path: '', level, primitives: [], mirrorX: false, mirrorY: false })
function SymbolThumbnail({ symbol }: { symbol: SymbolDefinition }) {
  const paths = symbol.pathSubpaths ?? splitSvgSubpaths(symbol.path) ?? []
  const styleFor = (type: 'primitive' | 'path', id: string, style?: typeof DEFAULT_GRAPHIC_STROKE) => ({ ...DEFAULT_GRAPHIC_STROKE, ...symbol.defaultStroke, ...groupPathForChild(symbol, type, id).reduce((inherited, group) => ({ ...inherited, ...group.style }), {}), ...style })
  const wrap = (type: 'primitive' | 'path', id: string, node: ReactNode) => groupPathForChild(symbol, type, id).reduceRight<ReactNode>((child, group) => <g key={group.id} transform={`translate(${group.transform.x} ${group.transform.y}) translate(${group.bounds.x + group.bounds.width / 2} ${group.bounds.y + group.bounds.height / 2}) scale(${group.transform.scaleX} ${group.transform.scaleY}) translate(${-group.bounds.x - group.bounds.width / 2} ${-group.bounds.y - group.bounds.height / 2})`}>{child}</g>, node)
  const pathNodes = paths.map((part) => {
    const style = styleFor('path', part.id, part.stroke)
    return wrap('path', part.id, <path key={part.id} d={part.d} transform={`${part.transform ? `${part.transform} ` : ''}translate(${part.offsetX} ${part.offsetY})`} fill="none" stroke={style.color} strokeWidth={style.width} strokeDasharray={svgDashArray(style.dash)} strokeLinecap={style.lineCap} strokeLinejoin={style.lineJoin} opacity={style.opacity ?? 1}/>)
  })
  const primitiveNodes = symbol.primitives.map((shape) => {
    const style = styleFor('primitive', shape.id, shape.stroke)
    const props = { fill: 'none', stroke: style.color, strokeWidth: style.width, strokeDasharray: svgDashArray(style.dash), strokeLinecap: style.lineCap, strokeLinejoin: style.lineJoin, opacity: style.opacity ?? 1, transform: shape.rotation && shape.regularPolygon ? `rotate(${shape.rotation} ${shape.points.filter((_, index) => index % 2 === 0).reduce((a, b) => a + b, 0) / (shape.points.length / 2)} ${shape.points.filter((_, index) => index % 2 === 1).reduce((a, b) => a + b, 0) / (shape.points.length / 2)}) ${shape.transform ?? ''}` : shape.transform }
    const graphic = shape.type === 'line' ? <line key={shape.id} {...props} x1={shape.points[0]} y1={shape.points[1]} x2={shape.points[2]} y2={shape.points[3]}/> : shape.type === 'circle' && shape.ellipse ? <ellipse key={shape.id} {...props} cx={shape.points[0]! + shape.points[2]! / 2} cy={shape.points[1]! + shape.points[3]! / 2} rx={shape.points[2]! / 2} ry={shape.points[3]! / 2}/> : shape.type === 'circle' ? <circle key={shape.id} {...props} cx={shape.points[0]! + shape.points[2]! / 2} cy={shape.points[1]! + shape.points[2]! / 2} r={shape.points[2]! / 2}/> : shape.type === 'rect' ? <rect key={shape.id} {...props} x={shape.points[0]} y={shape.points[1]} width={shape.points[2]} height={shape.points[3]}/> : shape.type === 'polyline' ? <polyline key={shape.id} {...props} points={shape.points.reduce<string[]>((all, value, index) => index % 2 ? all : [...all, `${value},${shape.points[index + 1]}`], []).join(' ')}/> : null
    return graphic ? wrap('primitive', shape.id, graphic) : null
  })
  return <svg viewBox={`0 0 ${symbol.width} ${symbol.height}`}>{pathNodes}{!paths.length && symbol.path && <path d={symbol.path} fill="none" stroke={symbol.defaultStroke?.color ?? 'currentColor'} strokeWidth={symbol.defaultStroke?.width ?? 2}/>} {primitiveNodes}</svg>
}
function makeEmpty(id: string): ComponentRecord {
  const revision: ComponentRevision = { revisionId: `${id}@0.1.0`, revision: 1, version: '0.1.0', createdAt: new Date().toISOString(), lifecycle: 'draft', code: id.toUpperCase().replaceAll('.', '-'), name: 'Componente nuevo', family: 'Sin clasificar', domains: ['electrical_power'], ata: [], manufacturer: null, manufacturerReference: null, symbol: freshSymbol(), symbolVariants: [], ports: [], parameters: [], behavior: { modelId: null, version: null, kind: 'unknown', states: [], commands: [], observations: [], validation: 'unknown' }, failures: [], applicability: [], validation: { graphics: 'draft', connectivity: 'draft', physics: 'unknown', references: [] }, reviewWorkflow: { stage: 'draft', tester: null, reviewer: null, approver: null, evidence: [], externalApproval: 'none' } }
  return { id, currentRevisionId: revision.revisionId, revisions: [revision] }
}
function getLibraryCategoryPath(registry: LibraryRegistry, category: LibraryCategory): string {
  const names: string[] = []
  let current: LibraryCategory | undefined = category
  while (current) {
    names.unshift(current.name)
    const parentId: string | null = current.parentId
    current = parentId ? registry.categories.find((item) => item.id === parentId) : undefined
  }
  const libraryName = registry.libraries.find((item) => item.id === category.libraryId)?.name
  return [libraryName, ...names].filter(Boolean).join(' / ')
}
function uid(prefix: string) { return `${prefix}-${crypto.randomUUID().slice(0, 8)}` }
function readInitialCatalog() { try { return { catalog: localComponentRepository.load(), error: null as string | null } } catch (error) { return { catalog: structuredClone(DEFAULT_CATALOG), error: error instanceof Error ? error.message : 'El catálogo local no se pudo validar; importa una copia correcta antes de guardar.' } } }
function readInitialLibraryRegistry(knownSymbolDefinitionIds: ReadonlySet<string>) { try { return { registry: localLibraryRepository.load(knownSymbolDefinitionIds), error: null as string | null } } catch (error) { return { registry: structuredClone(DEFAULT_LIBRARY_REGISTRY), error: error instanceof Error ? error.message : 'El registro de bibliotecas local no se pudo validar.' } } }

function ReviewWorkflowPanel({ revision, responsible, evidence, onResponsible, onEvidence, onTransition }: { revision: ComponentRevision; responsible: string; evidence: string; onResponsible: (value: string) => void; onEvidence: (value: string) => void; onTransition: (action: 'begin_test' | 'review' | 'approve') => void }) {
  const workflow = revision.reviewWorkflow
  const stage = workflow?.stage ?? 'draft'
  return <section className="cs-review-workflow" aria-label="Aprobación interna de componente"><h3>Flujo interno de aprobación</h3><b>Estado: {stage}</b><label>Responsable de la acción<input aria-label="Responsable de revisión" value={responsible} onChange={(event) => onResponsible(event.target.value)} placeholder="Nombre identificable" /></label><label>Evidencia técnica revisable<textarea aria-label="Evidencia de revisión" rows={3} value={evidence} onChange={(event) => onEvidence(event.target.value)} placeholder="Una referencia verificable por línea" /></label><div className="cs-workflow-actions"><button disabled={stage !== 'draft'} onClick={() => onTransition('begin_test')}>Iniciar ensayo</button><button disabled={stage !== 'in_test'} onClick={() => onTransition('review')}>Registrar revisión</button><button disabled={stage !== 'reviewed'} onClick={() => onTransition('approve')}>Aprobar para biblioteca</button></div><p>Responsable: {workflow?.approver ?? workflow?.reviewer ?? workflow?.tester ?? 'Sin asignar'} · Evidencias: {workflow?.evidence.length ?? 0}</p><strong>Aprobación interna únicamente. No es aprobación de fabricante ni de autoridad aeronáutica.</strong></section>
}

function InlinePortPanel({ revision, onSave, onClear }: { revision: ComponentRevision; onSave: (first: string, second: string) => void; onClear: () => void }) {
  const [first, setFirst] = useState(revision.defaultInlinePorts?.firstPortId ?? '')
  const [second, setSecond] = useState(revision.defaultInlinePorts?.secondPortId ?? '')
  return <section className="cs-review-workflow"><h3>Terminales predeterminados para inserción en línea</h3><div className="cs-grid2"><label>Terminal 1<select aria-label="Terminal predeterminado 1" value={first} onChange={(event) => setFirst(event.target.value)}><option value="">Sin asignar</option>{revision.ports.map((port) => <option key={port.id} value={port.id}>{port.label} · {port.id}</option>)}</select></label><label>Terminal 2<select aria-label="Terminal predeterminado 2" value={second} onChange={(event) => setSecond(event.target.value)}><option value="">Sin asignar</option>{revision.ports.map((port) => <option key={port.id} value={port.id}>{port.label} · {port.id}</option>)}</select></label></div><button disabled={!first || !second} onClick={() => onSave(first, second)}>Guardar terminales predeterminados</button><button disabled={!revision.defaultInlinePorts} onClick={onClear}>Limpiar</button><small>Solo se aceptan pares con dominio e interfaz declarados iguales. La inserción valida topología aparte.</small></section>
}

function PortAdvancedEditor({ revision, onPatch }: { revision: ComponentRevision; onPatch: (portId: string, patch: Partial<ComponentPort>) => void }) {
  return <section className="cs-advanced-editor"><h3>Variables y restricciones de terminales</h3>{revision.ports.map((port) => <article key={port.id}><b>{port.id} · {port.label}</b><div className="cs-grid2"><label>Multiplicidad mínima<input type="number" min="0" value={port.multiplicity.min} onChange={(event) => onPatch(port.id, { multiplicity: { ...port.multiplicity, min: Number(event.target.value) } })}/></label><label>Máxima (vacío = sin definir)<input type="number" min="0" value={port.multiplicity.max ?? ''} onChange={(event) => onPatch(port.id, { multiplicity: { ...port.multiplicity, max: event.target.value === '' ? null : Number(event.target.value) } })}/></label></div><div className="cs-variable-list"><b>Variables</b>{port.variables.map((variable, index) => <div className="cs-grid3" key={`${port.id}-var-${index}`}><input aria-label={`${port.id} variable ${index + 1}`} placeholder="Nombre" value={variable.name} onChange={(event) => onPatch(port.id, { variables: port.variables.map((item, i) => i === index ? { ...item, name: event.target.value } : item) })}/><input aria-label={`${port.id} unidad ${index + 1}`} placeholder="Unidad opcional" value={variable.unit ?? ''} onChange={(event) => onPatch(port.id, { variables: port.variables.map((item, i) => i === index ? { ...item, unit: event.target.value || null } : item) })}/><button onClick={() => onPatch(port.id, { variables: port.variables.filter((_, i) => i !== index) })}>×</button></div>)}<button onClick={() => onPatch(port.id, { variables: [...port.variables, { name: '', unit: null, description: '' }] })}>＋ Variable opcional</button></div><label>Restricciones declaradas (JSON)<textarea aria-label={`${port.id} restricciones`} defaultValue={JSON.stringify(port.constraints, null, 2)} onBlur={(event) => { try { const value: unknown = JSON.parse(event.target.value); if (value && typeof value === 'object' && !Array.isArray(value)) { event.target.setCustomValidity(''); onPatch(port.id, { constraints: value as ComponentPort['constraints'] }) } } catch { event.target.setCustomValidity('JSON inválido; se conserva el valor previo.') } }}/></label></article>)}</section>
}

function ParameterAdvancedEditor({ parameter, onPatch }: { parameter: ParameterDefinition; onPatch: (patch: Partial<ParameterDefinition>) => void }) {
  const errors = validateParameterDefinition(parameter)
  return <section className="cs-advanced-editor"><h3>Tipo, límites y condición</h3><div className="cs-grid2"><label>Tipo de dato<select value={parameter.dataType} onChange={(event) => onPatch({ dataType: event.target.value as ParameterDefinition['dataType'] })}>{['number', 'string', 'boolean', 'enum'].map((item) => <option key={item}>{item}</option>)}</select></label><label>Validación<select value={parameter.validation} onChange={(event) => onPatch({ validation: event.target.value as ParameterDefinition['validation'] })}>{['unknown', 'not_validated', 'draft', 'reviewed', 'validated'].map((item) => <option key={item}>{item}</option>)}</select></label></div><div className="cs-grid2"><label>Mínimo<input type="number" value={parameter.minimum ?? ''} onChange={(event) => onPatch({ minimum: event.target.value === '' ? null : Number(event.target.value) })}/></label><label>Máximo<input type="number" value={parameter.maximum ?? ''} onChange={(event) => onPatch({ maximum: event.target.value === '' ? null : Number(event.target.value) })}/></label></div><label>Condición operacional opcional<input value={parameter.condition ?? ''} onChange={(event) => onPatch({ condition: event.target.value || null })}/></label>{errors.map((error) => <small className="cs-validation-error" key={error}>{error}</small>)}</section>
}

function StateVariantPanel({ revision, activeState, onSelectState, onAddPosition, onDuplicate, onCopyRepresentation, onUpdatePosition, onInitial, onUpdateModel, onAddTransition, onRemoveTransition, onRemovePosition }: {
  revision: ComponentRevision; activeState: string; onSelectState: (id: string) => void
  onAddPosition: (label: string, kind: OperatingPosition['kind']) => void
  onDuplicate: (sourceId: string, label: string, kind: OperatingPosition['kind']) => void
  onCopyRepresentation: (sourceId: string, targetId: string, mode: 'replace' | 'append') => void
  onUpdatePosition: (id: string, patch: Partial<OperatingPosition>) => void
  onInitial: (id: string) => void
  onUpdateModel: (patch: Partial<NonNullable<ComponentRevision['behavior']['operationalModel']>>) => void
  onAddTransition: (from: string, to: string, mode: OperationalTransition['mode'], command: string, condition: string) => void
  onRemoveTransition: (id: string) => void
  onRemovePosition: (id: string) => void
}) {
  const model = revision.behavior.operationalModel ?? defaultOperationalModel(revision.behavior.states)
  const positions = model.positions
  const [newLabel, setNewLabel] = useState('')
  const [newKind, setNewKind] = useState<OperatingPosition['kind']>('discrete')
  const [duplicateLabel, setDuplicateLabel] = useState('')
  const [copyFrom, setCopyFrom] = useState('base')
  const [fromId, setFromId] = useState(positions[0]?.id ?? '')
  const [toId, setToId] = useState(positions[1]?.id ?? '')
  const [transitionMode, setTransitionMode] = useState<OperationalTransition['mode']>('directed')
  const [condition, setCondition] = useState('')
  const [command, setCommand] = useState('')
  const [deletePositionId, setDeletePositionId] = useState<string | null>(null)
  const [copyMode, setCopyMode] = useState<'replace' | 'append'>('replace')
  const [confirmCopy, setConfirmCopy] = useState(false)
  const [compareFrom, setCompareFrom] = useState('base')
  const [compareTo, setCompareTo] = useState(positions[0]?.id ?? 'base')
  const [previewAmount, setPreviewAmount] = useState(0)
  const duplicatePositionLabel = (label: string) => positions.some((position) => position.label.trim().toLowerCase() === label.trim().toLowerCase())
  const graphicFor = (id: string): GraphicDefinition => id === 'base' ? revision.symbol : revision.stateVariants?.find((item) => item.stateId === id)?.symbol ?? { ...structuredClone(revision.symbol), path: '', primitives: [], pathSubpaths: [], portPositions: {} }
  const positionLabel = (id: string) => positions.find((item) => item.id === id)?.label ?? id
  return <section className="cs-advanced-editor cs-states-panel"><h3>Estados y posiciones</h3>
    <p className="cs-help">Clasificación funcional, posición operativa y geometría se almacenan por separado. Los cambios de estado aquí son de diseño/ensayo; no ejecutan física.</p>
    <label>Naturaleza funcional<select aria-label="Naturaleza funcional" value={model.functionalNature} onChange={(event) => onUpdateModel({ functionalNature: event.target.value as typeof model.functionalNature })}><option value="unknown">No determinada</option><option value="active">Activo</option><option value="passive">Pasivo</option></select></label>
    <div className="cs-state-cards"><button className={activeState === 'base' ? 'active' : ''} aria-pressed={activeState === 'base'} onClick={() => onSelectState('base')}><SymbolThumbnail symbol={revision.symbol}/><b>Geometría base</b><small>Representación común</small></button>{positions.map((position) => <button key={position.id} className={activeState === position.id ? 'active' : ''} aria-pressed={activeState === position.id} onClick={() => onSelectState(position.id)}><SymbolThumbnail symbol={graphicFor(position.id)}/><b>{position.label}</b><small>{position.kind === 'discrete' ? 'Discreto' : position.kind === 'intermediate' ? 'Intermedio' : 'Referencia continua'}{position.initial ? ' · Inicial' : ''}</small></button>)}</div>
    <div className="cs-grid2"><label>Nueva posición<input aria-label="Nombre de nueva posición" value={newLabel} onChange={(event) => setNewLabel(event.target.value)} placeholder="Nombre definido por el usuario"/></label><label>Clase<select aria-label="Clase de nueva posición" value={newKind} onChange={(event) => setNewKind(event.target.value as OperatingPosition['kind'])}><option value="discrete">Discreta</option><option value="intermediate">Intermedia</option><option value="continuous_reference">Referencia continua</option></select></label></div><button className="cs-add-row" disabled={!newLabel.trim() || duplicatePositionLabel(newLabel)} onClick={() => { onAddPosition(newLabel.trim(), newKind); setNewLabel('') }}>＋ Añadir posición</button>{newLabel.trim() && duplicatePositionLabel(newLabel) && <small className="cs-validation-error">Ese nombre ya está en uso; elija otra etiqueta.</small>}
    {activeState !== 'base' && <><div className="cs-copy-representation"><label>Copiar geometría desde<select aria-label="Copiar geometría desde" value={copyFrom} onChange={(event) => setCopyFrom(event.target.value)}><option value="base">Geometría base</option>{positions.filter((position) => position.id !== activeState).map((position) => <option key={position.id} value={position.id}>{position.label}</option>)}</select></label><label>Acción<select aria-label="Modo de copia de geometría" value={copyMode} onChange={(event) => setCopyMode(event.target.value as 'replace' | 'append')}><option value="replace">Reemplazar geometría actual</option><option value="append">Agregar geometría copiada</option></select></label><button onClick={() => setConfirmCopy(true)}>Copiar geometría desde…</button>{confirmCopy && <div role="group" aria-label="Confirmar copia de geometría"><p>{copyMode === 'replace' ? 'La geometría actual será reemplazada.' : 'La geometría copiada se agregará a la actual.'} La identidad y configuración semántica de terminales se conservan.</p><button onClick={() => { onCopyRepresentation(copyFrom, activeState, copyMode); setConfirmCopy(false) }}>Confirmar copia</button><button onClick={() => setConfirmCopy(false)}>Cancelar</button></div>}</div><div className="cs-grid2"><label>Duplicar desde esta representación<input aria-label="Nombre de copia de representación" value={duplicateLabel} onChange={(event) => setDuplicateLabel(event.target.value)} placeholder="Nombre para la copia"/></label><button disabled={!duplicateLabel.trim() || duplicatePositionLabel(duplicateLabel)} onClick={() => { onDuplicate(activeState, duplicateLabel.trim(), 'discrete'); setDuplicateLabel('') }}>Duplicar estado desde esta geometría</button></div></>}
    {positions.map((position) => <article className="cs-port-card cs-position-card" key={position.id}><header><b>{position.label} · {position.kind}</b><label><input type="radio" name="initial-position" checked={position.initial} onChange={() => onInitial(position.id)}/> Estado inicial</label></header><label>Etiqueta<input aria-label={`Etiqueta ${position.label}`} value={position.label} onChange={(event) => onUpdatePosition(position.id, { label: event.target.value })}/></label><div className="cs-grid2"><label>Tipo<select value={position.kind} onChange={(event) => onUpdatePosition(position.id, { kind: event.target.value as OperatingPosition['kind'] })}><option value="discrete">Discreta</option><option value="intermediate">Intermedia</option><option value="continuous_reference">Referencia continua</option></select></label><label>Valor de referencia opcional<input type="number" value={position.controlValue ?? ''} onChange={(event) => onUpdatePosition(position.id, { controlValue: event.target.value === '' ? null : Number(event.target.value) })}/></label></div>{deletePositionId === position.id ? <div role="group" aria-label={`Confirmar eliminación de ${position.label}`}><span>¿Eliminar esta posición, su geometría y transiciones asociadas?</span><button onClick={() => { onRemovePosition(position.id); setDeletePositionId(null) }}>Confirmar eliminación</button><button onClick={() => setDeletePositionId(null)}>Cancelar</button></div> : <button onClick={() => setDeletePositionId(position.id)}>Eliminar posición…</button>}</article>)}
    <details><summary>Variables de control y observables</summary><label>Variable de control<input value={model.controlVariable?.name ?? ''} onChange={(event) => onUpdateModel({ controlVariable: event.target.value ? { name: event.target.value, unit: model.controlVariable?.unit ?? null } : null })} placeholder="Sin definir"/></label><label>Unidad de control<input value={model.controlVariable?.unit ?? ''} onChange={(event) => onUpdateModel({ controlVariable: model.controlVariable ? { ...model.controlVariable, unit: event.target.value || null } : event.target.value ? { name: '', unit: event.target.value } : null })} placeholder="Sin definir"/></label><label>Variables observables (separadas por coma)<input value={model.observableVariables.map((item) => item.name).join(', ')} onChange={(event) => onUpdateModel({ observableVariables: event.target.value.split(',').map((name) => name.trim()).filter(Boolean).map((name) => ({ name, unit: model.observableVariables.find((item) => item.name === name)?.unit ?? null })) })}/></label></details>
    <details><summary>Rango continuo y transiciones</summary><p className="cs-help">No se define interpolación geométrica ni tiempo/velocidad física. Los valores y unidades quedan vacíos hasta disponer de una referencia.</p><div className="cs-grid2"><label>Mínimo<input type="number" value={model.continuousRange.minimum ?? ''} onChange={(event) => onUpdateModel({ continuousRange: { ...model.continuousRange, minimum: event.target.value === '' ? null : Number(event.target.value) } })}/></label><label>Máximo<input type="number" value={model.continuousRange.maximum ?? ''} onChange={(event) => onUpdateModel({ continuousRange: { ...model.continuousRange, maximum: event.target.value === '' ? null : Number(event.target.value) } })}/></label></div><label>Unidad<input value={model.continuousRange.unit ?? ''} onChange={(event) => onUpdateModel({ continuousRange: { ...model.continuousRange, unit: event.target.value || null } })}/></label>
      <div className="cs-grid2"><label>Desde<select aria-label="Desde posición" value={fromId} onChange={(event) => setFromId(event.target.value)}>{positions.map((position) => <option key={position.id} value={position.id}>{position.label}</option>)}</select></label><label>Hasta<select aria-label="Hasta posición" value={toId} onChange={(event) => setToId(event.target.value)}>{positions.map((position) => <option key={position.id} value={position.id}>{position.label}</option>)}</select></label></div><div className="cs-grid2"><label>Relación<select aria-label="Tipo de transición" value={transitionMode} onChange={(event) => setTransitionMode(event.target.value as OperationalTransition['mode'])}><option value="directed">Unidireccional</option><option value="bidirectional">Bidireccional</option><option value="conditional">Condicionada</option><option value="not_applicable">No aplica</option></select></label><label>Comando<input aria-label="Comando de transición" value={command} onChange={(event) => setCommand(event.target.value)} placeholder="Opcional"/></label></div>{transitionMode === 'conditional' && <label>Condición<input aria-label="Condición de transición" value={condition} onChange={(event) => setCondition(event.target.value)}/></label>}<button disabled={positions.length < 2 || !fromId || !toId || fromId === toId || (transitionMode === 'conditional' && !condition.trim())} onClick={() => { onAddTransition(fromId, toId, transitionMode, command, condition); setCondition(''); setCommand('') }}>＋ Añadir transición</button>{model.transitions.map((transition) => <div className="cs-transition-row" key={transition.id}><span>{positionLabel(transition.fromPositionId)} {transition.mode === 'bidirectional' ? '↔' : '→'} {positionLabel(transition.toPositionId)} · {transition.mode}{transition.command ? ` · comando: ${transition.command}` : ''}{transition.condition ? ` · condición: ${transition.condition}` : ''}</span><button onClick={() => onRemoveTransition(transition.id)}>Eliminar</button></div>)}
      <div className="cs-grid2"><label>Comparar A<select aria-label="Representación A" value={compareFrom} onChange={(event) => setCompareFrom(event.target.value)}><option value="base">Geometría base</option>{positions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label>Comparar B<select aria-label="Representación B" value={compareTo} onChange={(event) => setCompareTo(event.target.value)}><option value="base">Geometría base</option>{positions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label></div><div className="cs-state-compare"><SymbolThumbnail symbol={graphicFor(compareFrom)}/><span>↔</span><SymbolThumbnail symbol={graphicFor(compareTo)}/></div><label>Vista previa gráfica de transición (fundido de referencia)<input aria-label="Vista previa de transición" type="range" min="0" max="100" value={previewAmount} onChange={(event) => setPreviewAmount(Number(event.target.value))}/></label><div className="cs-state-compare cs-transition-preview"><SymbolThumbnail symbol={graphicFor(compareFrom)}/><div style={{ opacity: previewAmount / 100 }}><SymbolThumbnail symbol={graphicFor(compareTo)}/></div><small>{previewAmount}% · transición visual demostrativa; no representa velocidad ni movimiento físico.</small></div>
    </details>
  </section>
}

function LocalComponentStudio({ onBack }: { onBack: () => void }) {
  const [initialCatalog] = useState(readInitialCatalog)
  const [initialLibraries] = useState(() => readInitialLibraryRegistry(new Set(initialCatalog.catalog.components.map((item) => item.id))))
  const [catalog, setCatalog] = useState<ComponentCatalog>(initialCatalog.catalog)
  const [libraryRegistry, setLibraryRegistry] = useState<LibraryRegistry>(initialLibraries.registry)
  const [catalogLoadError, setCatalogLoadError] = useState<string | null>(initialCatalog.error)
  const [libraryRegistryError] = useState<string | null>(initialLibraries.error)
  const [selectedId, setSelectedId] = useState(catalog.components[0]?.id ?? '')
  const [selectedLibraryId, setSelectedLibraryId] = useState('all')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)
  const [membershipDialogOpen, setMembershipDialogOpen] = useState(false)
  const [membershipTargetLibraryId, setMembershipTargetLibraryId] = useState('')
  const [membershipTargetCategoryId, setMembershipTargetCategoryId] = useState('')
  const [membershipSearch, setMembershipSearch] = useState('')
  const [membershipSelection, setMembershipSelection] = useState<string[]>([])
  const [membershipDialogOrigin, setMembershipDialogOrigin] = useState<'category' | 'component'>('category')
  const [tab, setTab] = useState<Tab>('Identificación')
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState(initialCatalog.error ? `Catálogo local no válido: ${initialCatalog.error}` : 'Biblioteca local · cambios pendientes')
  const [libraryNotice, setLibraryNotice] = useState(initialLibraries.error ?? 'Las bibliotecas organizan el catálogo; no cambian las definiciones técnicas.')
  const [libraryForm, setLibraryForm] = useState<{ libraryId: string | null } | null>(null)
  const [libraryName, setLibraryName] = useState('')
  const [libraryDescription, setLibraryDescription] = useState('')
  const [categoryForm, setCategoryForm] = useState<{ categoryId: string | null; libraryId: string; parentId: string | null } | null>(null)
  const [categoryName, setCategoryName] = useState('')
  const [categoryFormError, setCategoryFormError] = useState<string | null>(null)
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Set<string>>(() => new Set())
  const [dirty, setDirty] = useState(false)
  const [labMode, setLabMode] = useState(false)
  const [editorVisualState, setEditorVisualState] = useState('base')
  const [reviewerName, setReviewerName] = useState('')
  const [reviewEvidence, setReviewEvidence] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const filtered = useMemo(() => catalog.components.filter((record) => {
    const revision = currentRevision(record)
    const memberships = libraryRegistry.memberships.filter((membership) => membership.symbolDefinitionId === record.id)
    const selected = selectedCategoryId !== null
      ? memberships.some((membership) => membership.categoryId === selectedCategoryId)
      : selectedLibraryId === 'all' || (selectedLibraryId === 'unclassified' ? memberships.length === 0 : memberships.some((membership) => membership.libraryId === selectedLibraryId))
    return selected && `${revision.name} ${revision.code} ${revision.family} ${revision.domains.map((item) => labels[item]).join(' ')}`.toLowerCase().includes(query.toLowerCase())
  }), [catalog, libraryRegistry, query, selectedLibraryId, selectedCategoryId])
  const record = catalog.components.find((item) => item.id === selectedId) ?? filtered[0]
  const revision = record ? currentRevision(record) : null
  const editorSymbol = revision && editorVisualState !== 'base' ? revision.stateVariants?.find((variant) => variant.stateId === editorVisualState)?.symbol ?? { ...structuredClone(revision.symbol), path: '', pathSubpaths: [], primitives: [], portPositions: {} } : revision?.symbol
  const selectedLevel = revision?.symbol.level ?? 3
  const activeLibraries = libraryRegistry.libraries.filter((item) => item.status === 'active').sort((a, b) => a.order - b.order)
  const selectedLibrary = libraryRegistry.libraries.find((item) => item.id === selectedLibraryId)
  const selectedCategory = libraryRegistry.categories.find((item) => item.id === selectedCategoryId)
  const selectedCategoryPath = selectedCategory ? getLibraryCategoryPath(libraryRegistry, selectedCategory) : null
  const countInLibrary = (libraryId: string) => catalog.components.filter((component) => libraryRegistry.memberships.some((membership) => membership.symbolDefinitionId === component.id && membership.libraryId === libraryId)).length
  const countInCategory = (categoryId: string) => catalog.components.filter((component) => libraryRegistry.memberships.some((membership) => membership.symbolDefinitionId === component.id && membership.categoryId === categoryId)).length
  const unclassifiedCount = catalog.components.filter((component) => !libraryRegistry.memberships.some((membership) => membership.symbolDefinitionId === component.id)).length
  const update = (fn: (item: ComponentRevision) => ComponentRevision) => {
    if (!record || !revision) return
    if (revision.revisionId !== record.currentRevisionId || revision.lifecycle !== 'draft' || ['reviewed', 'approved_for_library'].includes(revision.reviewWorkflow?.stage ?? 'draft')) { setNotice('Las revisiones revisadas/publicadas son de solo lectura; crea una revisión nueva para editarlas.'); return }
    const next = { ...catalog, components: catalog.components.map((candidate) => candidate.id === record.id ? { ...candidate, revisions: candidate.revisions.map((item) => item.revisionId === revision.revisionId ? fn(item) : item) } : candidate) }
    setCatalog(next); setDirty(true); setNotice('Cambios sin guardar')
  }
  const newComponent = () => {
    const next = makeEmpty(uid('custom'))
    setCatalog((value) => ({ ...value, components: [next, ...value.components] })); setSelectedId(next.id); setEditorVisualState('base'); setTab('Identificación'); setDirty(true)
  }
  const duplicate = () => {
    if (!record || !revision) return
    const id = uid('copy')
    const copy = structuredClone(record)
    copy.id = id; copy.currentRevisionId = `${id}@0.1.0`; copy.revisions = [{ ...structuredClone(revision), revisionId: `${id}@0.1.0`, revision: 1, version: '0.1.0', code: `${revision.code}-COPY`, name: `${revision.name} (copia)`, createdAt: new Date().toISOString(), lifecycle: 'draft', reviewWorkflow: { stage: 'draft', tester: null, reviewer: null, approver: null, evidence: [], externalApproval: 'none' } }]
    setCatalog((value) => ({ ...value, components: [copy, ...value.components] })); setSelectedId(id); setEditorVisualState('base'); setDirty(true); setNotice('Copia creada como borrador independiente')
  }
  const save = () => { if (catalogLoadError) { setNotice('Guardado bloqueado para preservar el catálogo local inválido; importa un JSON válido primero.'); return } try { assertValidCatalog(catalog); localComponentRepository.save(catalog); setDirty(false); setNotice('Catálogo guardado en este navegador') } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo guardar') } }
  const persistLibraryRegistry = (next: LibraryRegistry, selectedId?: string) => {
    if (libraryRegistryError) { setLibraryNotice('Guardado de bibliotecas bloqueado para preservar el registro local inválido.'); return }
    try {
      localLibraryRepository.save(next, new Set(catalog.components.map((item) => item.id)))
      setLibraryRegistry(next)
      if (selectedId) setSelectedLibraryId(selectedId)
      setLibraryForm(null); setLibraryName(''); setLibraryDescription('')
      setLibraryNotice('Biblioteca guardada en este navegador; su ID y las definiciones de símbolos se conservan.')
    } catch (error) { setLibraryNotice(error instanceof Error ? error.message : 'No se pudo guardar la biblioteca.') }
  }
  const beginMembershipAssociation = (origin: 'category' | 'component') => {
    if (libraryRegistryError || activeLibraries.length === 0) return
    const preferredLibraryId = selectedCategory?.libraryId ?? (activeLibraries.some((item) => item.id === selectedLibraryId) ? selectedLibraryId : activeLibraries[0]!.id)
    setMembershipDialogOrigin(origin)
    setMembershipTargetLibraryId(preferredLibraryId)
    setMembershipTargetCategoryId(selectedCategory?.libraryId === preferredLibraryId ? selectedCategory.id : '')
    setMembershipSearch('')
    setMembershipSelection(origin === 'component' && record ? [record.id] : [])
    setMembershipDialogOpen(true)
  }
  const targetMembershipExists = (symbolDefinitionId: string) => libraryRegistry.memberships.some((item) => item.symbolDefinitionId === symbolDefinitionId && item.libraryId === membershipTargetLibraryId && item.categoryId === (membershipTargetCategoryId || null))
  const selectedMembershipAdditions = membershipSelection.filter((symbolDefinitionId) => !targetMembershipExists(symbolDefinitionId))
  const saveMembershipAssociations = () => {
    if (libraryRegistryError || !membershipTargetLibraryId || selectedMembershipAdditions.length === 0) return
    try {
      const additions: LibraryMembership[] = selectedMembershipAdditions.map((symbolDefinitionId) => ({ symbolDefinitionId, libraryId: membershipTargetLibraryId, categoryId: membershipTargetCategoryId || null }))
      const knownSymbolIds = new Set(catalog.components.map((item) => item.id))
      const next = addLibraryMemberships(libraryRegistry, additions, knownSymbolIds)
      localLibraryRepository.save(next, knownSymbolIds)
      setLibraryRegistry(next)
      setSelectedLibraryId(membershipTargetLibraryId)
      setSelectedCategoryId(membershipTargetCategoryId || null)
      setMembershipDialogOpen(false)
      setLibraryNotice(`Se asociaron ${additions.length} símbolo(s) existente(s); sus definiciones maestras permanecen sin cambios.`)
    } catch (error) { setLibraryNotice(error instanceof Error ? error.message : 'No se pudo asociar el símbolo.') }
  }
  const retireMembership = (membership: LibraryMembership) => {
    if (libraryRegistryError) return
    try {
      const next = removeLibraryMembership(libraryRegistry, membership)
      localLibraryRepository.save(next, new Set(catalog.components.map((item) => item.id)))
      setLibraryRegistry(next)
      setLibraryNotice('Se retiró la asociación; la definición maestra y sus demás ubicaciones se conservaron.')
    } catch (error) { setLibraryNotice(error instanceof Error ? error.message : 'No se pudo retirar la asociación.') }
  }
  const beginCreateLibrary = () => { if (libraryRegistryError) return; setSelectedCategoryId(null); setLibraryName(''); setLibraryDescription(''); setLibraryForm({ libraryId: null }) }
  const beginRenameLibrary = (libraryId: string) => {
    if (libraryRegistryError) return
    const library = libraryRegistry.libraries.find((item) => item.id === libraryId)
    if (!library) return
    setLibraryName(library.name); setLibraryDescription(library.description ?? ''); setLibraryForm({ libraryId })
  }
  const beginCreateCategory = (libraryId: string, parentId: string | null = null) => {
    if (libraryRegistryError) return
    setLibraryForm(null)
    setCategoryName(''); setCategoryFormError(null)
    setCategoryForm({ categoryId: null, libraryId, parentId })
    setSelectedLibraryId(libraryId); setSelectedCategoryId(parentId)
  }
  const beginRenameCategory = (category: LibraryCategory) => {
    if (libraryRegistryError) return
    setLibraryForm(null)
    setCategoryName(category.name); setCategoryFormError(null)
    setCategoryForm({ categoryId: category.id, libraryId: category.libraryId, parentId: category.parentId })
  }
  const submitCategoryForm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!categoryForm || libraryRegistryError) return
    try {
      const next = categoryForm.categoryId
        ? renameLibraryCategory(libraryRegistry, categoryForm.categoryId, categoryName)
        : createLibraryCategory(libraryRegistry, { libraryId: categoryForm.libraryId, parentId: categoryForm.parentId, name: categoryName })
      const savedCategoryId = categoryForm.categoryId ?? next.categories[next.categories.length - 1]!.id
      localLibraryRepository.save(next, new Set(catalog.components.map((item) => item.id)))
      setLibraryRegistry(next); setSelectedLibraryId(categoryForm.libraryId); setSelectedCategoryId(savedCategoryId)
      if (categoryForm.parentId) setExpandedCategoryIds((current) => new Set(current).add(categoryForm.parentId!))
      setCategoryForm(null); setCategoryName(''); setCategoryFormError(null)
      setLibraryNotice(categoryForm.categoryId ? 'Categoría renombrada; sus asociaciones y subcategorías se conservaron.' : 'Categoría guardada en este navegador.')
    } catch (error) { setCategoryFormError(error instanceof Error ? error.message : 'No se pudo guardar la categoría.') }
  }
  const submitLibraryForm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      const next = libraryForm?.libraryId
        ? renameLibrary(libraryRegistry, libraryForm.libraryId, libraryName, libraryDescription)
        : createLibrary(libraryRegistry, libraryName, libraryDescription)
      const savedLibraryId = libraryForm?.libraryId ?? next.libraries[next.libraries.length - 1]!.id
      persistLibraryRegistry(next, savedLibraryId)
    } catch (error) { setLibraryNotice(error instanceof Error ? error.message : 'No se pudo guardar la biblioteca.') }
  }
  const createRevision = () => {
    if (!record || !revision) return
    const nextNo = Math.max(...record.revisions.map((item) => item.revision)) + 1
    const version = revision.version.split('.').map(Number); version[1] = (version[1] ?? 0) + 1; version[2] = 0
    const next: ComponentRevision = { ...structuredClone(revision), revisionId: `${record.id}@${version.join('.')}`, revision: nextNo, version: version.join('.'), createdAt: new Date().toISOString(), lifecycle: 'draft', reviewWorkflow: { stage: 'draft', tester: null, reviewer: null, approver: null, evidence: [], externalApproval: 'none' } }
    const updated = { ...catalog, components: catalog.components.map((item) => item.id === record.id ? { ...item, currentRevisionId: next.revisionId, revisions: [...item.revisions, next] } : item) }
    setCatalog(updated); setDirty(true); setNotice(`Revisión ${next.version} creada; versiones previas preservadas`)
  }
  const exportJson = () => { const blob = new Blob([localComponentRepository.exportJson(catalog)], { type: 'application/json' }); const anchor = document.createElement('a'); anchor.href = URL.createObjectURL(blob); anchor.download = 'aerocircuit-component-catalog.json'; anchor.click(); URL.revokeObjectURL(anchor.href) }
  const importJson = async (file?: File) => { if (!file) return; try { const imported = localComponentRepository.importJson(await file.text()); setCatalog(imported); setCatalogLoadError(null); setSelectedId(imported.components[0]?.id ?? ''); setEditorVisualState('base'); setDirty(true); setNotice('Catálogo importado y validado; guarda para conservarlo') } catch (error) { setNotice(error instanceof Error ? error.message : 'Importación no válida') } }
  const validate = () => { try { assertValidCatalog(catalog); const r = record && currentRevision(record); setNotice(r ? `Estructura JSON válida · gráfica ${r.validation.graphics} · conectividad ${r.validation.connectivity} · física ${r.validation.physics}` : 'Estructura JSON válida'); } catch (error) { setNotice(error instanceof Error ? error.message : 'Error de validación') } }
  const importSvgGeometry = async (file?: File) => {
    if (!file || !revision) return
    try { const geometry = parseSafeSvgGeometry(await file.text(), selectedLevel); update((item) => editorVisualState === 'base' ? ({ ...item, symbol: geometry }) : ({ ...item, stateVariants: [...(item.stateVariants ?? []).filter((variant) => variant.stateId !== editorVisualState), { stateId: editorVisualState, symbol: geometry }] })); setNotice('Geometría SVG importada como borrador local; revise escala y terminales.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'SVG rechazado.') }
  }
  const transitionReview = (action: 'begin_test' | 'review' | 'approve') => {
    if (!record || !revision) return
    const result = transitionReviewWorkflow(revision, action, reviewerName, reviewEvidence.split('\n'))
    if (!result.ok) { setNotice(result.reason); return }
    const next = { ...catalog, components: catalog.components.map((candidate) => candidate.id === record.id ? { ...candidate, revisions: candidate.revisions.map((item) => item.revisionId === revision.revisionId ? result.revision : item) } : candidate) }
    setCatalog(next); setDirty(true); setNotice(action === 'approve' ? 'Aprobación interna para biblioteca registrada con evidencia.' : action === 'review' ? 'Revisión interna registrada.' : 'Ensayo iniciado por responsable registrado.')
  }
  const addPosition = (label: string, kind: OperatingPosition['kind']) => {
    const id = uid('position')
    update((item) => { const model = addOperatingPosition(item.behavior.operationalModel ?? defaultOperationalModel(item.behavior.states), { id, label, kind, initial: false, controlValue: null }); return { ...item, behavior: { ...item.behavior, states: [...item.behavior.states, id], operationalModel: model } } })
    setEditorVisualState(id)
  }
  const duplicatePosition = (sourceId: string, label: string, kind: OperatingPosition['kind']) => {
    const id = uid('position')
    update((item) => {
      const model = addOperatingPosition(item.behavior.operationalModel ?? defaultOperationalModel(item.behavior.states), { id, label, kind, initial: false, controlValue: null })
      const source = sourceId === 'base' ? item.symbol : item.stateVariants?.find((variant) => variant.stateId === sourceId)?.symbol
      return { ...item, behavior: { ...item.behavior, states: [...item.behavior.states, id], operationalModel: model }, stateVariants: [...(item.stateVariants ?? []), { stateId: id, symbol: replaceGraphicRepresentation(item.symbol, source ?? item.symbol) }] }
    })
    setEditorVisualState(id)
  }
  const copyRepresentation = (sourceId: string, targetId: string, mode: 'replace' | 'append') => update((item) => {
    const source = sourceId === 'base' ? item.symbol : item.stateVariants?.find((variant) => variant.stateId === sourceId)?.symbol
    const target = item.stateVariants?.find((variant) => variant.stateId === targetId)?.symbol
    if (!source || !item.behavior.states.includes(targetId)) return item
    const symbol = mode === 'replace' || !target ? replaceGraphicRepresentation(target ?? item.symbol, source) : appendGraphicRepresentation(target, source)
    return { ...item, stateVariants: [...(item.stateVariants ?? []).filter((variant) => variant.stateId !== targetId), { stateId: targetId, symbol }] }
  })
  const updatePosition = (id: string, patch: Partial<OperatingPosition>) => update((item) => {
    const model = item.behavior.operationalModel ?? defaultOperationalModel(item.behavior.states)
    const nextPositions = model.positions.map((position) => position.id === id ? { ...position, ...patch } : position)
    return { ...item, behavior: { ...item.behavior, operationalModel: { ...model, positions: nextPositions } } }
  })
  const setInitialPosition = (id: string) => update((item) => ({ ...item, behavior: { ...item.behavior, operationalModel: setInitialOperationalPosition(item.behavior.operationalModel ?? defaultOperationalModel(item.behavior.states), id) } }))
  const updateOperationalModel = (patch: Partial<NonNullable<ComponentRevision['behavior']['operationalModel']>>) => update((item) => ({ ...item, behavior: { ...item.behavior, operationalModel: { ...(item.behavior.operationalModel ?? defaultOperationalModel(item.behavior.states)), ...patch } } }))
  const createTransition = (from: string, to: string, mode: OperationalTransition['mode'], command: string, condition: string) => {
    try { update((item) => ({ ...item, behavior: { ...item.behavior, operationalModel: addOperationalTransition(item.behavior.operationalModel ?? defaultOperationalModel(item.behavior.states), { id: uid('transition'), fromPositionId: from, toPositionId: to, mode, command: command || null, condition: condition || null }) } })) }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Transición no válida.') }
  }
  const removeTransition = (id: string) => update((item) => { const model = item.behavior.operationalModel ?? defaultOperationalModel(item.behavior.states); return { ...item, behavior: { ...item.behavior, operationalModel: { ...model, transitions: model.transitions.filter((transition) => transition.id !== id) } } } })
  const removePosition = (id: string) => {
    update((item) => { const model = item.behavior.operationalModel ?? defaultOperationalModel(item.behavior.states); const positions = model.positions.filter((position) => position.id !== id); const hasInitial = positions.some((position) => position.initial); return { ...item, behavior: { ...item.behavior, states: item.behavior.states.filter((stateId) => stateId !== id), operationalModel: { ...model, positions: positions.map((position, index) => ({ ...position, initial: hasInitial ? position.initial : index === 0 })), transitions: model.transitions.filter((transition) => transition.fromPositionId !== id && transition.toPositionId !== id) } }, stateVariants: (item.stateVariants ?? []).filter((variant) => variant.stateId !== id) } })
    if (editorVisualState === id) setEditorVisualState('base')
    setNotice('Posición eliminada; las demás posiciones y terminales se conservan.')
  }
  const patchPort = (id: string, patch: Partial<ComponentPort>) => update((item) => ({ ...item, ports: item.ports.map((port) => port.id === id ? { ...port, ...patch } : port) }))
  const patchParameter = (id: string, patch: Partial<ParameterDefinition>) => update((item) => ({ ...item, parameters: item.parameters.map((parameter) => parameter.id === id ? { ...parameter, ...patch } : parameter) }))
  const saveGraphicVariant = () => {
    update((item) => {
      const variant = { ...structuredClone(item.symbol), level: selectedLevel, variantId: `${record.id}:L${selectedLevel}` }
      return { ...item, symbol: { ...item.symbol, level: selectedLevel }, symbolVariants: [...(item.symbolVariants ?? []).filter((entry) => entry.level !== selectedLevel), variant] }
    })
    setNotice(`Variante gráfica de Nivel ${selectedLevel} guardada en el borrador`)
  }
  const changeGraphicLevel = (level: 1 | 2 | 3) => {
    if (level === selectedLevel) return
    const available = revision?.symbolVariants ?? []
    const next = available.find((item) => item.level === level)
    update((item) => {
      const previous = { ...structuredClone(item.symbol), level: selectedLevel, variantId: `${record.id}:L${selectedLevel}` }
      return { ...item, symbolVariants: [...(item.symbolVariants ?? []).filter((entry) => entry.level !== selectedLevel), previous], symbol: next ? { ...next } : freshSymbol(level) }
    })
    setNotice(next ? `Editando variante de Nivel ${level}` : `Nivel ${level} sin variante; lienzo vacío para crear una representación distinta`)
  }
  const renderCategoryNodes = (libraryId: string, parentId: string | null, depth = 0): ReactNode => libraryRegistry.categories
    .filter((item) => item.libraryId === libraryId && item.parentId === parentId)
    .sort((a, b) => a.order - b.order)
    .map((category) => {
      const children = libraryRegistry.categories.filter((item) => item.parentId === category.id).sort((a, b) => a.order - b.order)
      const expanded = expandedCategoryIds.has(category.id)
      return <div className="cs-category-branch" key={category.id}>
        <div className="cs-category-row" style={{ paddingLeft: `${depth * 11}px` }}>
          {children.length > 0 ? <button type="button" className="cs-category-toggle" aria-label={`${expanded ? 'Contraer' : 'Expandir'} ${category.name}`} aria-expanded={expanded} onClick={() => setExpandedCategoryIds((currentIds) => { const next = new Set(currentIds); if (next.has(category.id)) next.delete(category.id); else next.add(category.id); return next })}>{expanded ? '▾' : '▸'}</button> : <span className="cs-category-spacer"/>}
          <button type="button" className="cs-category-select" aria-pressed={selectedCategoryId === category.id} onClick={() => { setSelectedLibraryId(libraryId); setSelectedCategoryId(category.id) }}>{category.name}<b>{countInCategory(category.id)}</b></button>
          {selectedCategoryId === category.id && <div className="cs-category-row-actions"><button type="button" aria-label={`Nueva subcategoría de ${category.name}`} title="Nueva subcategoría" disabled={Boolean(libraryRegistryError)} onClick={() => beginCreateCategory(category.libraryId, category.id)}>＋</button><button type="button" aria-label="Renombrar categoría" title="Renombrar categoría" disabled={Boolean(libraryRegistryError)} onClick={() => beginRenameCategory(category)}>✎</button></div>}
        </div>
        {children.length > 0 && expanded && <div className="cs-category-children">{renderCategoryNodes(libraryId, category.id, depth + 1)}</div>}
      </div>
    })
  if (!record || !revision) return <div className="component-studio"><header className="cs-header"><button onClick={onBack}>← Editor CAD</button><b>ESTUDIO DE COMPONENTES</b><button className="cs-primary" onClick={newComponent}>＋ Nuevo componente</button></header><div className="cs-empty">Catálogo vacío · crea un componente para iniciar</div></div>
  if (labMode) return <ComponentLab record={record} revision={revision} onBack={() => setLabMode(false)} />

  return <main className="component-studio">
    <header className="cs-header"><button onClick={onBack}>← Editor CAD</button><div className="cs-brand">AEROCIRCUIT STUDIO <span>/ BIBLIOTECA DE COMPONENTES</span></div><div className="cs-head-actions"><span className="cs-save-state">{dirty ? '● Sin guardar' : '● Local'}</span><button onClick={duplicate}>Duplicar</button><button onClick={() => fileRef.current?.click()}>Importar</button><button onClick={exportJson}>Exportar</button><button onClick={validate}>Validar</button><button className="cs-primary" onClick={save} disabled={Boolean(catalogLoadError)} title={catalogLoadError ?? undefined}>Guardar</button><input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(event) => void importJson(event.target.files?.[0])}/></div></header>
    <section className="cs-toolbar"><div><span className="cs-kicker">BIBLIOTECA LOCAL</span><strong>{catalog.components.length} componentes</strong></div><button className="cs-primary" onClick={newComponent}>＋ Crear componente</button><button onClick={() => setLabMode(true)}>Probar en laboratorio</button><button onClick={createRevision}>Nueva revisión</button><span className="cs-version-current">Revisión actual · {revision.version}</span><span className="cs-notice">{notice}</span></section>
    <div className="cs-workspace">
      <aside className="cs-library">
        <div className="cs-panel-title">Bibliotecas <span>{catalog.components.length} símbolos</span></div>
        <input className="cs-search" placeholder="Buscar por nombre, código, dominio…" value={query} onChange={(event) => setQuery(event.target.value)}/>
        <nav className="cs-library-navigation" aria-label="Bibliotecas y filtros">
          <div className="cs-library-shortcuts">
            <button aria-pressed={selectedLibraryId === 'all' && selectedCategoryId === null} onClick={() => { setSelectedLibraryId('all'); setSelectedCategoryId(null) }}>Todos los símbolos <b>{catalog.components.length}</b></button>
            <button aria-pressed={selectedLibraryId === 'unclassified' && selectedCategoryId === null} onClick={() => { setSelectedLibraryId('unclassified'); setSelectedCategoryId(null) }}>Sin clasificar <b>{unclassifiedCount}</b></button>
          </div>
          <div className="cs-library-tree-heading">Bibliotecas</div>
          <div className="cs-library-tree">
            {activeLibraries.map((library) => {
              const categories = libraryRegistry.categories.filter((item) => item.libraryId === library.id).sort((a, b) => a.order - b.order)
              return <section key={library.id} className="cs-library-tree-item">
                <button className="cs-library-select" aria-pressed={selectedLibraryId === library.id && selectedCategoryId === null} onClick={() => { setSelectedLibraryId(library.id); setSelectedCategoryId(null) }}><span>▸</span>{library.name}<b>{countInLibrary(library.id)}</b></button>
                <details open={selectedCategory?.libraryId === library.id || categoryForm?.libraryId === library.id}><summary>Categorías ({categories.length})</summary><div className="cs-category-list">{renderCategoryNodes(library.id, null)}<button type="button" className="cs-category-add-root" aria-label={`Nueva categoría en ${library.name}`} disabled={Boolean(libraryRegistryError)} onClick={() => beginCreateCategory(library.id)}>＋ Nueva categoría</button></div></details>
              </section>
            })}
          </div>
          <div className="cs-library-actions">
            <button type="button" onClick={beginCreateLibrary} disabled={Boolean(libraryRegistryError)}>＋ Nueva biblioteca</button>
            {selectedLibrary && <button type="button" onClick={() => beginRenameLibrary(selectedLibrary.id)} disabled={Boolean(libraryRegistryError)}>Renombrar biblioteca</button>}
          </div>
          {categoryForm && <form className="cs-library-form cs-category-form" aria-label={categoryForm.categoryId ? 'Renombrar categoría' : categoryForm.parentId ? 'Crear subcategoría' : 'Crear categoría'} onSubmit={submitCategoryForm}>
            <strong>{categoryForm.categoryId ? 'Renombrar categoría' : categoryForm.parentId ? 'Nueva subcategoría' : 'Nueva categoría'}</strong>
            {categoryForm.categoryId && <small>ID estable: {categoryForm.categoryId}</small>}
            <label>Nombre de categoría<input aria-label="Nombre de categoría" autoFocus required maxLength={100} value={categoryName} onChange={(event) => { setCategoryName(event.target.value); setCategoryFormError(null) }}/></label>
            {categoryForm.categoryId ? <div className="cs-category-context"><span>Biblioteca: {libraryRegistry.libraries.find((item) => item.id === categoryForm.libraryId)?.name}</span><span>Padre: {categoryForm.parentId ? libraryRegistry.categories.find((item) => item.id === categoryForm.parentId)?.name : 'Raíz'}</span></div> : <><label>Biblioteca de pertenencia<select aria-label="Biblioteca de pertenencia" value={categoryForm.libraryId} onChange={(event) => setCategoryForm((current) => current ? { ...current, libraryId: event.target.value, parentId: null } : current)}>{activeLibraries.map((library) => <option key={library.id} value={library.id}>{library.name}</option>)}</select></label><label>Categoría padre opcional<select aria-label="Categoría padre opcional" value={categoryForm.parentId ?? ''} onChange={(event) => setCategoryForm((current) => current ? { ...current, parentId: event.target.value || null } : current)}><option value="">Sin categoría padre (raíz)</option>{libraryRegistry.categories.filter((item) => item.libraryId === categoryForm.libraryId).sort((a, b) => a.order - b.order).map((category) => <option key={category.id} value={category.id}>{getLibraryCategoryPath(libraryRegistry, category).replace(`${libraryRegistry.libraries.find((item) => item.id === categoryForm.libraryId)?.name} / `, '')}</option>)}</select></label></>}
            {categoryFormError && <p className="cs-category-error" role="alert">{categoryFormError}</p>}
            <div><button type="submit">Guardar categoría</button><button type="button" onClick={() => { setCategoryForm(null); setCategoryFormError(null) }}>Cancelar</button></div>
          </form>}
          {libraryForm && <form className="cs-library-form" aria-label={libraryForm.libraryId ? 'Renombrar biblioteca' : 'Crear biblioteca'} onSubmit={submitLibraryForm}>
            <strong>{libraryForm.libraryId ? 'Renombrar biblioteca' : 'Nueva biblioteca'}</strong>
            {libraryForm.libraryId && <small>ID estable: {libraryForm.libraryId}</small>}
            <label>Nombre de biblioteca<input autoFocus required maxLength={100} value={libraryName} onChange={(event) => setLibraryName(event.target.value)}/></label>
            <label>Descripción de biblioteca <span>Opcional</span><textarea maxLength={1000} rows={2} value={libraryDescription} onChange={(event) => setLibraryDescription(event.target.value)}/></label>
            <div><button type="submit">Guardar biblioteca</button><button type="button" onClick={() => setLibraryForm(null)}>Cancelar</button></div>
          </form>}
          <p className="cs-library-notice" role="status">{libraryNotice}</p>
        </nav>
        <div className="cs-list" aria-label={selectedCategoryPath ? `Símbolos de ${selectedCategoryPath}` : selectedLibraryId === 'all' ? 'Todos los símbolos' : selectedLibraryId === 'unclassified' ? 'Símbolos sin clasificar' : `Símbolos de ${selectedLibrary?.name ?? 'biblioteca'}`}>
          {selectedCategoryPath && <div className="cs-list-heading"><div className="cs-library-breadcrumb" aria-label="Ruta de navegación"><span>Ruta</span> {selectedCategoryPath}</div><button type="button" className="cs-associate-button" disabled={Boolean(libraryRegistryError)} onClick={() => beginMembershipAssociation('category')}>＋ Asociar símbolo</button></div>}
          {filtered.map((item) => {
            const rev = currentRevision(item)
            const categoryMembership: LibraryMembership | undefined = selectedCategory ? libraryRegistry.memberships.find((membership) => membership.symbolDefinitionId === item.id && membership.categoryId === selectedCategory.id) : undefined
            return <div key={item.id} className="cs-list-row"><button className={`cs-list-symbol${item.id === record.id ? ' selected' : ''}`} onClick={() => { setSelectedId(item.id); setEditorVisualState('base') }}><SymbolThumbnail symbol={rev.symbol}/><span>{rev.name}<small>{rev.code} · {rev.domains.map((d) => labels[d]).join(', ')}</small></span><i>{rev.lifecycle === 'draft' ? 'BORRADOR' : rev.lifecycle}</i></button>{categoryMembership && <button type="button" className="cs-membership-remove" aria-label={`Retirar ${rev.name} de ${selectedCategory!.name}`} onClick={() => retireMembership(categoryMembership)}>Retirar</button>}</div>
          })}
          {filtered.length === 0 && <><p className="cs-library-empty">{selectedCategory ? countInCategory(selectedCategory.id) === 0 ? `No hay símbolos asociados a la categoría «${selectedCategory.name}».` : `No hay resultados para esta búsqueda en «${selectedCategory.name}».` : selectedLibraryId === 'all' ? 'No hay resultados para esta búsqueda.' : selectedLibraryId === 'unclassified' ? 'No hay símbolos sin clasificar.' : 'No hay símbolos asociados a esta biblioteca. Los componentes existentes permanecen en Todos los símbolos y Sin clasificar.'}</p>{selectedCategory && countInCategory(selectedCategory.id) === 0 && record && !libraryRegistry.memberships.some((membership) => membership.symbolDefinitionId === record.id && membership.categoryId === selectedCategory.id) && <p className="cs-library-notice">El componente maestro seleccionado se conserva en el inspector, pero no pertenece a esta categoría.</p>}</>}
        </div>
        <div className="cs-library-footer">Los elementos genéricos no están aprobados para instalación.</div>
      </aside>
      <SymbolVectorEditor key={`${revision.revisionId}:${editorVisualState}`} revision={revision} symbol={editorSymbol!} stateOptions={(revision.behavior.operationalModel?.positions ?? defaultOperationalModel(revision.behavior.states).positions).map((position) => ({ id: position.id, label: position.label }))} activeState={editorVisualState} onStateChange={setEditorVisualState} onOpenStates={() => setTab('Estados y posiciones')} readOnly={revision.revisionId !== record.currentRevisionId || revision.lifecycle !== 'draft' || ['reviewed', 'approved_for_library'].includes(revision.reviewWorkflow?.stage ?? 'draft')} onChange={(patch) => update((item) => editorVisualState === 'base' ? ({ ...item, symbol: patch.symbol, ports: patch.ports }) : ({ ...item, stateVariants: [...(item.stateVariants ?? []).filter((variant) => variant.stateId !== editorVisualState), { stateId: editorVisualState, symbol: patch.symbol }], ports: patch.ports }))} onImportSvg={(file) => { void importSvgGeometry(file) }} onConvertSelection={(graphic) => { const next = makeEmpty(uid('symbol-draft')); const sourceRevision = currentRevision(next); sourceRevision.symbol = { ...structuredClone(graphic), level: graphic.level ?? 3 }; sourceRevision.ports = []; next.revisions = [sourceRevision]; setCatalog((value) => ({ ...value, components: [next, ...value.components] })); setSelectedId(next.id); setEditorVisualState('base'); setTab('Identificación'); setDirty(true); setNotice('Selección convertida en borrador independiente; complete identificación, nivel y referencia antes de revisión.') }} />
      <aside className="cs-inspector"><div className="cs-inspector-heading"><span className="cs-kicker">FICHA TÉCNICA</span><strong>{revision.name}</strong><small>{revision.code} · v{revision.version}</small></div><nav className="cs-tabs">{tabs.map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}</button>)}</nav><div className="cs-form">
{tab === 'Validación' && <ReviewWorkflowPanel revision={revision} responsible={reviewerName} evidence={reviewEvidence} onResponsible={setReviewerName} onEvidence={setReviewEvidence} onTransition={transitionReview} />}
{tab === 'Terminales' && <InlinePortPanel key={revision.revisionId} revision={revision} onSave={(first, second) => { try { update((item) => setDefaultInlinePorts(item, first, second)); setNotice('Terminales predeterminados guardados en el borrador.') } catch (error) { setNotice(error instanceof Error ? error.message : 'Par inválido.') } }} onClear={() => update((item) => ({ ...item, defaultInlinePorts: undefined }))} />}
{tab === 'Terminales' && <PortAdvancedEditor revision={revision} onPatch={patchPort} />}
{tab === 'Características' && revision.parameters.map((parameter) => <ParameterAdvancedEditor key={parameter.id} parameter={parameter} onPatch={(patch) => patchParameter(parameter.id, patch)} />)}
{tab === 'Estados y posiciones' && <StateVariantPanel revision={revision} activeState={editorVisualState} onSelectState={setEditorVisualState} onAddPosition={addPosition} onDuplicate={duplicatePosition} onCopyRepresentation={copyRepresentation} onUpdatePosition={updatePosition} onInitial={setInitialPosition} onUpdateModel={updateOperationalModel} onAddTransition={createTransition} onRemoveTransition={removeTransition} onRemovePosition={removePosition}/>}
        {tab === 'Identificación' && <><label>Código de biblioteca<input value={revision.code} onChange={(event) => update((item) => ({ ...item, code: event.target.value }))}/></label><label>Nombre<input value={revision.name} onChange={(event) => update((item) => ({ ...item, name: event.target.value }))}/></label><label>Familia funcional<input value={revision.family} onChange={(event) => update((item) => ({ ...item, family: event.target.value }))}/></label><label>Dominios físicos<select multiple value={revision.domains} onChange={(event) => update((item) => ({ ...item, domains: [...event.currentTarget.selectedOptions].map((option) => option.value as ComponentDomain) }))}>{domains.map((domain) => <option key={domain} value={domain}>{labels[domain]}</option>)}</select></label><label>Capítulos ATA<input value={revision.ata.join(', ')} onChange={(event) => update((item) => ({ ...item, ata: event.target.value.split(',').map((part) => part.trim()).filter(Boolean) }))}/><small>Lista separada por comas; asociación reutilizable, sin duplicar el componente.</small></label><div className="cs-grid2"><label>Fabricante<input placeholder="Sin definir" value={revision.manufacturer ?? ''} onChange={(event) => update((item) => ({ ...item, manufacturer: event.target.value || null }))}/></label><label>Referencia<input placeholder="Sin definir" value={revision.manufacturerReference ?? ''} onChange={(event) => update((item) => ({ ...item, manufacturerReference: event.target.value || null }))}/></label></div><section className="cs-library-location" aria-label="Ubicación en bibliotecas"><strong>Ubicación en bibliotecas</strong>{libraryRegistry.memberships.filter((membership) => membership.symbolDefinitionId === record.id).map((membership) => { const library = libraryRegistry.libraries.find((item) => item.id === membership.libraryId); const category = membership.categoryId ? libraryRegistry.categories.find((item) => item.id === membership.categoryId) : undefined; const location = category ? getLibraryCategoryPath(libraryRegistry, category) : library?.name ?? 'Biblioteca'; return <div className="cs-location-row" key={`${membership.libraryId}:${membership.categoryId ?? ''}`}><span>{location}</span><button type="button" aria-label={`Retirar asociación ${location}`} disabled={Boolean(libraryRegistryError)} onClick={() => retireMembership(membership)}>Retirar</button></div>})}{libraryRegistry.memberships.every((membership) => membership.symbolDefinitionId !== record.id) && <p className="cs-help">Sin asociaciones; sigue disponible en Todos los símbolos.</p>}<button type="button" className="cs-associate-button" disabled={Boolean(libraryRegistryError)} onClick={() => beginMembershipAssociation('component')}>＋ Asociar a biblioteca</button></section></>}
        {tab === 'Símbolo' && <><label>Nivel de representación <select aria-label="Nivel de representación" value={selectedLevel} onChange={(event) => changeGraphicLevel(Number(event.target.value) as 1 | 2 | 3)}><option value={1}>Nivel 1 · Diagrama de bloques</option><option value={2}>Nivel 2 · Esquema simplificado</option><option value={3}>Nivel 3 · Esquema del sistema</option></select><small>Los niveles son representaciones distintas, no escalas de zoom. Niveles sin variante comienzan en blanco.</small></label><button className="cs-add-row" onClick={saveGraphicVariant}>Guardar variante de Nivel {selectedLevel}</button><label>Variantes guardadas<input readOnly value={(revision.symbolVariants ?? []).map((item) => `Nivel ${item.level}`).join( ) || `Nivel ${revision.symbol.level ?? 3} (en edición)`}/></label><label>Ancho local<input type="number" min="20" value={revision.symbol.width} onChange={(event) => update((item) => ({ ...item, symbol: { ...item.symbol, width: Number(event.target.value) || 20 } }))}/></label><label>Alto local<input type="number" min="20" value={revision.symbol.height} onChange={(event) => update((item) => ({ ...item, symbol: { ...item.symbol, height: Number(event.target.value) || 20 } }))}/></label><label>Geometría SVG local<textarea rows={5} value={revision.symbol.path} onChange={(event) => update((item) => ({ ...item, symbol: { ...item.symbol, path: event.target.value } }))}/><small>Solo se admiten datos de ruta SVG; scripts, enlaces y referencias externas no se ejecutan.</small></label><div className="cs-validation-row">Gráfica <b>{revision.validation.graphics}</b></div><p className="cs-help">Las herramientas del lienzo añaden primitivas vectoriales originales. Importación SVG sanitizada y operaciones avanzadas de nodos quedan para el siguiente incremento.</p></>}
        {tab === 'Terminales' && <><datalist id="connection-interface-options">{CONNECTION_INTERFACES.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</datalist><button className="cs-add-row" onClick={() => setTab('Símbolo')}>＋ Activar herramienta de terminal y colocar en el lienzo</button>{revision.ports.map((port) => <article className="cs-port-card" key={port.id}><header><b>{port.id}</b><button onClick={() => update((item) => ({ ...item, ports: item.ports.filter((entry) => entry.id !== port.id) }))}>Eliminar</button></header><label>Nombre / etiqueta<input value={port.label} onChange={(event) => patchPort(port.id, { label: event.target.value, name: event.target.value })}/></label><div className="cs-grid2"><label>X<input type="number" value={Math.round(port.x)} onChange={(event) => patchPort(port.id, { x: Number(event.target.value) })}/></label><label>Y<input type="number" value={Math.round(port.y)} onChange={(event) => patchPort(port.id, { y: Number(event.target.value) })}/></label></div><label>Dominio<select value={port.domain} onChange={(event) => patchPort(port.id, { domain: event.target.value as ComponentDomain })}>{domains.map((domain) => <option key={domain} value={domain}>{labels[domain]}</option>)}</select></label><label>Interfaz<input list="connection-interface-options" value={port.interfaceId} onChange={(event) => patchPort(port.id, { interfaceId: event.target.value })}/></label><div className="cs-grid2"><label>Rol<input value={port.role} onChange={(event) => patchPort(port.id, { role: event.target.value })}/></label><label>Dirección<select value={port.direction} onChange={(event) => patchPort(port.id, { direction: event.target.value as ComponentPort['direction'] })}>{['input', 'output', 'bidirectional', 'passive', 'not_applicable'].map((v) => <option key={v}>{v}</option>)}</select></label></div><div className="cs-grid2"><label>Causalidad<select value={port.causality} onChange={(event) => patchPort(port.id, { causality: event.target.value as ComponentPort['causality'] })}>{['unknown', 'causal', 'non_causal'].map((v) => <option key={v}>{v}</option>)}</select></label><label>Validación<select value={port.validation} onChange={(event) => patchPort(port.id, { validation: event.target.value as ComponentPort['validation'] })}>{['not_validated', 'draft', 'reviewed', 'validated', 'unknown'].map((v) => <option key={v}>{v}</option>)}</select></label></div><small>Flujo (+): {port.referenceConvention.positiveFlow ?? 'sin convención'} · Esfuerzo (+): {port.referenceConvention.positiveEffort ?? 'sin convención'}</small></article>)}</>}
        {tab === 'Características' && <><button className="cs-add-row" onClick={() => update((item) => ({ ...item, parameters: [...item.parameters, { id: uid('parameter'), name: 'Parámetro nuevo', dataType: 'number', unit: null, nominal: null, minimum: null, maximum: null, condition: null, description: '', source: { reference: null, note: 'Sin fuente; valor no definido.' }, validation: 'unknown' }] }))}>＋ Añadir característica</button>{revision.parameters.map((parameter) => <article className="cs-port-card" key={parameter.id}><header><b>{parameter.name}</b><button onClick={() => update((item) => ({ ...item, parameters: item.parameters.filter((entry) => entry.id !== parameter.id) }))}>Eliminar</button></header><label>Nombre<input value={parameter.name} onChange={(event) => patchParameter(parameter.id, { name: event.target.value })}/></label><div className="cs-grid2"><label>Unidad<input placeholder="Sin definir" value={parameter.unit ?? ''} onChange={(event) => patchParameter(parameter.id, { unit: event.target.value || null })}/></label><label>Valor nominal<input placeholder="Sin definir" value={parameter.nominal == null ? '' : String(parameter.nominal)} onChange={(event) => patchParameter(parameter.id, { nominal: event.target.value || null })}/></label></div><label>Descripción<input value={parameter.description} onChange={(event) => patchParameter(parameter.id, { description: event.target.value })}/></label><label>Referencia técnica<input placeholder="Sin fuente" value={parameter.source.reference ?? ''} onChange={(event) => patchParameter(parameter.id, { source: { ...parameter.source, reference: event.target.value || null } })}/></label><small>Estado: {parameter.validation} · No se sugieren valores técnicos.</small></article>)}</>}
        {tab === 'Comportamiento' && <><div className="cs-unknown-banner">Contrato de datos solamente · no hay motor físico implementado.</div><label>Tipo de modelo<select value={revision.behavior.kind} onChange={(event) => update((item) => ({ ...item, behavior: { ...item.behavior, kind: event.target.value as ComponentRevision['behavior']['kind'] } }))}>{['unknown', 'logical', 'physical'].map((value) => <option key={value}>{value}</option>)}</select></label><label>Referencia de modelo<input placeholder="Sin asignar" value={revision.behavior.modelId ?? ''} onChange={(event) => update((item) => ({ ...item, behavior: { ...item.behavior, modelId: event.target.value || null } }))}/></label><label>Versión<input placeholder="Sin asignar" value={revision.behavior.version ?? ''} onChange={(event) => update((item) => ({ ...item, behavior: { ...item.behavior, version: event.target.value || null } }))}/></label>{(['commands', 'observations'] as const).map((key) => <label key={key}>{({ states: 'Estados', commands: 'Señales de comando', observations: 'Variables observadas' })[key]}<textarea rows={2} value={revision.behavior[key].join(', ')} onChange={(event) => update((item) => ({ ...item, behavior: { ...item.behavior, [key]: event.target.value.split(',').map((value) => value.trim()).filter(Boolean) } }))}/></label>)}</>}
        {tab === 'Fallas' && <><button className="cs-add-row" onClick={() => update((item) => ({ ...item, failures: [...item.failures, { id: uid('failure'), name: 'Modo de falla', effect: null, verification: null, validation: 'unknown' }] }))}>＋ Añadir modo de falla</button>{revision.failures.map((failure) => <article className="cs-port-card" key={failure.id}><header><b>{failure.name}</b><button onClick={() => update((item) => ({ ...item, failures: item.failures.filter((entry) => entry.id !== failure.id) }))}>Eliminar</button></header><label>Nombre<input value={failure.name} onChange={(event) => update((item) => ({ ...item, failures: item.failures.map((entry) => entry.id === failure.id ? { ...entry, name: event.target.value } : entry) }))}/></label><label>Efecto esperado<input placeholder="Sin definir" value={failure.effect ?? ''} onChange={(event) => update((item) => ({ ...item, failures: item.failures.map((entry) => entry.id === failure.id ? { ...entry, effect: event.target.value || null } : entry) }))}/></label><label>Prueba de verificación<input placeholder="Sin definir" value={failure.verification ?? ''} onChange={(event) => update((item) => ({ ...item, failures: item.failures.map((entry) => entry.id === failure.id ? { ...entry, verification: event.target.value || null } : entry) }))}/></label><small>{failure.validation}</small></article>)}</>}
        {tab === 'Validación' && <><div className="cs-validation-row">Ciclo de revisión <b>{revision.lifecycle}</b></div><label>Estado del componente<select disabled value={revision.lifecycle} onChange={(event) => update((item) => ({ ...item, lifecycle: event.target.value as ComponentRevision['lifecycle'] }))}>{['draft', 'in_review', 'validated', 'published', 'rejected', 'obsolete'].map((value) => <option key={value}>{value}</option>)}</select></label>{(['graphics', 'connectivity', 'physics'] as const).map((key) => <label key={key}>Validación {key === 'graphics' ? 'gráfica' : key === 'connectivity' ? 'de conectividad' : 'física'}<select disabled value={revision.validation[key]} onChange={(event) => update((item) => ({ ...item, validation: { ...item.validation, [key]: event.target.value as ComponentRevision['validation'][typeof key] } }))}>{['draft', 'reviewed', 'validated', 'unknown', 'not_validated'].map((value) => <option key={value}>{value}</option>)}</select></label>)}<label>Fuentes y evidencias<textarea rows={3} placeholder="Agregar referencias verificables" value={revision.validation.references.join('\n')} onChange={(event) => update((item) => ({ ...item, validation: { ...item.validation, references: event.target.value.split('\n').filter(Boolean) } }))}/></label><p className="cs-help">Marcar un estado es una anotación editorial; no valida automáticamente seguridad, aeronavegabilidad ni física.</p><div className="cs-revisions">Historial de revisiones{record.revisions.map((item) => <div key={item.revisionId}><b>v{item.version}</b><span>{item.lifecycle}</span><small>{new Date(item.createdAt).toLocaleDateString()}</small></div>)}</div></>}
      </div><footer className="cs-inspector-footer"><span>● Identidad maestra</span><small>Instancias CAD deben fijar revisión exacta.</small></footer></aside>
    </div>
    {membershipDialogOpen && <div className="cs-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setMembershipDialogOpen(false) }} onKeyDown={(event) => { if (event.key === 'Escape') setMembershipDialogOpen(false) }}><section className="cs-membership-dialog" role="dialog" aria-modal="true" aria-labelledby="cs-membership-title"><header><div><span className="cs-kicker">BIBLIOTECA LOCAL</span><h2 id="cs-membership-title">Asociar símbolos existentes</h2></div><button type="button" aria-label="Cerrar" onClick={() => setMembershipDialogOpen(false)}>×</button></header><p>Se guarda una ubicación organizativa por ID maestro; no se copia ni modifica la definición del componente.</p><div className="cs-grid2"><label>Biblioteca de destino<select aria-label="Biblioteca de destino" value={membershipTargetLibraryId} onChange={(event) => { setMembershipTargetLibraryId(event.target.value); setMembershipTargetCategoryId('') }}>{activeLibraries.map((library) => <option key={library.id} value={library.id}>{library.name}</option>)}</select></label><label>Categoría de destino<select aria-label="Categoría de destino" value={membershipTargetCategoryId} onChange={(event) => setMembershipTargetCategoryId(event.target.value)}><option value="">Sin categoría</option>{libraryRegistry.categories.filter((category) => category.libraryId === membershipTargetLibraryId).sort((a, b) => a.order - b.order).map((category) => <option key={category.id} value={category.id}>{getLibraryCategoryPath(libraryRegistry, category).replace(`${activeLibraries.find((library) => library.id === membershipTargetLibraryId)?.name} / `, '')}</option>)}</select></label></div><label className="cs-association-search">Buscar por nombre o código<input autoFocus value={membershipSearch} onChange={(event) => setMembershipSearch(event.target.value)} placeholder="Nombre o código…"/></label><div className="cs-association-results" aria-label="Símbolos disponibles">{catalog.components.filter((candidate) => { const item = currentRevision(candidate); return `${item.name} ${item.code}`.toLowerCase().includes(membershipSearch.toLowerCase()) }).map((candidate) => { const item = currentRevision(candidate); const exists = targetMembershipExists(candidate.id); const checked = exists || membershipSelection.includes(candidate.id); return <label key={candidate.id} className={exists ? 'already-associated' : ''}><input type="checkbox" checked={checked} disabled={exists} onChange={(event) => setMembershipSelection((current) => event.target.checked ? [...current, candidate.id] : current.filter((id) => id !== candidate.id))}/><SymbolThumbnail symbol={item.symbol}/><span>{item.name}<small>{item.code}{exists ? ' · Ya asociado' : ''}</small></span></label>})}</div><footer><span>{selectedMembershipAdditions.length} símbolo(s) nuevo(s)</span><div><button type="button" onClick={() => setMembershipDialogOpen(false)}>Cancelar</button><button type="button" className="cs-primary" disabled={Boolean(libraryRegistryError) || selectedMembershipAdditions.length === 0} onClick={saveMembershipAssociations}>Confirmar asociación</button></div></footer><small className="cs-help">Origen: {membershipDialogOrigin === 'category' ? selectedCategoryPath ?? 'categoría seleccionada' : `ficha de ${revision.name}`} · Las membresías exactas existentes no se duplican.</small></section></div>}
    <footer className="cs-statusbar"><span>Biblioteca general / {revision.family} / {revision.code}</span><span>Esquema JSON v{catalog.schemaVersion}</span></footer>
  </main>
}

export default function ComponentStudio({ onBack }: { onBack: () => void }) {
  return syntheticModeRequested() ? <SyntheticMariaDbWorkbench onBack={onBack} /> : <LocalComponentStudio onBack={onBack} />
}
