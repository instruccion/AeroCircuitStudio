import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CATALOG, currentRevision } from './catalog'
import type { ComponentPort, ComponentRevision, SymbolDefinition } from './types'
import SymbolVectorEditor from './SymbolVectorEditor'
import { writeVectorClipboard } from './vector-clipboard'
import { boundsIntersect, svgPathBounds } from './vector-geometry'

function mountEditor(path = '', recordId = 'resistor', onPatch?: (patch: { symbol: SymbolDefinition; ports: ComponentPort[] }) => void) {
  const original = currentRevision(DEFAULT_CATALOG.components.find((item) => item.id === recordId)!)
  function Harness() {
    const [revision, setRevision] = useState<ComponentRevision>({ ...structuredClone(original), symbol: { ...structuredClone(original.symbol), path, pathSubpaths: undefined, groups: [], primitives: [] }, ports: [], behavior: { ...original.behavior, states: ['closed'] } })
    const [activeState, setActiveState] = useState('base')
    return <SymbolVectorEditor revision={revision} symbol={activeState === 'base' ? revision.symbol : revision.stateVariants?.find((item) => item.stateId === activeState)?.symbol ?? { ...revision.symbol, path: '', primitives: [] }} stateOptions={revision.behavior.states} activeState={activeState} onStateChange={setActiveState} onOpenStates={() => undefined} readOnly={false} onImportSvg={() => undefined} onConvertSelection={() => undefined} onChange={(patch) => { onPatch?.(patch); setRevision((value) => activeState === 'base' ? ({ ...value, symbol: patch.symbol, ports: patch.ports }) : ({ ...value, stateVariants: [...(value.stateVariants ?? []).filter((item) => item.stateId !== activeState), { stateId: activeState, symbol: patch.symbol }], ports: patch.ports })) }} />
  }
  const view = render(<Harness />)
  const svg = view.container.querySelector('svg.cs-vector-canvas')!
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 360, bottom: 320, width: 360, height: 320, toJSON: () => ({}) })
  const gesture = (target: Element, start: [number, number], end: [number, number], id = 1) => {
    fireEvent.pointerDown(target, { pointerId: id, button: 0, clientX: start[0], clientY: start[1] })
    fireEvent.pointerMove(svg, { pointerId: id, buttons: 1, clientX: end[0], clientY: end[1] })
    fireEvent.pointerUp(svg, { pointerId: id, button: 0, clientX: end[0], clientY: end[1] })
  }
  return { ...view, svg, gesture }
}

