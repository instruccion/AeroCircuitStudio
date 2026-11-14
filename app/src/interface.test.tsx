import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { CATALOG_STORAGE_KEY } from './component-catalog/catalog'

afterEach(() => { cleanup(); localStorage.clear() })

describe('AeroCircuit Studio — Interfaz Profesional Visio-Style', () => {
  it('renderiza la barra superior profesional con título y pestañas Visio', () => {
    render(<App />)
    expect(screen.getByText('AeroCircuit Studio')).toBeTruthy()
    expect(screen.getAllByText(/Proyecto: DEMO/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Archivo').length).toBeGreaterThan(0)
    expect(screen.getByText('Inicio')).toBeTruthy()
    expect(screen.getByText('Insertar', { selector: '.ribbon-tab' })).toBeTruthy()
    expect(screen.getByText('Biblioteca', { selector: '.ribbon-tab' })).toBeTruthy()
    expect(screen.getByText('Herramientas', { selector: '.ribbon-tab' })).toBeTruthy()
    expect(screen.getByText('Simulación')).toBeTruthy()
    expect(screen.getByText('Ver')).toBeTruthy()
    expect(screen.getByText('Ayuda')).toBeTruthy()
  })

  it('muestra la cinta de herramientas agrupada con estados y controles Visio', () => {
    render(<App />)
    expect(screen.getByText('Portapapeles')).toBeTruthy()
    expect(screen.getByText('Organizar')).toBeTruthy()
    expect(screen.getByText('Transformar')).toBeTruthy()
    expect(screen.getByText('Mostrar')).toBeTruthy()
    expect(screen.getByText('Cuadrícula')).toBeTruthy()
    expect(screen.getByText('Ajustar a cuadrícula')).toBeTruthy()
  })

  it('expone configuración visual de conexiones sin escribir en el catálogo maestro', () => {
    const catalogBefore = localStorage.getItem(CATALOG_STORAGE_KEY)
    render(<App />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Animación visual de cables/ }))
    fireEvent.change(screen.getByLabelText('Color de animación'), { target: { value: '#ff0000' } })
    fireEvent.change(screen.getByRole('slider', { name: 'Velocidad de animación' }), { target: { value: '2.2' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Estado visual de conexión' }), { target: { value: 'indeterminate' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Dirección de animación' }), { target: { value: 'reverse' } })
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBe(catalogBefore)
    expect((screen.getByRole('checkbox', { name: /Animación visual de cables/ }) as HTMLInputElement).checked).toBe(true)
  })

  it('dispone del panel izquierdo con pestañas Biblioteca, Navegador y Proyecto', () => {
    render(<App />)
    expect(screen.getAllByRole('button', { name: 'Biblioteca' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Navegador' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Proyecto' })).toBeTruthy()
  })

  it('muestra el árbol ATA clasificado por niveles y galería de símbolos', () => {
    render(<App />)
    expect(screen.getAllByText(/ATA 24/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Nivel 1/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Nivel 2/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Nivel 3/).length).toBeGreaterThan(0)
  })

  it('dispone de pestañas de hojas técnicas independientes para diferentes niveles', () => {
    render(<App />)
    expect(screen.getAllByText(/Hoja 1/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Hoja 2/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Hoja 3/).length).toBeGreaterThan(0)
  })

  it('contiene inspector lateral derecho y panel inferior de mensajes/validación', () => {
    render(<App />)
    expect(screen.getByText('Propiedades')).toBeTruthy()
    expect(screen.getByText('Sin componente seleccionado')).toBeTruthy()
    expect(screen.queryByText('1000 VA')).toBeNull()
    expect(screen.getAllByText('DEMO — NO VALIDADO PARA MANTENIMIENTO').length).toBeGreaterThan(0)
    expect(screen.getByText('Información')).toBeTruthy()
    expect(screen.getByText(/Mensajes \(0\)/)).toBeTruthy()
    expect(screen.getByText(/Validación \(0\)/)).toBeTruthy()
    expect(screen.getByText(/Referencias \(0\)/)).toBeTruthy()
  })

  it('crea un proyecto vacío e inserta un símbolo desde la biblioteca maestra', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo' }))
    expect(screen.getAllByText('Proyecto nuevo vacío creado').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByText('Resistencia genérica'))
    expect(screen.getAllByText('Resistencia genérica insertado en lienzo').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Navegador' }))
    expect(screen.getByText('Navegador de Componentes')).toBeTruthy()
    expect(screen.getByText('1 elementos en la hoja activa.')).toBeTruthy()
  })

  it('cambia de hoja sin perder los elementos de la hoja anterior', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo' }))
    fireEvent.click(screen.getByText('Resistencia genérica'))
    fireEvent.click(screen.getByTitle('Nueva Hoja Técnica'))
    fireEvent.click(screen.getByRole('button', { name: 'Navegador' }))
    expect(screen.getByText('0 elementos en la hoja activa.')).toBeTruthy()
    fireEvent.click(screen.getByText('Hoja 1'))
    expect(screen.getByText('1 elementos en la hoja activa.')).toBeTruthy()
  })

  it('opera un SPST desde Interacción sin habilitar cambios de hoja o diseño', async () => {
    const { container } = render(<App />)
    fireEvent.click(screen.getByText('Interruptor SPST genérico'))
    fireEvent.click(screen.getByRole('button', { name: 'Navegador' }))
    expect(screen.getByText('1 elementos en la hoja activa.')).toBeTruthy()
    fireEvent.click(container.querySelector('.left-panel li')!)
    fireEvent.click(screen.getByRole('button', { name: 'Interacción' }))
    expect(await screen.findByText(/Estado operativo:/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cambiar estado' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar estado' }))
    expect(container.querySelector('.interaction-state-card')?.textContent).toMatch(/Estado operativo:\s*Cerrado/)
    expect(screen.getByText('Eventos registrados: 1')).toBeTruthy()
    expect(container.querySelector('.add-sheet-tab-btn')?.hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('textbox', { name: 'Etiqueta de instancia' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText(/no hay cálculo físico/i)).toBeTruthy()
  })

  it('presiona y libera el pulsador de prueba y registra las dos acciones', async () => {
    const { container } = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Por categoría' }))
    fireEvent.click(screen.getByText('Pulsador'))
    fireEvent.click(screen.getByText('Pulsador momentáneo genérico (DEMO)'))
    fireEvent.click(screen.getByRole('button', { name: 'Navegador' }))
    fireEvent.click(container.querySelector('.left-panel li')!)
    fireEvent.click(screen.getByRole('button', { name: 'Interacción' }))
    expect(await screen.findByText('Liberado')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Presionar' }))
    expect(container.querySelector('.interaction-state-card')?.textContent).toMatch(/Estado operativo:\s*Presionado/)
    fireEvent.click(screen.getByRole('button', { name: 'Liberar' }))
    expect(container.querySelector('.interaction-state-card')?.textContent).toMatch(/Estado operativo:\s*Liberado/)
    expect(screen.getByText('Eventos registrados: 2')).toBeTruthy()
  })
})
