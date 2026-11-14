import type { dia } from '@joint/core'
import type { RuntimeComponentState } from './contracts'

const SVG_NS = 'http://www.w3.org/2000/svg'

/** Adds a temporary status annotation to the SVG view without mutating JointJS data or symbol geometry. */
export function renderInteractionOverlay(view: dia.ElementView, state: RuntimeComponentState | undefined): void {
  view.el.querySelector('[data-interaction-overlay="true"]')?.remove()
  if (!state) return
  const { width, height } = view.model.size()
  const group = view.el.ownerDocument.createElementNS(SVG_NS, 'g')
  group.setAttribute('data-interaction-overlay', 'true')
  group.setAttribute('aria-label', `Estado de demostración: ${state.visualState}`)
  const text = view.el.ownerDocument.createElementNS(SVG_NS, 'text')
  text.setAttribute('x', String(width / 2))
  text.setAttribute('y', String(height + 28))
  text.setAttribute('text-anchor', 'middle')
  text.setAttribute('font-size', '9')
  text.setAttribute('font-family', 'Segoe UI, Arial, sans-serif')
  text.setAttribute('font-weight', '600')
  text.setAttribute('fill', '#475569')
  text.textContent = `DEMO · ${state.visualState.toUpperCase()}`
  group.appendChild(text)
  view.el.appendChild(group)
}
