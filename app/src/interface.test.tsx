import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

  it('muestra cintas distintas para Inicio, Insertar, Diseño y Herramientas', () => {
    const { container } = render(<App />)
    expect(screen.getByText('Portapapeles')).toBeTruthy()
    expect(screen.getByText('Organizar')).toBeTruthy()
    expect(screen.getByText('Transformar')).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: 'Cuadrícula' })).toBeNull()

    fireEvent.click(container.querySelector<HTMLButtonElement>('.ribbon-tab[aria-pressed="false"]')!)
    expect(screen.getByText('Nuevo')).toBeTruthy()
    expect(screen.getByText('SVG')).toBeTruthy()
    expect(screen.queryByText('Portapapeles')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Insertar' }))
    expect(screen.getByText('Símbolo')).toBeTruthy()
    expect(screen.getByText('Unión explícita')).toBeTruthy()
    expect(container.querySelector('.ribbon-container')?.textContent).not.toContain('Guardar')
    fireEvent.click(screen.getByRole('button', { name: 'Diseño' }))
    expect(screen.getByRole('checkbox', { name: 'Cuadrícula' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Ajustar a cuadrícula' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Tamaño de hoja/ }).hasAttribute('disabled')).toBe(true)
    expect(screen.queryByText('Símbolo')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }))
    expect(screen.getByText(/seleccionar y mover símbolos/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Conductores.*Pendiente/ }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: /Tuberías y ductos.*Pendiente/ }).hasAttribute('disabled')).toBe(true)
    expect(screen.queryByText('Portapapeles')).toBeNull()
  })

  it('Biblioteca abre el árbol administrable y Ver ofrece zoom y paneles', () => {
    const { container } = render(<App />)
    fireEvent.click(container.querySelector<HTMLButtonElement>('.panel-tab-btn:nth-child(3)')!)
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>('.ribbon-tab')[3]!)
    expect([...container.querySelectorAll<HTMLButtonElement>('.ribbon-btn-large')].some((button) => button.textContent?.includes('Todos los'))).toBe(true)
    expect(screen.getByRole('button', { name: /Administrar/ })).toBeTruthy()
    expect(container.querySelector('.cad-library-tree')).toBeTruthy()
    expect(container.querySelector('.ribbon-tab[aria-pressed="true"]')?.textContent).toContain('Biblioteca')
    fireEvent.click([...container.querySelectorAll<HTMLButtonElement>('.ribbon-btn-large')].find((button) => button.textContent?.includes('Buscar'))!)
    expect(document.activeElement).toBe(screen.getByPlaceholderText('Buscar símbolos...'))

    fireEvent.click(screen.getByRole('button', { name: 'Ver' }))
    const zoom = container.querySelector<HTMLSelectElement>('.ribbon-zoom-box select')!
    fireEvent.change(zoom, { target: { value: '75%' } })
    expect(zoom.value).toBe('75%')
    fireEvent.click([...container.querySelectorAll<HTMLButtonElement>('.ribbon-btn-small')].find((button) => button.textContent?.trim() === 'Proyecto')!)
    expect(screen.getByText('Estructura del Proyecto')).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: 'Cuadrícula' })).toBeNull()
  })

  it('Ayuda documenta fuentes y límites sin ofrecer comandos ficticios', () => {
    const { container } = render(<App />)
    fireEvent.click([...container.querySelectorAll<HTMLButtonElement>('.ribbon-tab')].find((button) => button.textContent?.trim() === 'Ayuda')!)
    expect(screen.getByText('Documentación del proyecto')).toBeTruthy()
    expect(screen.getByText(/docs\/ARQUITECTURA\.md/)).toBeTruthy()
    expect(screen.getByText(/Simulación física, diagnóstico automático/)).toBeTruthy()
    expect(container.querySelector('.ribbon-container')?.querySelectorAll('button:not(:disabled)')).toHaveLength(0)
  })

  it('expone configuración visual de conexiones sin escribir en el catálogo maestro', () => {
    const catalogBefore = localStorage.getItem(CATALOG_STORAGE_KEY)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Animación visual de conexiones/ }))
    fireEvent.change(screen.getByLabelText('Color de animación'), { target: { value: '#ff0000' } })
    fireEvent.change(screen.getByRole('slider', { name: 'Velocidad de animación' }), { target: { value: '2.2' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Estado visual de conexión' }), { target: { value: 'indeterminate' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Dirección de animación' }), { target: { value: 'reverse' } })
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBe(catalogBefore)
    expect((screen.getByRole('checkbox', { name: /Animación visual de conexiones/ }) as HTMLInputElement).checked).toBe(true)
  })

  it('mantiene selección y elementos al visitar pestañas y cambiar cuadrícula', () => {
    const { container } = render(<App />)
    fireEvent.click(screen.getByText('Resistencia genérica'))
    expect(screen.getByRole('textbox', { name: 'Etiqueta de instancia' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Diseño' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cuadrícula' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }))
    fireEvent.click([...container.querySelectorAll<HTMLButtonElement>('.ribbon-btn-small')].find((button) => button.textContent?.trim() === 'Navegador')!)
    expect(screen.getByText('1 elementos en la hoja activa.')).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Etiqueta de instancia' })).toBeTruthy()
    expect(container.querySelector('.ribbon-tab[aria-pressed="true"]')?.textContent).toBe('Ver')
  })

  it('conserva el guardado y la apertura JSON desde Archivo', async () => {
    const { container } = render(<App />)
    fireEvent.click(screen.getByText('Resistencia genérica'))
    const createDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
    const revokeDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
    const blobs: Blob[] = []
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((blob: Blob) => { blobs.push(blob); return 'blob:aerocircuit-test' }) })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    try {
      fireEvent.click([...container.querySelectorAll<HTMLButtonElement>('.ribbon-tab')].find((button) => button.textContent?.trim().startsWith('Archivo'))!)
      fireEvent.click([...container.querySelectorAll<HTMLButtonElement>('.ribbon-btn-large')].find((button) => button.textContent?.trim() === 'Guardar')!)
      expect(anchorClick).toHaveBeenCalled()
      expect(blobs).toHaveLength(1)
      const savedProject = await blobs[0]!.text()
      const file = new File([savedProject], 'roundtrip.aerocircuit.json', { type: 'application/json' })
      const input = container.querySelector<HTMLInputElement>('input[type="file"][accept="application/json,.json"]')!
      fireEvent.change(input, { target: { files: [file] } })
      expect(await screen.findByText('Proyecto abierto desde JSON')).toBeTruthy()
      fireEvent.click([...container.querySelectorAll<HTMLButtonElement>('.panel-tab-btn')].find((button) => button.textContent?.trim() === 'Navegador')!)
      expect(screen.getByText('1 elementos en la hoja activa.')).toBeTruthy()
    } finally {
      anchorClick.mockRestore()
      if (createDescriptor) Object.defineProperty(URL, 'createObjectURL', createDescriptor); else Reflect.deleteProperty(URL, 'createObjectURL')
      if (revokeDescriptor) Object.defineProperty(URL, 'revokeObjectURL', revokeDescriptor); else Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
  })

  it('dispone del panel izquierdo con pestañas Biblioteca, Navegador y Proyecto', () => {
    render(<App />)
    expect(screen.getAllByRole('button', { name: 'Biblioteca' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Navegador' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Proyecto' })).toBeTruthy()
  })

  it('mantiene el lienzo CAD montado al abrir la Biblioteca y permite insertar al volver', () => {
    const { container } = render(<App />)
    const canvasHost = container.querySelector('.joint-paper-host')
    expect(canvasHost?.isConnected).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /Estudio de Componentes/ }))
    expect(screen.getByRole('button', { name: '← Editor CAD' })).toBeTruthy()
    expect(canvasHost?.isConnected).toBe(true)
    expect(container.querySelector<HTMLElement>('.studio-visio')?.style.display).toBe('none')

    fireEvent.click(screen.getByRole('button', { name: '← Editor CAD' }))
    expect(container.querySelector<HTMLElement>('.studio-visio')?.style.display).toBe('')
    fireEvent.click(container.querySelector<HTMLElement>('.symbol-grid-card')!)
    expect(screen.getByText(/insertado en lienzo/)).toBeTruthy()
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
    fireEvent.click(screen.getByRole('button', { name: /^Archivo/ }))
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
    fireEvent.click(screen.getByRole('button', { name: /^Archivo/ }))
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

  it('muestra los siete relés aeronáuticos en Eléctrica -> Relés, permite buscarlos e insertarlos en el CAD', async () => {
    const { container } = render(<App />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Biblioteca' })[0]!)
    screen.getByRole('button', { name: /^Eléctrica/ })
    const relaysBtn = Array.from(container.querySelectorAll('.cad-library-tree button')).find((b) => b.textContent?.includes('Relés'))!
    fireEvent.click(relaysBtn)
    for (const name of [
      'Relé SPST aeronáutico',
      'Relé DPST aeronáutico',
      'Relé SPDT aeronáutico',
      'Relé DPDT aeronáutico',
      'Contactor Heavy Duty aeronáutico',
      'Relé electromecánico (X1/X2, A1/A2/A3)',
      'Relé multipolar 4 grupos (X1/X2, A–D)',
    ]) {
      expect(screen.getByText(name)).toBeTruthy()
    }
    fireEvent.change(screen.getByPlaceholderText(/Buscar símbolo/), { target: { value: 'SPDT' } })
    expect(screen.getByText('Relé SPDT aeronáutico')).toBeTruthy()
    fireEvent.click(screen.getByText('Relé SPDT aeronáutico'))
    expect(container.querySelector('.status-bar')?.textContent ?? document.body.textContent).toContain('Relé SPDT aeronáutico')
  })

  it('crea dispositivo compuesto K2 con bobina y tres contactos en distintas hojas y permite navegar entre representaciones', async () => {
    render(<App />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Biblioteca' })[0]!)
    const relaysBtn = Array.from(document.querySelectorAll('.cad-library-tree button')).find((b) => b.textContent?.includes('Relés'))!
    fireEvent.click(relaysBtn)
    fireEvent.click(screen.getByText('Relé multipolar 4 grupos (X1/X2, A–D)'))
    fireEvent.change(screen.getByLabelText('Etiqueta de instancia'), { target: { value: 'K2' } })
    expect(screen.getByLabelText('Dispositivo compuesto')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Contacto A \(A1\/A2\/A3\)/ }))
    fireEvent.click(screen.getByRole('button', { name: /Contacto B \(B1\/B2\/B3\)/ }))
    fireEvent.click(screen.getByText(/Hoja 2/))
    fireEvent.click(screen.getAllByRole('button', { name: 'Biblioteca' })[0]!)
    const relaysBtnSheet2 = Array.from(document.querySelectorAll('.cad-library-tree button')).find((b) => b.textContent?.includes('Relés'))!
    fireEvent.click(relaysBtnSheet2)
    fireEvent.click(screen.getByText('Relé multipolar 4 grupos (X1/X2, A–D)'))
    fireEvent.change(screen.getByLabelText('Etiqueta de instancia'), { target: { value: 'K2' } })
    fireEvent.click(screen.getByRole('button', { name: /Contacto C \(C1\/C2\/C3\)/ }))
    const navBtn = Array.from(document.querySelectorAll('.inspector-accordion button')).find((b) =>
      b.textContent?.includes('Hoja 3'),
    )
    expect(navBtn).toBeTruthy()
    fireEvent.click(navBtn!)
    expect(screen.getByText(/Hoja: 3 de 3/)).toBeTruthy()
  })
})
