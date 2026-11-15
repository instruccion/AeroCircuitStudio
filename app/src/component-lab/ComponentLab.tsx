import { useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ComponentRecord, ComponentRevision, SymbolDefinition } from '../component-catalog/types'
import { applyInteractionAction, createRuntimeComponentState } from '../interaction/engine'
import type { InteractionCommand, RuntimeComponentState } from '../interaction/contracts'
import { portsForRepresentation } from '../component-catalog/operational-model'
import { connectLabPorts, createComponentLab, localComponentLabRepository, moveLabInstance, type ComponentLabDocument, type LabEndpoint } from './lab'
import './ComponentLab.css'

function renderGraphic(symbol: SymbolDefinition, prefix: string) {
  return <>{symbol.pathSubpaths?.length ? symbol.pathSubpaths.map((part) => <path key={`${prefix}-${part.id}`} d={part.d} transform={`translate(${part.offsetX} ${part.offsetY})`} fill="none" stroke={part.stroke?.color ?? symbol.defaultStroke?.color ?? '#183c4d'} strokeWidth={part.stroke?.width ?? symbol.defaultStroke?.width ?? 2.2} strokeDasharray={part.stroke?.dash === 'dashed' ? '6 4' : part.stroke?.dash === 'dotted' ? '1 3' : undefined} strokeLinecap={part.stroke?.lineCap ?? 'round'} strokeLinejoin={part.stroke?.lineJoin ?? 'round'}/>) : <path d={symbol.path} fill="none" stroke={symbol.defaultStroke?.color ?? '#183c4d'} strokeWidth={symbol.defaultStroke?.width ?? 2.2}/>} {symbol.primitives.map((item) => { const style = item.stroke ?? symbol.defaultStroke; const props = { fill: 'none', stroke: style?.color ?? '#183c4d', strokeWidth: style?.width ?? 2.2, strokeDasharray: style?.dash === 'dashed' ? '6 4' : style?.dash === 'dotted' ? '1 3' : undefined }; return item.type === 'line' ? <line key={`${prefix}-${item.id}`} {...props} x1={item.points[0]} y1={item.points[1]} x2={item.points[2]} y2={item.points[3]}/> : item.type === 'rect' ? <rect key={`${prefix}-${item.id}`} {...props} x={item.points[0]} y={item.points[1]} width={item.points[2]} height={item.points[3]}/> : item.type === 'circle' && item.ellipse ? <ellipse key={`${prefix}-${item.id}`} {...props} cx={item.points[0]! + item.points[2]! / 2} cy={item.points[1]! + item.points[3]! / 2} rx={item.points[2]! / 2} ry={item.points[3]! / 2}/> : item.type === 'circle' ? <circle key={`${prefix}-${item.id}`} {...props} cx={item.points[0]! + item.points[2]! / 2} cy={item.points[1]! + item.points[2]! / 2} r={item.points[2]! / 2}/> : null })}</>
}

