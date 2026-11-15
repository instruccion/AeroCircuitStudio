import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { computeFloatingMenuPosition } from './floating-menu-position'
import type { FloatingMenuPosition } from './floating-menu-position'

const focusableSelector = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'

export default function FloatingActionsMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<FloatingMenuPosition | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const id = `component-actions-${useId().replaceAll(':', '')}`

  const close = useCallback((restoreFocus = false) => {
    setOpen(false)
    setPosition(null)
    if (restoreFocus) triggerRef.current?.focus()
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    const trigger = triggerRef.current
    const menu = menuRef.current
    if (!trigger || !menu) return

    const updatePosition = () => {
      const anchor = trigger.getBoundingClientRect()
      const bounds = menu.getBoundingClientRect()
      setPosition(computeFloatingMenuPosition(anchor, {
        width: bounds.width || 288,
        height: bounds.height || menu.scrollHeight || 320,
      }, { width: window.innerWidth, height: window.innerHeight }))
    }
    updatePosition()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updatePosition)
    observer?.observe(trigger)
    observer?.observe(menu)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    const firstItem = menu.querySelector<HTMLElement>(focusableSelector)
    firstItem?.focus()
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node) || menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      close(true)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [close, open])

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      close(true)
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? [])]
    if (!items.length) return
    event.preventDefault()
    const current = items.indexOf(document.activeElement as HTMLElement)
    const index = event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
        : event.key === 'ArrowDown' ? (current + 1 + items.length) % items.length
          : (current - 1 + items.length) % items.length
    items[index]?.focus()
  }

  const onMenuClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target
    if (target instanceof Element && target.closest('[role="menuitem"]')) close(true)
  }

  return <>
    <button
      ref={triggerRef}
      className="cs-actions-trigger"
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? id : undefined}
      onClick={() => { if (open) close(); else { setPosition(null); setOpen(true) } }}
    >Más acciones</button>
    {open && createPortal(
      <div
        ref={menuRef}
        id={id}
        className="cs-actions-popup"
        role="menu"
        aria-label="Más acciones"
        onKeyDown={onMenuKeyDown}
        onClickCapture={onMenuClickCapture}
        style={{ position: 'fixed', zIndex: 30, left: position?.left ?? 0, top: position?.top ?? 0, width: position?.width, maxHeight: position?.maxHeight, visibility: position ? 'visible' : 'hidden' }}
      >{children}</div>,
      document.body,
    )}
  </>
}
