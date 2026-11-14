import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ComponentStudio from './ComponentStudio'
import { currentRevision, localComponentRepository } from './component-catalog/catalog'

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); localStorage.clear() })

describe('Estudio de Componentes', () => {
  it('presenta las nueve plantillas y permite crear una definición en borrador', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
    expect(screen.getByText('11 componentes')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Crear componente/ }))
    expect(screen.getByDisplayValue('Componente nuevo')).toBeTruthy()
    expect(screen.getByDisplayValue(/^CUSTOM-/)).toBeTruthy()
  })

  it('expone las siete secciones técnicas de la ficha', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
    for (const tab of ['Identificación', 'Símbolo', 'Terminales', 'Características', 'Comportamiento', 'Fallas', 'Validación']) {
      expect(screen.getByRole('button', { name: tab })).toBeTruthy()
    }
  })

  it('coloca un terminal identificado sobre la geometría local', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
    fireEvent.click(screen.getByRole('button', { name: /Crear componente/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Terminales' }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Terminal' }))
    fireEvent.click(document.querySelector('.cs-symbol-canvas')!, { clientX: 25, clientY: 25 })
    expect(screen.getByDisplayValue('P1')).toBeTruthy()
  })

  it('crea una revisión nueva sin mutar la versión anterior', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
    fireEvent.click(screen.getByRole('button', { name: 'Nueva revisión' }))
    expect(screen.getByText('Revisión actual · 0.2.0')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Validación' }))
    expect(screen.getByText('v0.1.0')).toBeTruthy()
    expect(screen.getByText('v0.2.0')).toBeTruthy()
  })

  it('guarda una variante de Nivel 1 separada del símbolo técnico Nivel 3', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
    fireEvent.click(screen.getByRole('button', { name: /Crear componente/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Símbolo' }))
    fireEvent.change(screen.getByLabelText('Nivel de representación'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar variante de Nivel 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('Catálogo guardado en este navegador')).toBeTruthy()
    const saved = localComponentRepository.load().components.find((item) => item.id.startsWith('custom-'))
    expect(saved).toBeDefined()
    expect(currentRevision(saved!).symbolVariants?.map((item) => item.level)).toContain(1)
  })
})