export default function ComponentLab({ record, revision, onBack }: { record: ComponentRecord; revision: ComponentRevision; onBack: () => void }) {
  const [lab, setLab] = useState<ComponentLabDocument | null>(null)
  const [savedLabs, setSavedLabs] = useState<ComponentLabDocument[]>(() => localComponentLabRepository.list())
  const [pendingEndpoint, setPendingEndpoint] = useState<LabEndpoint | null>(null)
  const [selectedWire, setSelectedWire] = useState<string | null>(null)
  const [notice, setNotice] = useState('Ensayo aislado · las modificaciones no se escriben en el catálogo.')
  const [animateConnections, setAnimateConnections] = useState(false)
  const [selectedGraphicState, setSelectedGraphicState] = useState('base')
  const [previewTransitionId, setPreviewTransitionId] = useState('')
  const [transitionPreviewStep, setTransitionPreviewStep] = useState<'from' | 'to' | 'blend'>('from')
  const [transitionProgress, setTransitionProgress] = useState(0)
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<{ instanceId: string; offsetX: number; offsetY: number } | null>(null)
  const width = lab?.definitionSnapshot.symbol.width ?? 90
  const height = lab?.definitionSnapshot.symbol.height ?? 80
  const instancePositions = useMemo(() => new Map(lab?.instances.map((instance) => [instance.id, instance]) ?? []), [lab])
  const operating = lab?.definitionSnapshot.behavior.operationalModel
  const statePositions = operating?.positions ?? lab?.definitionSnapshot.behavior.states.map((id, index) => ({ id, label: id, kind: 'discrete' as const, initial: index === 0, controlValue: null })) ?? []
  const graphicFor = (stateId: string): SymbolDefinition => stateId === 'base' ? lab?.definitionSnapshot.symbol ?? { width: 90, height: 80, path: '', primitives: [], mirrorX: false, mirrorY: false } : lab?.definitionSnapshot.stateVariants?.find((item) => item.stateId === stateId)?.symbol ?? { ...(lab?.definitionSnapshot.symbol ?? { width: 90, height: 80, path: '', primitives: [], mirrorX: false, mirrorY: false }), path: '', pathSubpaths: [], primitives: [], portPositions: {} }
  const activeTransition = operating?.transitions.find((item) => item.id === previewTransitionId)
  const displayStateId = activeTransition ? transitionPreviewStep === 'to' ? activeTransition.toPositionId : activeTransition.fromPositionId : selectedGraphicState
  const displayGraphic = graphicFor(displayStateId)
  const displayPorts = lab ? portsForRepresentation(lab.definitionSnapshot.ports, displayGraphic) : []

  const initialStateId = revision.behavior.operationalModel?.positions.find((position) => position.initial)?.id ?? 'base'
  const newLab = () => { setLab(createComponentLab(record.id, revision)); setSelectedGraphicState(initialStateId); setPreviewTransitionId(''); setTransitionProgress(0); setPendingEndpoint(null); setNotice('Copia de ensayo creada; guarde para conservarla separada.') }
  const saveLab = () => {
    if (!lab) return
    try { localComponentLabRepository.save(lab); setSavedLabs(localComponentLabRepository.list()); setNotice('Ensayo guardado en el repositorio aislado.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo guardar el ensayo.') }
  }
  const addInstance = () => {
    if (!lab) return
    const index = lab.instances.length
    setLab({ ...lab, instances: [...lab.instances, { id: `${lab.id}-instance-${index + 1}`, x: 140 + (index % 3) * (width + 120), y: 150 + Math.floor(index / 3) * (height + 100), rotation: 0 }] })
  }
  const choosePort = (endpoint: LabEndpoint) => {
    if (!lab) return
    if (!pendingEndpoint) { setPendingEndpoint(endpoint); setNotice(`Terminal ${endpoint.portId} seleccionado; seleccione otro terminal.`); return }
    try {
      setLab(connectLabPorts(lab, pendingEndpoint, endpoint)); setNotice('Conexión de ensayo añadida por terminales identificados.'); setPendingEndpoint(null)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Conexión rechazada.') }
  }
  const runCommand = (instanceId: string, command: InteractionCommand) => {
    if (!lab) return
    const current = lab.runtimeStates[instanceId] ?? createRuntimeComponentState(instanceId, lab.sourceComponentId, lab.definitionSnapshot.behavior.modelId)
    if (!current) { setNotice('Esta definición no referencia un modelo de prueba ejecutable.'); return }
    const result = applyInteractionAction(current, { id: crypto.randomUUID(), targetInstanceId: instanceId, command, requestedAt: new Date().toISOString() })
    const nextState: Record<string, RuntimeComponentState> = { ...lab.runtimeStates, [instanceId]: result.state }
    setLab({ ...lab, runtimeStates: nextState, events: [...lab.events, result.event] })
    setNotice(result.accepted ? `Estado discreto DEMO: ${result.state.operationalState}; no es cálculo físico.` : result.event.diagnostic ?? 'Acción de prueba rechazada.')
  }
  const onPointerDown = (event: PointerEvent<SVGGElement>, instanceId: string) => {
    if (!lab || !svgRef.current) return
    event.preventDefault()
    const box = svgRef.current.getBoundingClientRect()
    const pointX = (event.clientX - box.left) * 1000 / box.width
    const pointY = (event.clientY - box.top) * 600 / box.height
    const position = instancePositions.get(instanceId)
    if (!position) return
    dragRef.current = { instanceId, offsetX: pointX - position.x, offsetY: pointY - position.y }
    svgRef.current.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!lab || !dragRef.current || !svgRef.current) return
    const box = svgRef.current.getBoundingClientRect()
    const x = (event.clientX - box.left) * 1000 / box.width - dragRef.current.offsetX
    const y = (event.clientY - box.top) * 600 / box.height - dragRef.current.offsetY
    setLab((current) => current ? moveLabInstance(current, dragRef.current!.instanceId, x, y) : current)
  }
  const openLab = (id: string) => {
    const opened = localComponentLabRepository.load(id)
    if (opened) { setLab(opened); setSelectedGraphicState(opened.definitionSnapshot.behavior.operationalModel?.positions.find((position) => position.initial)?.id ?? 'base'); setPreviewTransitionId(''); setTransitionProgress(0); setPendingEndpoint(null); setSelectedWire(null); setNotice('Ensayo recuperado del repositorio aislado.') }
  }

  if (!lab) return <main className="component-lab"><header><button onClick={onBack}>← Estudio de Componentes</button><strong>LABORATORIO AISLADO</strong></header><section className="lab-start"><h1>Ensayos de componente</h1><p>Los ensayos conservan un snapshot y se guardan fuera de la biblioteca maestra.</p><button className="cs-primary" onClick={newLab}>Crear ensayo desde {revision.name}</button><label>Abrir ensayo guardado<select aria-label="Abrir ensayo guardado" value="" onChange={(event) => openLab(event.target.value)}><option value="">Seleccionar…</option>{savedLabs.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><p role="status">{notice}</p></section></main>

  return <main className="component-lab"><header><button onClick={onBack}>← Estudio de Componentes</button><strong>LABORATORIO AISLADO · {lab.title}</strong><button onClick={addInstance}>＋ Instancia de ensayo</button><button className="cs-primary" onClick={saveLab}>Guardar ensayo</button><label>Abrir<select aria-label="Abrir ensayo" value={lab.id} onChange={(event) => openLab(event.target.value)}>{savedLabs.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label></header>
    <div className="lab-safety" role="note">Snapshot independiente del catálogo · cambio manual de representación · sin simulación física ni aprobación aeronáutica.<label>Estado/posición<select aria-label="Estado de ensayo" value={selectedGraphicState} onChange={(event) => { setSelectedGraphicState(event.target.value); setPreviewTransitionId('') }}><option value="base">Geometría base</option>{statePositions.map((position) => <option key={position.id} value={position.id}>{position.label}</option>)}</select></label>{operating?.transitions.length ? <label>Vista previa de transición<select aria-label="Transición de ensayo" value={previewTransitionId} onChange={(event) => { const transition = operating.transitions.find((item) => item.id === event.target.value); setPreviewTransitionId(event.target.value); setTransitionPreviewStep('from'); setTransitionProgress(0); if (transition) setSelectedGraphicState(transition.fromPositionId) }}><option value="">Sin transición</option>{operating.transitions.map((transition) => <option key={transition.id} value={transition.id} disabled={transition.mode === 'not_applicable'}>{statePositions.find((position) => position.id === transition.fromPositionId)?.label} → {statePositions.find((position) => position.id === transition.toPositionId)?.label}</option>)}</select></label> : null}{activeTransition && <div className="lab-transition-steps"><span>Vista por pasos: la interpolación geométrica está pendiente.</span><button aria-pressed={transitionPreviewStep === 'from'} onClick={() => setTransitionPreviewStep('from')}>Origen · {statePositions.find((position) => position.id === activeTransition.fromPositionId)?.label}</button><button aria-pressed={transitionPreviewStep === 'to'} onClick={() => setTransitionPreviewStep('to')}>Destino · {statePositions.find((position) => position.id === activeTransition.toPositionId)?.label}</button><button aria-pressed={transitionPreviewStep === 'blend'} onClick={() => setTransitionPreviewStep('blend')}>Fundido opcional</button>{transitionPreviewStep === 'blend' && <label>Progreso de fundido<input aria-label="Progreso de transición" type="range" min="0" max="100" value={transitionProgress} onChange={(event) => setTransitionProgress(Number(event.target.value))}/><span>{transitionProgress}% · transición visual demostrativa, no movimiento calculado</span></label>}</div>}<label><input type="checkbox" checked={animateConnections} onChange={(event) => setAnimateConnections(event.target.checked)} /> Animación visual de conexiones</label></div>
    <section className="lab-content"><div className="lab-canvas-wrap"><svg ref={svgRef} className="lab-canvas" viewBox="0 0 1000 600" onPointerMove={onPointerMove} onPointerUp={() => { dragRef.current = null }}>
      <defs><pattern id="lab-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e5ebee" strokeWidth=".7"/></pattern></defs><rect width="1000" height="600" fill="url(#lab-grid)"/>
      {lab.connections.map((wire) => { const a = instancePositions.get(wire.source.instanceId); const b = instancePositions.get(wire.target.instanceId); const pa = displayPorts.find((port) => port.id === wire.source.portId); const pb = displayPorts.find((port) => port.id === wire.target.portId); if (!a || !b || !pa || !pb) return null; return <line key={wire.id} className={animateConnections ? 'lab-flow-visual' : undefined} strokeDasharray={animateConnections ? '4 8' : undefined} x1={a.x + pa.x} y1={a.y + pa.y} x2={b.x + pb.x} y2={b.y + pb.y} stroke={selectedWire === wire.id ? '#e28c2b' : '#13818a'} strokeWidth="3" onClick={() => setSelectedWire(wire.id)} /> })}
      {lab.instances.map((instance) => <g key={instance.id} transform={`translate(${instance.x} ${instance.y})`} onPointerDown={(event) => onPointerDown(event, instance.id)} className="lab-symbol-instance">
        <g opacity={activeTransition && transitionPreviewStep === 'blend' ? 1 - transitionProgress / 100 : 1}>{renderGraphic(displayGraphic, `selected-${instance.id}`)}</g>
        {activeTransition && transitionPreviewStep === 'blend' && transitionProgress > 0 && <g opacity={transitionProgress / 100} pointerEvents="none">{renderGraphic(graphicFor(activeTransition.toPositionId), `to-${instance.id}`)}</g>}
        <text x="0" y={height + 20} fontSize="12" fill="#4b6470">{instance.id.slice(-10)}</text>
        {displayPorts.map((port) => <g key={port.id} data-lab-port={`${instance.id}:${port.id}`} className="lab-terminal" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); choosePort({ instanceId: instance.id, portId: port.id }) }}><circle cx={port.x} cy={port.y} r="8" fill={pendingEndpoint?.instanceId === instance.id && pendingEndpoint.portId === port.id ? '#f4a942' : '#fff'} stroke="#087f87" strokeWidth="2"/><text x={port.x} y={port.y - 11} textAnchor="middle" fontSize="10" fill="#215867">{port.label}</text></g>)}
      </g>)}
    </svg><div className="lab-canvas-help">Arrastre componentes para moverlos. Seleccione dos terminales para crear una conexión de ensayo.</div></div>
    <aside className="lab-inspector"><h2>Ficha de ensayo</h2><strong>{lab.definitionSnapshot.name}</strong><p>{lab.sourceComponentId} · Snapshot {lab.sourceRevisionId}</p><div><b>Terminales</b>{lab.definitionSnapshot.ports.map((port) => <p key={port.id}>{port.label} · {port.domain} / {port.interfaceId} · {port.direction}</p>)}</div><div><b>Conexiones</b><p>{lab.connections.length} conexión(es) topológicas</p>{selectedWire && <button onClick={() => { setLab({ ...lab, connections: lab.connections.filter((wire) => wire.id !== selectedWire) }); setSelectedWire(null) }}>Eliminar conexión seleccionada</button>}</div>
      {lab.instances.map((instance) => { const state = lab.runtimeStates[instance.id]; const model = createRuntimeComponentState(instance.id, lab.sourceComponentId, lab.definitionSnapshot.behavior.modelId); if (!model) return <section key={instance.id} className="lab-test-state"><b>Control {instance.id.slice(-6)}</b><p>Sin modelo ejecutable; salidas no calculadas.</p></section>; return <section key={instance.id} className="lab-test-state"><b>DEMO · Estado: {state?.operationalState ?? model.initialState}</b><p>Resultado: discreto; calculated=false.</p>{lab.sourceComponentId === 'spst-switch' && <button onClick={() => runCommand(instance.id, 'toggle')}>Cambiar SPST</button>}{lab.sourceComponentId === 'generic.momentary-button' && <><button onClick={() => runCommand(instance.id, 'press')}>Presionar</button><button onClick={() => runCommand(instance.id, 'release')}>Liberar</button></>}{state?.observables.map((observable) => <p key={observable.id}>Observado: {observable.name} = {String(observable.value)}</p>)}</section> })}
      <div role="status" className="lab-notice">{notice}</div><small>Las coincidencias de dominio/interfaz solo comprueban compatibilidad declarada; no acreditan funcionamiento físico.</small>
    </aside></section>
  </main>
}
