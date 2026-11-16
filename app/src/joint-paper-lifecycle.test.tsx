import { StrictMode } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

vi.mock('@joint/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@joint/core')>()
  class TestPaper {
    el: HTMLDivElement
    constructor(options: { el: HTMLDivElement }) {
      this.el = options.el
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      this.el.appendChild(svg)
    }
    on() { return this }
    setGrid() { return this }
    setDimensions(width: number, height: number) { this.el.style.width = `${width}px`; this.el.style.height = `${height}px` }
    translate() { return this }
    scale() { return this }
    clientToLocalPoint(point: { x: number; y: number }) { return point }
    findViewByModel() { return undefined }
    findLinkViewsAtPoint() { return [] }
    remove() { this.el.remove() }
  }
  const Paper = Object.assign(TestPaper, { sorting: actual.dia.Paper.sorting })
  return { ...actual, dia: { ...actual.dia, Paper } }
})

import App from './App'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

it('preserva el host React del lienzo tras el ciclo setup-cleanup de StrictMode de JointJS', () => {
  const { container } = render(<StrictMode><App /></StrictMode>)
  const wrapper = container.querySelector('.paper-wrapper')
  const host = wrapper?.querySelector('.joint-paper-host')
  const mount = host?.querySelector('.joint-paper-mount')

  expect(host?.isConnected).toBe(true)
  expect(wrapper?.children).toHaveLength(1)
  expect(mount?.isConnected).toBe(true)
  expect(mount?.querySelector('svg')).not.toBeNull()
})