describe('editor vectorial interactivo', () => {
  afterEach(cleanup)
  it('dibuja una línea con arrastre, la selecciona, mueve y ajusta su extremo', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Línea' }))
    gesture(svg, [40, 40], [120, 40])
    let line = svg.querySelector('line[data-shape-id]')!
    expect(line.getAttribute('x1')).toBe('10')
    expect(line.getAttribute('x2')).toBe('30')
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    gesture(line, [60, 40], [80, 60])
    line = svg.querySelector('line[data-shape-id]')!
    expect(line.getAttribute('x1')).toBe('15')
    expect(line.getAttribute('y1')).toBe('15')
    const endpoint = svg.querySelector('[data-shape-id][data-handle="0"]')!
    gesture(endpoint, [60, 60], [100, 80])
    line = svg.querySelector('line[data-shape-id]')!
    expect(line.getAttribute('x1')).toBe('25')
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(svg.querySelector('line[data-shape-id]')?.getAttribute('x1')).toBe('15')
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer' }))
    expect(svg.querySelector('line[data-shape-id]')?.getAttribute('x1')).toBe('25')
  })

  it('inicia una línea desde un vértice de polígono sin seleccionar ni deformar el polígono', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Polígono regular' }))
    gesture(svg, [80, 80], [160, 160])
    const polygon = svg.querySelector('polygon[data-shape-id]')!
    const originalPoints = polygon.getAttribute('points')
    const vertex = polygon.getAttribute('points')!.split(' ')[1]!.split(',').map(Number)

    fireEvent.click(screen.getByRole('button', { name: 'Línea' }))
    fireEvent.pointerDown(polygon, { pointerId: 701, button: 0, clientX: vertex[0]! * 4, clientY: vertex[1]! * 4 })
    fireEvent.pointerMove(svg, { pointerId: 701, buttons: 1, clientX: vertex[0]! * 4 + 17, clientY: vertex[1]! * 4 - 11 })
    fireEvent.pointerUp(svg, { pointerId: 701, button: 0, clientX: vertex[0]! * 4 + 17, clientY: vertex[1]! * 4 - 11 })

    const line = svg.querySelector('line[data-shape-id]:not([data-primitive-edge])')!
    expect(Number(line.getAttribute('x1'))).toBeCloseTo(vertex[0]!)
    expect(Number(line.getAttribute('y1'))).toBeCloseTo(vertex[1]!)
    expect(Number(line.getAttribute('x2'))).toBeCloseTo(vertex[0]! + 4.25)
    expect(Number(line.getAttribute('y2'))).toBeCloseTo(vertex[1]! - 2.75)
    expect(svg.querySelector('polygon[data-shape-id]')?.getAttribute('points')).toBe(originalPoints)
  })

  it('inicia una línea desde el overlay transparente de un segmento y mantiene coordenadas libres', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Polígono regular' }))
    gesture(svg, [80, 80], [160, 160])
    const polygon = svg.querySelector('polygon[data-shape-id]')!
    const originalPoints = polygon.getAttribute('points')
    const edge = svg.querySelector('[data-primitive-edge="0"]')!
    const startX = (Number(edge.getAttribute('x1')) + Number(edge.getAttribute('x2'))) / 2
    const startY = (Number(edge.getAttribute('y1')) + Number(edge.getAttribute('y2'))) / 2

    fireEvent.click(screen.getByRole('button', { name: 'Línea' }))
    fireEvent.pointerDown(edge, { pointerId: 702, button: 0, clientX: startX * 4, clientY: startY * 4 })
    fireEvent.pointerMove(svg, { pointerId: 702, buttons: 1, clientX: startX * 4 + 19, clientY: startY * 4 + 13 })
    fireEvent.pointerUp(svg, { pointerId: 702, button: 0, clientX: startX * 4 + 19, clientY: startY * 4 + 13 })

    const line = svg.querySelector('line[data-shape-id]:not([data-primitive-edge])')!
    expect(Number(line.getAttribute('x1'))).toBeCloseTo(startX)
    expect(Number(line.getAttribute('y1'))).toBeCloseTo(startY)
    expect(Number(line.getAttribute('x2'))).toBeCloseTo(startX + 4.75)
    expect(Number(line.getAttribute('y2'))).toBeCloseTo(startY + 3.25)
    expect(svg.querySelector('polygon[data-shape-id]')?.getAttribute('points')).toBe(originalPoints)
  })

  it('edita una variante por estado sin modificar la geometría base', () => {
    const { svg } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Línea' }))
    fireEvent.pointerDown(svg, { pointerId: 7, clientX: 40, clientY: 40 })
    fireEvent.pointerMove(svg, { pointerId: 7, clientX: 120, clientY: 40 })
    fireEvent.pointerUp(svg, { pointerId: 7, clientX: 120, clientY: 40 })
    expect(svg.querySelectorAll('line[data-shape-id]')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Estado visual de edición'), { target: { value: 'closed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Círculo' }))
    fireEvent.pointerDown(svg, { pointerId: 8, clientX: 80, clientY: 80 })
    fireEvent.pointerMove(svg, { pointerId: 8, clientX: 120, clientY: 120 })
    fireEvent.pointerUp(svg, { pointerId: 8, clientX: 120, clientY: 120 })
    expect(svg.querySelector('circle[data-shape-id]')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Estado visual de edición'), { target: { value: 'base' } })
    expect(svg.querySelector('line[data-shape-id]')).toBeTruthy()
    expect(svg.querySelector('circle[data-shape-id]')).toBeNull()
  })

  it('dibuja y redimensiona círculo y crea/mueve terminal conservando su ID', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Círculo' }))
    gesture(svg, [40, 40], [100, 100])
    const circle = svg.querySelector('circle[data-shape-id]')!
    expect(circle.getAttribute('r')).toBe('7.5')
    const handle = svg.querySelector('[data-shape-id][data-handle="0"]')!
    gesture(handle, [100, 70], [120, 70])
    expect(Number(svg.querySelector('circle[data-shape-id]')?.getAttribute('r'))).toBeCloseTo(12.75, 1)
    fireEvent.click(screen.getByRole('button', { name: '＋ Terminal' }))
    gesture(svg, [80, 160], [80, 160], 2)
    let port = svg.querySelector('[data-port-id="P1"]')!
    gesture(port, [80, 160], [120, 200], 3)
    port = svg.querySelector('[data-port-id="P1"]')!
    expect(port.getAttribute('data-port-id')).toBe('P1')
    expect(port.querySelector('circle')?.getAttribute('cx')).toBe('30')
  })

  it('alterna el inspector entre configuración de círculo/elipse y propiedades independientes de cada objeto', () => {
    const { svg } = mountEditor()
    const placeAt = (x: number, y: number, pointerId: number) => {
      fireEvent.pointerDown(svg, { pointerId, button: 0, clientX: x, clientY: y })
      fireEvent.pointerUp(svg, { pointerId, button: 0, clientX: x, clientY: y })
    }

    fireEvent.click(screen.getByRole('button', { name: 'Círculo' }))
    expect(screen.getByText('Configuración de herramienta')).toBeTruthy()
    expect(screen.getByLabelText('Radio inicial del círculo')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Radio inicial del círculo'), { target: { value: '15' } })
    fireEvent.change(screen.getByLabelText('Trazo inicial del círculo'), { target: { value: '#ff0000' } })
    fireEvent.change(screen.getByLabelText('Relleno inicial del círculo'), { target: { value: '#00ff00' } })
    placeAt(100, 100, 41)

    const circle = svg.querySelector('circle[data-shape-id]')!
    const circleId = circle.getAttribute('data-shape-id')
    expect(circle.getAttribute('r')).toBe('15')
    expect(circle.getAttribute('stroke')).toBe('#ff0000')
    expect(circle.getAttribute('fill')).toBe('#00ff00')
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    fireEvent.pointerDown(circle, { pointerId: 43, button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerUp(svg, { pointerId: 43, button: 0, clientX: 100, clientY: 100 })
    expect(screen.getByText('Propiedades del objeto')).toBeTruthy()
    expect(screen.getByLabelText('Diámetro de figura')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Diámetro de figura'), { target: { value: '40' } })
    expect(Number(svg.querySelector('circle[data-shape-id]')?.getAttribute('r'))).toBe(20)

    fireEvent.click(screen.getByRole('button', { name: 'Elipse / Óvalo' }))
    expect(screen.getByText('Configuración de herramienta')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Radio X inicial de la elipse'), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText('Radio Y inicial de la elipse'), { target: { value: '6' } })
    placeAt(180, 150, 42)

    let ellipse = svg.querySelector('ellipse[data-shape-id]')!
    expect(ellipse.getAttribute('rx')).toBe('10')
    expect(ellipse.getAttribute('ry')).toBe('6')
    expect(screen.getByLabelText('Radio X')).toBeTruthy()
    expect(screen.getByLabelText('Radio Y')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Ancho de figura'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Alto de figura'), { target: { value: '18' } })
    ellipse = svg.querySelector('ellipse[data-shape-id]')!
    expect(ellipse.getAttribute('rx')).toBe('15')
    expect(ellipse.getAttribute('ry')).toBe('9')
    expect(Number(svg.querySelector(`circle[data-shape-id="${circleId}"]`)?.getAttribute('r'))).toBe(20)

    fireEvent.keyDown(svg, { key: 'z', ctrlKey: true })
    expect(Number(svg.querySelector('ellipse[data-shape-id]')?.getAttribute('ry'))).toBe(6)
    fireEvent.keyDown(svg, { key: 'y', ctrlKey: true })
    expect(Number(svg.querySelector('ellipse[data-shape-id]')?.getAttribute('ry'))).toBe(9)
    fireEvent.change(screen.getByLabelText('Alto de figura'), { target: { value: '30' } })
    expect(svg.querySelector(`circle[data-shape-id="${ellipse.getAttribute('data-shape-id')}"]`)?.getAttribute('r')).toBe('15')
    fireEvent.change(screen.getByLabelText('Alto de figura'), { target: { value: '18' } })
    expect(svg.querySelector(`ellipse[data-shape-id="${ellipse.getAttribute('data-shape-id')}"]`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Elipse / Óvalo' }))
    expect(screen.getByText('Configuración de herramienta')).toBeTruthy()
    expect(Number(svg.querySelector(`circle[data-shape-id="${circleId}"]`)?.getAttribute('r'))).toBe(20)
  })

  it('dibuja un rectángulo por arrastre y permite duplicarlo y eliminar la copia', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Rectángulo' }))
    gesture(svg, [40, 40], [120, 120])
    expect(svg.querySelector('rect[data-shape-id]')).toBeTruthy()
    expect(svg.querySelector('rect[data-shape-id]')?.getAttribute('width')).toBe('20')
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicar' }))
    expect(svg.querySelectorAll('rect[data-shape-id]:not([data-handle])')).toHaveLength(2)
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Acciones del editor' })).getByRole('button', { name: 'Eliminar' }))
    expect(svg.querySelectorAll('rect[data-shape-id]:not([data-handle])')).toHaveLength(1)
  })

  it('abre Más acciones en portal y ejecuta el ajuste de cuadrícula sin cerrar el menú', () => {
    mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    const menu = screen.getByRole('menu', { name: 'Más acciones' })
    expect(menu.parentElement).toBe(document.body)
    expect(menu.querySelectorAll('[role="menuitem"]')).toHaveLength(8)
    const gridToggle = screen.getByRole('menuitemcheckbox', { name: /Ajuste a cuadrícula/ })
    expect(gridToggle.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(gridToggle)
    expect(screen.getByRole('menuitemcheckbox', { name: /Ajuste a cuadrícula/ }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('menu', { name: 'Más acciones' })).toBe(menu)
  })

  it('expone subtrazados editables y conserva el atributo d original al mover uno', () => {
    const { svg } = mountEditor('M 10 10 H 20')
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    const path = svg.querySelector('[data-path-subpath]')!
    fireEvent.pointerDown(path, { pointerId: 9, button: 0, clientX: 60, clientY: 40 })
    fireEvent.pointerMove(svg, { pointerId: 9, buttons: 1, clientX: 80, clientY: 40 })
    fireEvent.pointerUp(svg, { pointerId: 9, clientX: 80, clientY: 40 })
    expect(svg.querySelector('[data-path-subpath]')?.getAttribute('d')).toBe('M 10 10 H 20')
    expect(svg.querySelector('[data-path-subpath]')?.getAttribute('transform')).toBe('translate(5 0)')
    expect(screen.getByText(/Subtrazado SVG/)).toBeTruthy()
  })

  it('desplaza una línea 0,1 sin cuadrícula y guarda estilo propio de trazo', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Línea' }))
    gesture(svg, [40, 40], [80, 40])
    const line = svg.querySelector('line[data-shape-id]')!
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    fireEvent.change(screen.getByLabelText('Paso de movimiento'), { target: { value: '0.1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Mover derecha' }))
    expect(Number(svg.querySelector('line[data-shape-id]')?.getAttribute('x1'))).toBeCloseTo(10.1)
    fireEvent.change(screen.getByLabelText('Espesor de línea'), { target: { value: '3.4' } })
    fireEvent.change(screen.getByLabelText('Estilo de línea'), { target: { value: 'dashed' } })
    expect(line.getAttribute('stroke-width')).toBe('3.4')
    expect(line.getAttribute('stroke-dasharray')).toBe('6 4')
    expect(screen.getByLabelText('Ajustar a cuadrícula')).toBeTruthy()
  })

  it('mueve una primitiva sin mover la vecina y edita nodos lineales de un subtrazado', () => {
    const { svg, gesture } = mountEditor('M 10 10 L 20 10 M 30 30 L 40 30')
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    const paths = svg.querySelectorAll('[data-path-subpath]')
    gesture(paths[0]!, [60, 40], [80, 40])
    expect(paths[0]?.getAttribute('transform')).toBe('translate(5 0)')
    expect(paths[1]?.getAttribute('transform')).toBe('translate(0 0)')
    const node = svg.querySelector('[data-path-node="1"]')!
    gesture(node, [100, 40], [120, 60])
    expect(svg.querySelector('[data-path-subpath]')?.getAttribute('d')).toBe('M 10 10 L 25 15')
  })

  it('arrastra un segmento lineal dentro de una misma ruta sin mover el segmento vecino', () => {
    const { svg, gesture } = mountEditor('M 10 10 L 20 10 L 30 10')
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    const segments = svg.querySelectorAll('[data-path-segment]')
    gesture(segments[0]!, [60, 40], [60, 60])
    expect(svg.querySelector('[data-path-subpath]')?.getAttribute('d')).toBe('M 10 15 L 20 15 L 30 10')
  })

  it('copia toda la geometría base a otro estado, la pega en sitio y edita la copia sin alterar el origen', () => {
    writeVectorClipboard(null)
    const { svg, gesture } = mountEditor('M 10 10 L 30 10')
    const originalPath = svg.querySelector('[data-path-subpath]')!
    const originalId = originalPath.getAttribute('data-path-subpath')
    fireEvent.keyDown(svg, { key: 'a', ctrlKey: true })
    fireEvent.keyDown(svg, { key: 'c', ctrlKey: true })
    fireEvent.change(screen.getByLabelText('Estado visual de edición'), { target: { value: 'closed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Pegar' }))
    let pasted = document.querySelector('.cs-vector-canvas [data-path-subpath]')!
    expect(pasted.getAttribute('d')).toBe('M 10 10 L 30 10')
    expect(pasted.getAttribute('data-path-subpath')).not.toBe(originalId)
    gesture(pasted, [80, 40], [100, 60])
    expect(document.querySelector('.cs-vector-canvas [data-path-subpath]')?.getAttribute('transform')).toBe('translate(5 5)')
    fireEvent.change(screen.getByLabelText('Estado visual de edición'), { target: { value: 'base' } })
    const basePath = document.querySelector('.cs-vector-canvas [data-path-subpath]')!
    expect(basePath.getAttribute('transform')).toBe('translate(0 0)')
    expect(basePath.getAttribute('d')).toBe('M 10 10 L 30 10')
  })

  it('corta y pega por atajos con deshacer y rehacer sin tocar terminales semánticos', () => {
    writeVectorClipboard(null)
    const { svg } = mountEditor('M 10 10 L 30 10')
    const path = svg.querySelector('[data-path-subpath]')!
    fireEvent.pointerDown(path, { pointerId: 11, button: 0, clientX: 80, clientY: 40 })
    fireEvent.pointerUp(svg, { pointerId: 11, clientX: 80, clientY: 40 })
    fireEvent.keyDown(svg, { key: 'x', ctrlKey: true })
    expect(svg.querySelector('[data-path-subpath]')).toBeNull()
    fireEvent.keyDown(svg, { key: 'v', ctrlKey: true })
    expect(svg.querySelector('[data-path-subpath]')).toBeTruthy()
    fireEvent.keyDown(svg, { key: 'z', ctrlKey: true })
    expect(svg.querySelector('[data-path-subpath]')).toBeNull()
    fireEvent.keyDown(svg, { key: 'y', ctrlKey: true })
    expect(svg.querySelector('[data-path-subpath]')).toBeTruthy()
    expect(svg.querySelectorAll('[data-port-id]')).toHaveLength(0)
  })

  it('agrupa primitivas desde selección múltiple y duplica el grupo conservando estructura vectorial', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Línea' }))
    gesture(svg, [40, 40], [120, 40])
    fireEvent.click(screen.getByRole('button', { name: 'Círculo' }))
    gesture(svg, [100, 100], [140, 140], 3)
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    fireEvent.keyDown(svg, { key: 'a', ctrlKey: true })
    fireEvent.keyDown(svg, { key: 'g', ctrlKey: true })
    expect(svg.querySelectorAll('[data-group-id]')).toHaveLength(2)
    expect(screen.getByText(/Grupo · Grupo 1/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicar' }))
    expect(svg.querySelectorAll('[data-group-id]')).toHaveLength(4)
    expect(svg.querySelectorAll('line[data-shape-id]')).toHaveLength(2)
    expect(svg.querySelectorAll('circle[data-shape-id]')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    expect(screen.getByRole('menuitem', { name: 'Desagrupar' })).toBeTruthy()
  })

  it('dibuja cuadrado y triángulo, convierte y deforma una ruta con vértices, aplica relleno y elimina un lado', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Cuadrado' }))
    gesture(svg, [40, 40], [120, 120])
    fireEvent.click(screen.getByRole('button', { name: 'Editar vértices' }))
    fireEvent.click(screen.getByRole('button', { name: 'Convertir a ruta editable' }))
    let polygon = svg.querySelector('polygon[data-shape-id]')!
    expect(polygon).toBeTruthy()
    expect(svg.querySelectorAll('[data-shape-id][data-handle]')).toHaveLength(4)
    const vertex = svg.querySelector('[data-shape-id][data-handle="2"]')!
    gesture(vertex, [120, 120], [140, 100])
    polygon = svg.querySelector('polygon[data-shape-id]')!
    expect(polygon.getAttribute('points')).not.toContain('30,30')
    fireEvent.change(screen.getByLabelText('Color de relleno'), { target: { value: '#00ff00' } })
    expect(polygon.getAttribute('fill')).toBe('#00ff00')
    const edge = svg.querySelector('[data-primitive-edge="0"]')!
    fireEvent.pointerDown(edge, { pointerId: 60, button: 0, shiftKey: true, clientX: 50, clientY: 40 })
    fireEvent.pointerUp(svg, { pointerId: 60, clientX: 50, clientY: 40 })
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar lado seleccionado' }))
    const openRoute = svg.querySelector('polyline[data-shape-id]')!
    expect(openRoute).toBeTruthy()
    expect(openRoute.getAttribute('points')!.split(' ')).toHaveLength(4)
  })

  it('edita los cuatro vértices de un polígono regular y agrega/elimina vértices con coordenadas y round-trip JSON', () => {
    let savedSymbol: SymbolDefinition | null = null
    const { svg, gesture } = mountEditor('', 'resistor', (patch) => { savedSymbol = structuredClone(patch.symbol) })
    fireEvent.change(screen.getByLabelText('Lados del polígono'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Polígono regular' }))
    gesture(svg, [80, 80], [160, 160])
    const polygon = svg.querySelector('polygon[data-shape-id]')!
    const stableId = polygon.getAttribute('data-shape-id')!
    fireEvent.click(screen.getByRole('button', { name: 'Editar vértices' }))
    fireEvent.click(screen.getByLabelText('Ajustar a cuadrícula'))
    expect(svg.querySelectorAll('[data-vertex-index]')).toHaveLength(4)

    const readVertices = () => (svg.querySelector(`polygon[data-shape-id="${stableId}"]`) ?? svg.querySelector(`polyline[data-shape-id="${stableId}"]`))!.getAttribute('points')!.split(' ').map((point) => point.split(',').map(Number))
    for (let index = 0; index < 4; index += 1) {
      const before = readVertices()
      const handle = svg.querySelector(`[data-shape-id="${stableId}"][data-vertex-index="${index}"]`)!
      const start: [number, number] = [(Number(handle.getAttribute('x')) + 1.8) * 4, (Number(handle.getAttribute('y')) + 1.8) * 4]
      gesture(handle, start, [start[0] + 8, start[1] + 4], 80 + index)
      const after = readVertices()
      expect(after[index]).not.toEqual(before[index])
      for (let other = 0; other < 4; other += 1) if (other !== index) expect(after[other]).toEqual(before[other])
      expect(screen.getByLabelText('Coordenada X del vértice')).toBeTruthy()
      expect(screen.getByLabelText('Coordenada Y del vértice')).toBeTruthy()
    }

    const route = svg.querySelector(`polygon[data-shape-id="${stableId}"]`)!
    expect(route).toBeTruthy()
    expect(screen.queryByLabelText('Número de lados')).toBeNull()
    const xInput = screen.getByLabelText('Coordenada X del vértice') as HTMLInputElement
    const previousX = Number(xInput.value)
    fireEvent.change(xInput, { target: { value: String(previousX + 0.25) } })
    expect(Number((screen.getByLabelText('Coordenada X del vértice') as HTMLInputElement).value)).toBeCloseTo(previousX + 0.25)

    const edge = svg.querySelector(`[data-shape-id="${stableId}"][data-primitive-edge="0"]`)!
    const edgeX = (Number(edge.getAttribute('x1')) + Number(edge.getAttribute('x2'))) * 2
    const edgeY = (Number(edge.getAttribute('y1')) + Number(edge.getAttribute('y2'))) * 2
    fireEvent.pointerDown(edge, { pointerId: 91, button: 0, shiftKey: true, clientX: edgeX, clientY: edgeY })
    fireEvent.pointerUp(svg, { pointerId: 91, button: 0, clientX: edgeX, clientY: edgeY })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar vértice en lado' }))
    expect(svg.querySelectorAll('[data-vertex-index]')).toHaveLength(5)
    expect(screen.queryByLabelText('Número de lados')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar vértice' }))
    expect(svg.querySelectorAll('[data-vertex-index]')).toHaveLength(4)
    expect(savedSymbol).not.toBeNull()
    const roundTrip = JSON.parse(JSON.stringify(savedSymbol)) as SymbolDefinition
    expect(roundTrip.primitives[0]?.id).toBe(stableId)
    expect(roundTrip.primitives[0]?.points).toEqual(readVertices().flat())
  })

  it('selecciona solo un lado con Mayús, lo abre conservando ID, admite nuevos cortes y exporta SVG editable con undo/redo', async () => {
    let savedSymbol: SymbolDefinition | null = null
    const { svg, gesture } = mountEditor('', 'resistor', (patch) => { savedSymbol = structuredClone(patch.symbol) })
    fireEvent.change(screen.getByLabelText('Lados del polígono'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Polígono regular' }))
    gesture(svg, [80, 80], [160, 160])
    const regularPolygon = svg.querySelector('polygon[data-shape-id]')
    if (!regularPolygon) throw new Error('No se creó el polígono de prueba')
    const id = regularPolygon.getAttribute('data-shape-id')!
    const edge = svg.querySelector(`[data-shape-id="${id}"][data-primitive-edge="0"]`)!
    const clientX = (Number(edge.getAttribute('x1')) + Number(edge.getAttribute('x2'))) * 2
    const clientY = (Number(edge.getAttribute('y1')) + Number(edge.getAttribute('y2'))) * 2
    fireEvent.pointerDown(edge, { pointerId: 90, button: 0, clientX, clientY })
    fireEvent.pointerUp(svg, { pointerId: 90, button: 0, clientX, clientY })
    expect(screen.getByText('Propiedades del objeto')).toBeTruthy()
    expect(screen.queryByText('Propiedades del segmento')).toBeNull()
    fireEvent.pointerDown(edge, { pointerId: 92, button: 0, shiftKey: true, clientX, clientY })
    fireEvent.pointerUp(svg, { pointerId: 92, button: 0, clientX, clientY })
    expect(screen.getByText('Propiedades del segmento')).toBeTruthy()
    expect(screen.getByText(/Longitud:/)).toBeTruthy()
    fireEvent.keyDown(svg, { key: 'Delete' })
    let openRoute = svg.querySelector(`polyline[data-shape-id="${id}"]`)
    expect(openRoute).toBeTruthy()
    expect(openRoute?.getAttribute('points')?.split(' ')).toHaveLength(4)
    expect(openRoute?.getAttribute('fill')).toBe('none')
    expect(screen.queryByLabelText('Número de lados')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(svg.querySelector(`polygon[data-shape-id="${id}"]`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer' }))
    openRoute = svg.querySelector(`polyline[data-shape-id="${id}"]`)
    expect(openRoute).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar contorno' }))
    expect(svg.querySelector(`polygon[data-shape-id="${id}"]`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(svg.querySelector(`polyline[data-shape-id="${id}"]`)).toBeTruthy()
    const secondEdge = svg.querySelector(`[data-shape-id="${id}"][data-primitive-edge="1"]`)!
    const secondX = (Number(secondEdge.getAttribute('x1')) + Number(secondEdge.getAttribute('x2'))) * 2
    const secondY = (Number(secondEdge.getAttribute('y1')) + Number(secondEdge.getAttribute('y2'))) * 2
    fireEvent.pointerDown(secondEdge, { pointerId: 93, button: 0, shiftKey: true, clientX: secondX, clientY: secondY })
    fireEvent.pointerUp(svg, { pointerId: 93, button: 0, clientX: secondX, clientY: secondY })
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar lado seleccionado' }))
    expect(svg.querySelectorAll('polyline[data-shape-id]')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(svg.querySelectorAll('polyline[data-shape-id]')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer' }))
    expect(svg.querySelectorAll('polyline[data-shape-id]')).toHaveLength(2)

    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:polygon-free-path')
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Exportar SVG' }))
      const blob = createObjectURL.mock.calls[0]![0]
      const source = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsText(blob) })
      expect(source).toContain('<polyline')
      expect(source).not.toContain('<polygon')
      expect(source).not.toContain('data-primitive-edge')
    } finally {
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate); else Reflect.deleteProperty(URL, 'createObjectURL')
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke); else Reflect.deleteProperty(URL, 'revokeObjectURL')
      click.mockRestore()
    }
    expect(savedSymbol).not.toBeNull()
    const roundTrip = JSON.parse(JSON.stringify(savedSymbol)) as SymbolDefinition
    expect(roundTrip.primitives).toHaveLength(2)
    expect(roundTrip.primitives.every((primitive) => primitive.type === 'polyline' && !primitive.closed)).toBe(true)
  })

  it('resuelve interacción desde coordenadas del lienzo con pointerdown/move/up, selección de vértice y segmento', () => {
    const trace: Array<Record<string, unknown>> = []
    const onTrace = (event: Event) => trace.push((event as CustomEvent<Record<string, unknown>>).detail)
    window.addEventListener('aerocircuit:vector-interaction', onTrace)
    try {
      const { svg, gesture } = mountEditor()
      fireEvent.change(screen.getByLabelText('Lados del polígono'), { target: { value: '4' } })
      fireEvent.click(screen.getByRole('button', { name: 'Polígono regular' }))
      gesture(svg, [80, 80], [160, 160])
      const regular = svg.querySelector('polygon[data-shape-id]')!
      const id = regular.getAttribute('data-shape-id')!
      fireEvent.click(screen.getByLabelText('Ajustar a cuadrícula'))
      const originalObjectPoints = regular.getAttribute('points')!.split(' ').map((point) => point.split(',').map(Number))
      const firstEdge = svg.querySelector(`[data-shape-id="${id}"][data-primitive-edge="0"]`)!
      const objectStartX = (Number(firstEdge.getAttribute('x1')) + Number(firstEdge.getAttribute('x2'))) * 2
      const objectStartY = (Number(firstEdge.getAttribute('y1')) + Number(firstEdge.getAttribute('y2'))) * 2
      fireEvent.pointerDown(firstEdge, { pointerId: 199, button: 0, clientX: objectStartX, clientY: objectStartY })
      expect(svg.getAttribute('data-selection-kind')).toBe('object')
      fireEvent.pointerMove(svg, { pointerId: 199, buttons: 1, clientX: objectStartX + 8, clientY: objectStartY })
      fireEvent.pointerUp(svg, { pointerId: 199, button: 0, clientX: objectStartX + 8, clientY: objectStartY })
      const movedObjectPoints = svg.querySelector(`polygon[data-shape-id="${id}"]`)!.getAttribute('points')!.split(' ').map((point) => point.split(',').map(Number))
      movedObjectPoints.forEach((point, index) => { expect(point[0]).toBeCloseTo(originalObjectPoints[index]![0]! + 2); expect(point[1]).toBeCloseTo(originalObjectPoints[index]![1]!) })
      fireEvent.click(screen.getByRole('button', { name: 'Editar vértices' }))
      expect(svg.querySelectorAll('[data-vertex-index]')).toHaveLength(4)
      expect(svg.querySelectorAll('[data-vertex-marker]')).toHaveLength(4)

      const vertices = () => (svg.querySelector(`polygon[data-shape-id="${id}"]`) ?? svg.querySelector(`polyline[data-shape-id="${id}"]`))!.getAttribute('points')!.split(' ').map((point) => point.split(',').map(Number))
      for (let index = 0; index < 4; index += 1) {
        const before = vertices()
        const [x, y] = before[index]!
        const clientX = x * 4, clientY = y * 4
        fireEvent.pointerDown(svg, { pointerId: 200 + index, button: 0, clientX, clientY })
        expect(svg.getAttribute('data-selection-kind')).toBe('vertex')
        expect(svg.getAttribute('data-selected-vertex-index')).toBe(String(index))
        fireEvent.pointerMove(svg, { pointerId: 200 + index, buttons: 1, clientX: clientX + 9, clientY: clientY + 7 })
        fireEvent.pointerUp(svg, { pointerId: 200 + index, button: 0, clientX: clientX + 9, clientY: clientY + 7 })
        const after = vertices()
        expect(after[index]).not.toEqual(before[index])
        for (let other = 0; other < 4; other += 1) if (other !== index) expect(after[other]).toEqual(before[other])
        expect(screen.getByLabelText('Coordenada X del vértice')).toBeTruthy()
        expect(screen.getByLabelText('Coordenada Y del vértice')).toBeTruthy()
      }

      const polygon = svg.querySelector(`polygon[data-shape-id="${id}"]`)!
      const points = vertices()
      const start = points[0]!, end = points[1]!
      const edgeX = (start[0]! + end[0]!) / 2 * 4, edgeY = (start[1]! + end[1]!) / 2 * 4
      const viewBoxBefore = svg.getAttribute('viewBox')
      fireEvent.pointerDown(svg, { pointerId: 230, button: 0, shiftKey: true, clientX: edgeX, clientY: edgeY })
      fireEvent.pointerUp(svg, { pointerId: 230, button: 0, shiftKey: true, clientX: edgeX, clientY: edgeY })
      expect(svg.getAttribute('data-selection-kind')).toBe('segment')
      expect(svg.getAttribute('data-selected-object-id')).toBe(id)
      expect(svg.getAttribute('data-selected-segment-index')).toBe('0')
      expect(screen.getByText('Propiedades del segmento')).toBeTruthy()
      expect(svg.getAttribute('viewBox')).toBe(viewBoxBefore)
      fireEvent.keyDown(svg, { key: 'Delete' })
      const openRoute = svg.querySelector(`polyline[data-shape-id="${id}"]`)
      expect(openRoute).toBeTruthy()
      expect(openRoute?.getAttribute('fill')).toBe('none')
      expect(openRoute?.getAttribute('points')?.split(' ')).toHaveLength(4)
      expect(trace.some((entry) => entry.phase === 'pointerdown' && entry.target === 'svg' && entry.shiftKey === true)).toBe(true)
      expect(trace.some((entry) => entry.phase === 'selection' && entry.operation === 'select-vertex' && entry.vertexIndex === 0)).toBe(true)
      expect(trace.some((entry) => entry.phase === 'pointermove' && entry.operation === 'move-vertex')).toBe(true)
      expect(trace.some((entry) => entry.phase === 'selection' && entry.operation === 'select-segment' && entry.segmentIndex === 0)).toBe(true)
      expect(trace.some((entry) => entry.phase === 'operation' && entry.operation === 'commit-vertex-position')).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
      expect(svg.querySelector(`polygon[data-shape-id="${id}"]`)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Rehacer' }))
      expect(svg.querySelector(`polyline[data-shape-id="${id}"]`)).toBeTruthy()
      expect(polygon.getAttribute('data-shape-id')).toBe(id)
    } finally {
      window.removeEventListener('aerocircuit:vector-interaction', onTrace)
    }
  })

  it('crea un polígono rellenable y una curva Bézier editable como primitiva vectorial persistible', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Polígono regular' }))
    gesture(svg, [80, 80], [160, 160])
    expect(svg.querySelector('polygon[data-shape-id]')?.getAttribute('points')?.split(' ')).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: 'Curva Bézier' }))
    gesture(svg, [80, 180], [160, 220], 61)
    const curve = svg.querySelector('polyline[data-shape-id]')
    expect(curve).toBeTruthy()
    expect(curve?.getAttribute('points')?.split(' ').length).toBeGreaterThan(10)
  })

  it('exporta SVG vectorial sin rejilla, terminales ni controles de edición', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:vector-test')
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    try {
      const { svg, gesture } = mountEditor()
      fireEvent.click(screen.getByRole('button', { name: 'Cuadrado' }))
      gesture(svg, [40, 40], [120, 120])
      fireEvent.click(screen.getByRole('button', { name: '＋ Terminal' }))
      gesture(svg, [80, 160], [80, 160], 71)
      fireEvent.click(screen.getByRole('button', { name: 'Exportar SVG' }))
      expect(createObjectURL).toHaveBeenCalledOnce()
      expect(click).toHaveBeenCalledOnce()
      const blob = createObjectURL.mock.calls[0]![0]
      const source = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsText(blob) })
      expect(source).toContain('<rect')
      expect(source).not.toContain('data-port-id')
      expect(source).not.toContain('data-canvas-grid')
    } finally {
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate); else Reflect.deleteProperty(URL, 'createObjectURL')
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke); else Reflect.deleteProperty(URL, 'revokeObjectURL')
      click.mockRestore()
    }
  })

  it('Etapa A: crea polígono desde galería y edita lados, dimensiones y propiedades contextuales de línea', () => {
    const { svg, gesture } = mountEditor()
    expect(screen.getByRole('complementary', { name: 'Biblioteca de formas' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Lados del polígono'), { target: { value: '5' } })
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperties(drop, { clientX: { value: 160 }, clientY: { value: 160 }, dataTransfer: { value: { getData: () => 'polygon' } } })
    fireEvent(svg, drop)
    expect(svg.querySelector('polygon[data-shape-id]')?.getAttribute('points')?.split(' ')).toHaveLength(5)
    expect(screen.getByText('Propiedades del objeto')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Ancho de figura'), { target: { value: '40' } })
    expect(Number(svg.querySelector('polygon[data-shape-id]')?.getAttribute('points')?.split(' ')[0]?.split(',')[0])).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText('Número de lados'), { target: { value: '7' } })
    expect(svg.querySelector('polygon[data-shape-id]')?.getAttribute('points')?.split(' ')).toHaveLength(7)
    fireEvent.change(screen.getByLabelText('Rotación del polígono'), { target: { value: '30' } })
    expect(svg.querySelector('polygon[data-shape-id]')?.getAttribute('transform')).toContain('rotate(30')
    fireEvent.change(screen.getByLabelText('Color de relleno'), { target: { value: '#00ff00' } })
    expect((screen.getByLabelText('Color de relleno') as HTMLInputElement).value).toBe('#00ff00')

    fireEvent.click(screen.getByRole('button', { name: 'Línea' }))
    gesture(svg, [40, 220], [160, 220], 88)
    const line = svg.querySelector('line[data-shape-id]')!
    fireEvent.change(screen.getByLabelText('Marcador final'), { target: { value: 'arrow' } })
    fireEvent.change(screen.getByLabelText('Estilo de línea'), { target: { value: 'dashed' } })
    fireEvent.change(screen.getByLabelText('Longitud del segmento'), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText('Separación del trazo'), { target: { value: '2' } })
    expect(line.getAttribute('marker-end')).toMatch(/^url\(#/)
    expect(line.getAttribute('stroke-dasharray')).toBe('9 2')
    expect(screen.getByLabelText('Marcador inicial')).toBeTruthy()
  })

  it('B1: convierte círculo a elipse con proporción desbloqueada y elimina/restaura con deshacer', () => {
    const { svg, gesture } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Círculo' }))
    gesture(svg, [80, 80], [160, 160])
    const original = svg.querySelector('circle[data-shape-id]')!
    const stableId = original.getAttribute('data-shape-id')
    expect(screen.getByLabelText('Mantener proporción del círculo')).toBeTruthy()
    expect(screen.getByLabelText('Diámetro de figura')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Mantener proporción del círculo'))
    fireEvent.change(screen.getByLabelText('Ancho de figura'), { target: { value: '24' } })
    fireEvent.change(screen.getByLabelText('Alto de figura'), { target: { value: '12' } })
    const ellipse = svg.querySelector('ellipse[data-shape-id]')!
    expect(ellipse.getAttribute('data-shape-id')).toBe(stableId)
    expect(ellipse.getAttribute('rx')).toBe('12')
    expect(ellipse.getAttribute('ry')).toBe('6')
    fireEvent.change(screen.getByLabelText('Color de línea'), { target: { value: '#ff0000' } })
    fireEvent.change(screen.getByLabelText('Espesor de línea'), { target: { value: '3.2' } })
    expect((screen.getByLabelText('Color de línea') as HTMLInputElement).value).toBe('#ff0000')
    expect((screen.getByLabelText('Espesor de línea') as HTMLInputElement).value).toBe('3.2')
    expect(svg.querySelector('ellipse[data-shape-id]')?.getAttribute('stroke')).toBe('#ff0000')
    expect(svg.querySelector('ellipse[data-shape-id]')?.getAttribute('filter')).toContain('drop-shadow')
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Acciones del editor' })).getByRole('button', { name: 'Eliminar' }))
    expect(svg.querySelector('[data-shape-id]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(svg.querySelector('ellipse[data-shape-id]')?.getAttribute('data-shape-id')).toBe(stableId)
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    fireEvent.pointerDown(svg.querySelector('ellipse[data-shape-id]')!, { pointerId: 93, button: 0, clientX: 128, clientY: 104 })
    fireEvent.pointerUp(svg, { pointerId: 93, button: 0, clientX: 128, clientY: 104 })
    fireEvent.keyDown(svg, { key: 'Delete' })
    expect(svg.querySelector('[data-shape-id]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(svg.querySelector('ellipse[data-shape-id]')?.getAttribute('data-shape-id')).toBe(stableId)
  })

  it('construye una polilínea con varios clics y finaliza con Enter', () => {
    const { svg } = mountEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Polilínea' }))
    for (const [index, [x, y]] of [[40, 40], [80, 60], [120, 40]] .entries()) {
      fireEvent.pointerDown(svg, { pointerId: 80 + index, button: 0, clientX: x, clientY: y })
      fireEvent.pointerUp(svg, { pointerId: 80 + index, button: 0, clientX: x, clientY: y })
    }
    fireEvent.keyDown(svg, { key: 'Enter' })
    expect(svg.querySelector('polyline[data-shape-id]')?.getAttribute('points')?.split(' ')).toHaveLength(3)
  })

  it('selecciona círculo SVG cerrado por inclusión y por intersección del área', () => {
    const circlePath = 'M 28 40 A 17 17 0 1 1 27.99 40'
    expect(svgPathBounds(circlePath)).toBeTruthy()
    expect(boundsIntersect(svgPathBounds(circlePath)!, { x: 10, y: 42.5, width: 15, height: 7.5 })).toBe(true)
    const { svg } = mountEditor(`M 14 40 H 28 M 62 40 H 76 ${circlePath} M 39 34 H 51 M 45 28 V 40 M 39 49 H 51`)
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    fireEvent.pointerDown(svg, { pointerId: 21, button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(svg, { pointerId: 21, buttons: 1, clientX: 360, clientY: 320 })
    fireEvent.pointerUp(svg, { pointerId: 21, button: 0, clientX: 360, clientY: 320 })
    expect(svg.querySelectorAll('[data-path-subpath]')).toHaveLength(6)
    expect([...svg.querySelectorAll('[data-path-subpath]')].every((item) => item.getAttribute('filter')?.includes('drop-shadow'))).toBe(true)
    expect(screen.getByText(/6 objeto\(s\) seleccionado\(s\)/)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Modo de selección por área'), { target: { value: 'intersect' } })
    fireEvent.pointerDown(svg, { pointerId: 22, button: 0, clientX: 40, clientY: 170 })
    fireEvent.pointerMove(svg, { pointerId: 22, buttons: 1, clientX: 100, clientY: 200 })
    fireEvent.pointerUp(svg, { pointerId: 22, button: 0, clientX: 100, clientY: 200 })
    expect(screen.getByText(/Área: intersección/)).toBeTruthy()
    expect([...svg.querySelectorAll('[data-path-subpath]')].some((item) => item.getAttribute('filter')?.includes('drop-shadow'))).toBe(true)
  })

  it('edita colectivamente la geometría original de la Fuente DC, agrupa, mueve, escala y desagrupa sin perder trazos', () => {
    const dcRecord = DEFAULT_CATALOG.components.find((item) => item.id === 'generic.dc-source')!
    const masterSnapshot = JSON.stringify(dcRecord)
    const dcPath = currentRevision(dcRecord).symbol.path
    const { svg, gesture } = mountEditor(dcPath, 'generic.dc-source')
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar / mover' }))
    gesture(svg, [0, 0], [360, 320])
    let paths = [...svg.querySelectorAll('[data-path-subpath]')]
    expect(paths).toHaveLength(6)
    expect(paths.every((item) => item.getAttribute('filter')?.includes('drop-shadow'))).toBe(true)

    fireEvent.change(screen.getByLabelText('Color de línea'), { target: { value: '#0000ff' } })
    gesture(svg, [0, 0], [0, 0], 31)
    paths = [...svg.querySelectorAll('[data-path-subpath]')]
    expect(paths.every((item) => item.getAttribute('stroke') === '#0000ff')).toBe(true)

    fireEvent.keyDown(svg, { key: 'a', ctrlKey: true })
    fireEvent.change(screen.getByLabelText('Espesor de línea'), { target: { value: '3' } })
    gesture(svg, [0, 0], [0, 0], 32)
    paths = [...svg.querySelectorAll('[data-path-subpath]')]
    expect(paths.every((item) => item.getAttribute('stroke-width') === '3')).toBe(true)

    fireEvent.keyDown(svg, { key: 'a', ctrlKey: true })
    fireEvent.keyDown(svg, { key: 'g', ctrlKey: true })
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    expect(screen.getByRole('menuitem', { name: 'Desagrupar' })).toBeTruthy()
    expect((screen.getByRole('menuitem', { name: 'Desagrupar' }) as HTMLButtonElement).disabled).toBe(false)
    paths = [...svg.querySelectorAll('[data-path-subpath]')]
    expect(paths).toHaveLength(6)
    gesture(paths[0]!, [80, 160], [100, 180], 33)
    expect((screen.getByRole('menuitem', { name: 'Desagrupar' }) as HTMLButtonElement).disabled).toBe(false)
    expect([...svg.querySelectorAll('[data-group-id]')].some((item) => item.getAttribute('transform')?.includes('translate(5 5)'))).toBe(true)

    const width = Number((screen.getByLabelText('Ancho del grupo') as HTMLInputElement).value)
    fireEvent.change(screen.getByLabelText('Ancho del grupo'), { target: { value: String(width / 2) } })
    expect((screen.getByRole('menuitem', { name: 'Desagrupar' }) as HTMLButtonElement).disabled).toBe(false)
    expect([...svg.querySelectorAll('[data-group-id]')].some((item) => item.getAttribute('transform')?.includes('scale(0.5 0.5)'))).toBe(true)
    fireEvent.change(screen.getByLabelText('Color de línea'), { target: { value: '#0000ff' } })
    expect((screen.getByRole('menuitem', { name: 'Desagrupar' }) as HTMLButtonElement).disabled).toBe(false)
    expect([...svg.querySelectorAll('[data-group-id]')].some((item) => item.getAttribute('transform')?.includes('scale(0.5 0.5)'))).toBe(true)
    expect([...svg.querySelectorAll('[data-path-subpath]')].every((item) => item.getAttribute('stroke') === '#0000ff' && item.getAttribute('stroke-width') === '3')).toBe(true)

    expect((screen.getByRole('menuitem', { name: 'Desagrupar' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Desagrupar' }))
    expect(svg.querySelectorAll('[data-path-subpath]')).toHaveLength(6)
    expect(svg.querySelectorAll('[data-group-id]')).toHaveLength(0)
    gesture(svg, [0, 0], [0, 0], 35)
    const ungroupedPaths = [...svg.querySelectorAll('[data-path-subpath]')]
    expect(ungroupedPaths.every((item) => item.getAttribute('transform')?.startsWith('matrix(')), JSON.stringify(ungroupedPaths.map((item) => item.getAttribute('transform')))).toBe(true)
    expect(ungroupedPaths.every((item) => item.getAttribute('stroke') === '#0000ff')).toBe(true)
    expect(ungroupedPaths.every((item) => item.getAttribute('stroke-width') === '3')).toBe(true)
    expect(svg.querySelectorAll('[data-port-id]')).toHaveLength(0)
    expect(JSON.stringify(dcRecord)).toBe(masterSnapshot)
  })
})
