import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { CATALOG_STORAGE_KEY, DEFAULT_CATALOG, localComponentRepository } from './component-catalog/catalog'
import { createLibraryCategory, DEFAULT_LIBRARY_REGISTRY, localLibraryRepository } from './component-catalog/libraries'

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

  it('navega las bibliotecas persistidas, aplica membresías y busca globalmente sin filtros ATA/nivel', () => {
    const catalog = structuredClone(DEFAULT_CATALOG)
    const sensor = catalog.components.find((record) => record.id === 'generic.pressure-sensor')!
    const currentRevision = sensor.revisions.find((item) => item.revisionId === sensor.currentRevisionId)!
    currentRevision.symbolVariants = [{ ...structuredClone(currentRevision.symbol), level: 2, variantId: `${currentRevision.revisionId}:L2` }]
    localComponentRepository.save(catalog)
    const withSensorRoot = createLibraryCategory(structuredClone(DEFAULT_LIBRARY_REGISTRY), {
      libraryId: 'library-hydraulic', parentId: null, name: 'Sensores',
    })
    const sensorRootId = withSensorRoot.categories.at(-1)!.id
    const withSensorCategory = createLibraryCategory(withSensorRoot, {
      libraryId: 'library-hydraulic', parentId: sensorRootId, name: 'Sensores de presión',
    })
    const sensorCategoryId = withSensorCategory.categories.at(-1)!.id
    const sensorCategory = { ...withSensorCategory, memberships: [{ symbolDefinitionId: 'generic.pressure-sensor', libraryId: 'library-hydraulic', categoryId: sensorCategoryId }] }
    localLibraryRepository.save({ ...withSensorCategory, memberships: [] })
    const catalogJsonBeforeNavigation = localStorage.getItem(CATALOG_STORAGE_KEY)
    const { container } = render(<App />)

    expect(screen.queryByText(/Por ATA/)).toBeNull()
    expect(screen.queryByText(/ATA 24 –/)).toBeNull()
    expect(screen.getByRole('button', { name: /Todos los símbolos/ }).textContent).toContain('12')
    expect(screen.getByRole('button', { name: /Sin clasificar/ }).textContent).toContain('12')
    for (const name of ['Eléctrica', 'Electrónica', 'Lógica', 'Neumática', 'Hidráulica', 'Mecánica']) {
      expect(container.querySelector('.cad-library-tree')?.textContent).toContain(name)
    }

    fireEvent.click(screen.getByRole('button', { name: 'Expandir biblioteca Hidráulica' }))
    fireEvent.click(screen.getByRole('button', { name: 'Expandir Sensores' }))
    act(() => localLibraryRepository.save(sensorCategory, new Set(catalog.components.map((record) => record.id))))
    expect(screen.getByRole('button', { name: /Sin clasificar/ }).textContent).toContain('11')
    fireEvent.click(screen.getByRole('button', { name: /Sensores de presión/ }))
    expect(screen.getByText('Hidráulica / Sensores / Sensores de presión')).toBeTruthy()
    expect(container.querySelectorAll('.symbol-grid-card')).toHaveLength(2)
    expect(container.querySelector('[title*="representación Nivel 2"]')).toBeTruthy()
    expect(container.querySelector('[title*="representación Nivel 3"]')).toBeTruthy()

    fireEvent.click(screen.getByText('Hoja 1 (Nivel 1)'))
    fireEvent.click(container.querySelector<HTMLElement>('.symbol-grid-card[title*="representación Nivel 2"]')!)
    fireEvent.click(screen.getByRole('button', { name: 'Navegador' }))
    expect(screen.getByText('1 elementos en la hoja activa.')).toBeTruthy()
    fireEvent.click(container.querySelector('.left-panel li')!)
    expect(screen.getAllByText('2').length).toBeGreaterThan(0)
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBe(catalogJsonBeforeNavigation)
    expect(localLibraryRepository.load().memberships).toEqual(sensorCategory.memberships)

    fireEvent.click(container.querySelectorAll<HTMLButtonElement>('.panel-tab-btn')[0]!)
    fireEvent.change(screen.getByPlaceholderText('Buscar símbolos...'), { target: { value: 'generic.dc-source' } })
    expect(screen.getByText('Búsqueda global: generic.dc-source')).toBeTruthy()
    expect(screen.getByText('Fuente DC genérica')).toBeTruthy()
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBe(catalogJsonBeforeNavigation)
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
    fireEvent.change(screen.getByPlaceholderText('Buscar símbolos...'), { target: { value: 'Pulsador' } })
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
