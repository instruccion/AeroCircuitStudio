import type { InteractionAction, InteractionEvent, RuntimeComponentState } from './contracts'

interface Props {
  state: RuntimeComponentState | undefined
  events: InteractionEvent[]
  onAction: (command: InteractionAction['command']) => void
  onReset: () => void
}

export function InteractionRibbon({ state, events, onAction, onReset }: Props) {
  const stateLabel: Record<string, string> = { open: 'Abierto', closed: 'Cerrado', released: 'Liberado', pressed: 'Presionado' }
  return (
    <section className="ribbon-container interaction-ribbon" aria-label="Herramientas de interacción">
      <div className="interaction-safety-note" role="status">
        MODO INTERACCIÓN · Solo estados discretos demostrativos. La geometría y la topología están bloqueadas; no hay cálculo físico.
      </div>
      <div className="ribbon-group interaction-controls">
        <div className="ribbon-group-content">
          {!state ? <span className="interaction-empty">Seleccione en el lienzo o Navegador un interruptor SPST o pulsador de prueba.</span> : (
            <>
              <div className="interaction-state-card">
                <strong>{state.definitionId}</strong>
                <span>Instancia: {state.instanceId}</span>
                <span>Último comando solicitado: <b>{String(state.variables.find((variable) => variable.id === 'requested-command')?.value ?? 'ninguno')}</b></span>
                <span>Estado operativo: <b>{stateLabel[state.operationalState] ?? state.operationalState}</b> <small>({state.operationalState})</small></span>
                {state.observables.map((observable) => <span key={observable.id}>Variable observable: {observable.name} = {String(observable.value)}{observable.unit ? ` ${observable.unit}` : ''}</span>)}
                <span>Resultado: demostración discreta · sin cálculo</span>
              </div>
              {state.definitionId === 'spst-switch' && <button className="ribbon-btn-large" onClick={() => onAction('toggle')}><span>Cambiar estado</span></button>}
              {state.definitionId === 'generic.momentary-button' && <>
                <button className="ribbon-btn-large" onClick={() => onAction('press')} disabled={state.operationalState === 'pressed'}><span>Presionar</span></button>
                <button className="ribbon-btn-large" onClick={() => onAction('release')} disabled={state.operationalState === 'released'}><span>Liberar</span></button>
              </>}
              <button className="ribbon-btn-large" onClick={onReset}><span>Restablecer<br/>estado inicial</span></button>
            </>
          )}
        </div>
        <div className="ribbon-group-title">Operación de instancia</div>
      </div>
      <div className="ribbon-group interaction-controls">
        <div className="ribbon-group-content">
          <button className="ribbon-btn-large" disabled title="Definiciones de parámetros de interacción pendientes"><span>Parámetros<br/>de prueba</span></button>
          <button className="ribbon-btn-large" disabled title="No hay variables calculadas sin un motor"><span>Variables<br/>calculadas</span></button>
          <button className="ribbon-btn-large" disabled title="Inyección de fallas pendiente de modelo lógico revisado"><span>Inyectar<br/>falla</span></button>
        </div>
        <div className="ribbon-group-title">Funciones pendientes</div>
      </div>
      <div className="interaction-event-summary" aria-live="polite">
        <strong>Eventos registrados: {events.length}</strong>
        <span>{events.at(-1)?.diagnostic ?? events.at(-1)?.command ?? 'Sin eventos en esta sesión'}</span>
        <ol aria-label="Registro de eventos de interacción">
          {events.slice(-5).reverse().map((event) => <li key={event.id}>{new Date(event.requestedAt).toLocaleTimeString()} · {event.command} · {event.previousState} → {event.resultingState}{event.diagnostic ? ` · ${event.diagnostic}` : ''}</li>)}
        </ol>
      </div>
    </section>
  )
}
