import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import FloatingActionsMenu from './FloatingActionsMenu'
import { computeFloatingMenuPosition } from './floating-menu-position'

describe('menú flotante Más acciones', () => {
  afterEach(cleanup)

  it('portaliza el menú fuera de un toolbar con overflow y lo abre con foco de teclado', () => {
    render(<div className="cs-canvas-panel"><div className="cs-tools" role="toolbar" style={{ overflow: 'auto', maxHeight: 112 }}><FloatingActionsMenu><button role="menuitem">Acción de prueba</button></FloatingActionsMenu></div><div className="cs-drawing-area"><svg aria-label="Lienzo SVG" /></div></div>)

    const trigger = screen.getByRole('button', { name: 'Más acciones' })
    fireEvent.click(trigger)

    const menu = screen.getByRole('menu', { name: 'Más acciones' })
    expect(menu.parentElement).toBe(document.body)
    expect(menu.closest('[role="toolbar"]')).toBeNull()
    expect(menu.closest('.cs-drawing-area')).toBeNull()
    expect(getComputedStyle(menu).position).toBe('fixed')
    expect(Number(getComputedStyle(menu).zIndex)).toBeGreaterThan(0)
    expect(menu.contains(document.activeElement)).toBe(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })

  it('ejecuta un comando y cierra el menú restaurando el foco al disparador', () => {
    const command = vi.fn()
    render(<FloatingActionsMenu><button role="menuitem" onClick={command}>Comando no destructivo</button></FloatingActionsMenu>)
    const trigger = screen.getByRole('button', { name: 'Más acciones' })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Comando no destructivo' }))
    expect(command).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('cierra mediante Escape y al pulsar fuera; Escape devuelve el foco', () => {
    render(<><FloatingActionsMenu><button role="menuitem">Acción</button></FloatingActionsMenu><button>Exterior</button></>)
    const trigger = screen.getByRole('button', { name: 'Más acciones' })
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)

    fireEvent.click(trigger)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Exterior' }))
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('navega por los comandos con flechas, Home y End', () => {
    render(<FloatingActionsMenu><button role="menuitem">Primero</button><button role="menuitem">Segundo</button><button role="menuitem">Tercero</button></FloatingActionsMenu>)
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    const first = screen.getByRole('menuitem', { name: 'Primero' })
    const second = screen.getByRole('menuitem', { name: 'Segundo' })
    const third = screen.getByRole('menuitem', { name: 'Tercero' })
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(second)
    fireEvent.keyDown(second, { key: 'End' })
    expect(document.activeElement).toBe(third)
    fireEvent.keyDown(third, { key: 'Home' })
    expect(document.activeElement).toBe(first)
  })

  it('se reubica arriba y al borde visible si no hay espacio inferior o lateral', () => {
    const position = computeFloatingMenuPosition(
      { left: 270, right: 310, top: 680, bottom: 710 },
      { width: 288, height: 360 },
      { width: 320, height: 720 },
    )
    expect(position.left).toBe(24)
    expect(position.top).toBe(315)
    expect(position.top + Math.min(360, position.maxHeight)).toBeLessThanOrEqual(712)

    const narrow = computeFloatingMenuPosition(
      { left: 10, right: 40, top: 5, bottom: 25 },
      { width: 288, height: 900 },
      { width: 240, height: 300 },
    )
    expect(narrow.left).toBe(8)
    expect(narrow.width).toBe(224)
    expect(narrow.top).toBeGreaterThanOrEqual(8)
    expect(narrow.maxHeight).toBe(284)
  })

  it('recalcula la posición cuando cambia el viewport', () => {
    const originalWidth = window.innerWidth
    const originalHeight = window.innerHeight
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 600 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    render(<FloatingActionsMenu><button role="menuitem">Acción</button></FloatingActionsMenu>)
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    const trigger = screen.getByRole('button', { name: 'Más acciones' })
    const menu = screen.getByRole('menu')
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({ x: 500, y: 710, left: 500, right: 540, top: 710, bottom: 740, width: 40, height: 30, toJSON: () => ({}) })
    vi.spyOn(menu, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, right: 288, top: 0, bottom: 220, width: 288, height: 220, toJSON: () => ({}) })
    fireEvent.resize(window)
    expect(menu.style.top).toBe('485px')
    expect(menu.style.left).toBe('304px')

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalHeight })
  })
})
