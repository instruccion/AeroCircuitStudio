import type { dia } from '@joint/core'

const SVG_NS = 'http://www.w3.org/2000/svg'
export type WireVisualState = 'active' | 'inactive' | 'indeterminate'
export interface WireAnimationOptions { color: string; speedSeconds: number; direction: 'forward' | 'reverse'; state: WireVisualState; reducedMotion?: boolean }

/** Adds a visual-only overlay along the rendered connection path. It does not mutate wire/model data. */
export function renderWireAnimation(view: dia.LinkView, options: WireAnimationOptions): SVGPathElement | null {
  view.el.querySelector('[data-aerocircuit-wire-animation]')?.remove()
  if (options.state === 'inactive') return null
  const source = view.el.querySelector('path.connection')
  if (!source) return null
  const overlay = source.cloneNode(false) as SVGPathElement
  overlay.removeAttribute('class')
  overlay.setAttribute('data-aerocircuit-wire-animation', 'true')
  overlay.setAttribute('aria-label', options.state === 'indeterminate' ? 'Indicación visual indeterminada, no calculada' : 'Animación visual de conexión, no es resultado físico')
  overlay.setAttribute('fill', 'none')
  overlay.setAttribute('stroke', options.color)
  overlay.setAttribute('stroke-width', '2.5')
  overlay.setAttribute('stroke-dasharray', '3 8')
  overlay.setAttribute('stroke-linecap', 'round')
  overlay.setAttribute('pointer-events', 'none')
  if (options.state === 'indeterminate') overlay.setAttribute('opacity', '0.55')
  if (!options.reducedMotion && Number.isFinite(options.speedSeconds) && options.speedSeconds > 0) {
    const animation = view.el.ownerDocument.createElementNS(SVG_NS, 'animate')
    animation.setAttribute('attributeName', 'stroke-dashoffset')
    animation.setAttribute('from', options.direction === 'forward' ? '0' : '11')
    animation.setAttribute('to', options.direction === 'forward' ? '-11' : '0')
    animation.setAttribute('dur', `${options.speedSeconds}s`)
    animation.setAttribute('repeatCount', 'indefinite')
    overlay.appendChild(animation)
  }
  source.parentNode?.appendChild(overlay)
  return overlay
}
