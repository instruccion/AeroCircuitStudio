import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.setConfig({ testTimeout: 25000 })
import ComponentStudio from './ComponentStudio'
import { CATALOG_STORAGE_KEY, currentRevision, DEFAULT_CATALOG, localComponentRepository } from './component-catalog/catalog'
import { LIBRARY_REGISTRY_STORAGE_KEY } from './component-catalog/libraries'
import { COMPONENT_LAB_STORAGE_KEY } from './component-lab/lab'
import { createEmptyTechnicalLibrarySnapshot } from './component-catalog/file-library-repository'
import { createTestFileRepositorySession } from './component-catalog/test-file-repository'

async function renderStudio(existingSession?: ReturnType<typeof createTestFileRepositorySession>) {
  const session = existingSession ?? createTestFileRepositorySession()
  if (!existingSession) {
    await session.repository.chooseFolder()
    const initial = await session.repository.initializeCleanTechnicalLibrary()
    const snapshot = createEmptyTechnicalLibrarySnapshot()
    await session.repository.save({ ...snapshot, catalog: structuredClone(DEFAULT_CATALOG) }, initial.generationId)
    expect((await session.reopen().reconnect()).state).toBe('ready')
  }
  const view = render(<ComponentStudio onBack={() => undefined} repositoryFactory={() => session.repository}/>)
  await waitFor(() => expect(screen.getByText('Repositorio físico conectado')).toBeTruthy(), { timeout: 15000 })
  return { ...session, ...view }
}

async function saveStudio(repository: ReturnType<typeof createTestFileRepositorySession>['repository']) {
  const priorNotice = document.querySelector('.cs-notice')?.textContent
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(document.querySelector('.cs-notice')?.textContent).not.toBe(priorNotice))
  expect(screen.getByText(/Biblioteca guardada en archivos/)).toBeTruthy()
  await repository.reconnect()
  return repository.load()
}

beforeEach(() => { localStorage.clear(); vi.stubGlobal('showDirectoryPicker', async () => { throw new Error('El picker debe abrirse por acción manual.') }) })
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

describe('Estudio de Componentes', () => {
  it('crea y renombra bibliotecas, conserva el ID y restaura catálogo y registro al reabrir', async () => {
    const session = await renderStudio()
    expect(screen.getByText('12 componentes')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Todos los símbolos/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Sin clasificar/ }).textContent).toContain('12')
    expect(document.querySelector('.cs-library-select')?.textContent).toContain('Eléctrica')

    fireEvent.click(screen.getByRole('button', { name: '＋ Nueva biblioteca' }))
    fireEvent.change(screen.getByLabelText('Nombre de biblioteca'), { target: { value: 'Biblioteca de Ensayo' } })
    fireEvent.change(screen.getByLabelText(/Descripción de biblioteca/), { target: { value: 'Prueba de persistencia' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar biblioteca' }))

    const initial = (await saveStudio(session.repository)).snapshot.registry
    const created = initial.libraries.find((item) => item.name === 'Biblioteca de Ensayo')!
    expect(created.description).toBe('Prueba de persistencia')
    expect([...document.querySelectorAll('.cs-library-select')].some((item) => item.textContent?.includes('Biblioteca de Ensayo'))).toBe(true)
    expect(screen.getByText(/No hay símbolos asociados/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Renombrar biblioteca' }))
    expect(screen.getByText(`ID estable: ${created.id}`)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Nombre de biblioteca'), { target: { value: 'Ensayo Eléctrico' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar biblioteca' }))
    expect((await saveStudio(session.repository)).snapshot.registry.libraries.find((item) => item.name === 'Ensayo Eléctrico')?.id).toBe(created.id)
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBeNull()

    session.unmount()
    const reopenedSession = { repository: session.reopen(), reopen: session.reopen }
    await renderStudio(reopenedSession)
    fireEvent.click(screen.getByRole('button', { name: /Todos los símbolos/ }))
    expect([...document.querySelectorAll('.cs-library-select')].some((item) => item.textContent?.includes('Ensayo Eléctrico'))).toBe(true)
    expect(document.querySelectorAll('.cs-list button')).toHaveLength(12)
  })

  it('no sobrescribe ni permite guardar sobre un registro de bibliotecas inválido', async () => {
    const raw = '{"schemaVersion":999,"userData":"keep"}'
    localStorage.setItem(LIBRARY_REGISTRY_STORAGE_KEY, raw)
    const session = createTestFileRepositorySession()
    render(<ComponentStudio onBack={() => undefined} repositoryFactory={() => session.repository}/>)

    expect(screen.getByRole('status').textContent).toContain('no compatible')
    expect((screen.getByRole('button', { name: '＋ Nueva biblioteca' }) as HTMLButtonElement).disabled).toBe(true)
    expect(localStorage.getItem(LIBRARY_REGISTRY_STORAGE_KEY)).toBe(raw)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(setItem).not.toHaveBeenCalled()
    expect(localStorage.getItem(LIBRARY_REGISTRY_STORAGE_KEY)).toBe(raw)
  })

  it('navega a una categoría vacía, muestra la ruta y conserva el componente seleccionado fuera del filtro', async () => {
    await renderStudio()
    fireEvent.click(screen.getAllByText('Categorías (12)')[0]!)
    const category = screen.getByRole('button', { name: /Interruptores\s*0/ })
    fireEvent.click(category)

    expect(category.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByLabelText('Ruta de navegación').textContent).toContain('Eléctrica / Interruptores')
    expect(screen.getByText('No hay símbolos asociados a la categoría «Interruptores».')).toBeTruthy()
    expect(screen.getByText(/se conserva en el inspector, pero no pertenece/)).toBeTruthy()
    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(0)
    expect(document.querySelector('.cs-inspector-heading strong')?.textContent).toBe('Fuente DC genérica')

    fireEvent.click(screen.getByRole('button', { name: /Todos los símbolos/ }))
    expect(screen.queryByLabelText('Ruta de navegación')).toBeNull()
    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(12)
  })

  it('filtra por membresía de categoría y mantiene la búsqueda dentro del filtro', async () => {
    const electricalLibraryId = 'library-electrical'
    const switchesCategoryId = `${electricalLibraryId}:1`
    const relayCategoryId = `${electricalLibraryId}:2`
    const session = await renderStudio()
    const loaded = await session.repository.load()
    await session.repository.save({ ...loaded.snapshot, registry: { ...loaded.snapshot.registry, memberships: [
      { symbolDefinitionId: 'generic.dc-source', libraryId: electricalLibraryId, categoryId: switchesCategoryId },
      { symbolDefinitionId: 'resistor', libraryId: electricalLibraryId, categoryId: relayCategoryId },
    ] } }, loaded.manifest.generationId)
    session.unmount()
    const reopenedSession = { repository: session.reopen(), reopen: session.reopen }
    await renderStudio(reopenedSession)
    fireEvent.click(screen.getAllByText('Categorías (12)')[0]!)
    fireEvent.click(screen.getByRole('button', { name: /Interruptores\s*1/ }))

    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(1)
    expect(document.querySelector('.cs-list .cs-list-symbol')?.textContent).toContain('Fuente DC genérica')
    expect(screen.queryByRole('button', { name: /Resistencia genérica/ })).toBeNull()
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre, código, dominio…'), { target: { value: 'Resistencia' } })
    expect(screen.getByText('No hay resultados para esta búsqueda en «Interruptores».')).toBeTruthy()
    expect(screen.getByLabelText('Ruta de navegación').textContent).toContain('Eléctrica / Interruptores')
  })

  it('asocia un símbolo existente desde una categoría, persiste, retira solo la membresía y conserva la definición maestra', async () => {
    const catalogBefore = localComponentRepository.load()
    const sourceBefore = catalogBefore.components.find((item) => item.id === 'generic.spst-switch') ?? catalogBefore.components.find((item) => currentRevision(item).code === 'SPST-SWITCH')!
    const sourceSnapshot = structuredClone(sourceBefore)
    const session = await renderStudio()
    fireEvent.click(screen.getAllByText('Categorías (12)')[0]!)
    fireEvent.click(screen.getByRole('button', { name: /Interruptores\s*0/ }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Asociar símbolo' }))
    expect(screen.getByRole('dialog', { name: 'Asociar símbolos existentes' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Buscar por nombre o código'), { target: { value: 'SPST-SWITCH' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /SPST-SWITCH/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar asociación' }))

    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /SPST-SWITCH/ })).toBeTruthy()
    expect((await saveStudio(session.repository)).snapshot.registry.memberships).toContainEqual({ symbolDefinitionId: sourceSnapshot.id, libraryId: 'library-electrical', categoryId: 'library-electrical:1' })
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBeNull()
    expect(localComponentRepository.load().components.find((item) => item.id === sourceSnapshot.id)).toEqual(sourceSnapshot)

    session.unmount()
    await renderStudio({ repository: session.reopen(), reopen: session.reopen })
    fireEvent.click(screen.getAllByText('Categorías (12)')[0]!)
    fireEvent.click(screen.getByRole('button', { name: /Interruptores\s*1/ }))
    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Retirar Interruptor SPST genérico de Interruptores' }))
    expect(screen.getByText('No hay símbolos asociados a la categoría «Interruptores».')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Todos los símbolos/ }))
    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(12)
    const afterRemoval = await saveStudio(session.reopen())
    expect(afterRemoval.snapshot.catalog.components).toEqual(catalogBefore.components)
    expect(afterRemoval.snapshot.registry.memberships).toEqual([])
  })

  it('permite iniciar la misma asociación desde Ubicación en bibliotecas de la ficha', async () => {
    const session = await renderStudio()
    fireEvent.click(screen.getByRole('button', { name: /SPST-SWITCH/ }))
    expect(screen.getByLabelText('Ubicación en bibliotecas')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '＋ Asociar a biblioteca' }))
    expect(screen.getByRole('dialog', { name: 'Asociar símbolos existentes' })).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: /SPST-SWITCH/ }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByLabelText('Biblioteca de destino')).toBeTruthy()
    expect(screen.getByLabelText('Categoría de destino')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect((await session.repository.load()).snapshot.registry.memberships).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: '＋ Asociar a biblioteca' }))
    fireEvent.change(screen.getByLabelText('Categoría de destino'), { target: { value: 'library-electrical:1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar asociación' }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Asociar a biblioteca' }))
    fireEvent.change(screen.getByLabelText('Categoría de destino'), { target: { value: 'library-electrical:2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar asociación' }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Asociar a biblioteca' }))
    fireEvent.change(screen.getByLabelText('Biblioteca de destino'), { target: { value: 'library-electronic' } })
    fireEvent.change(screen.getByLabelText('Categoría de destino'), { target: { value: 'library-electronic:2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar asociación' }))
    const memberships = (await saveStudio(session.repository)).snapshot.registry.memberships
    expect(memberships).toHaveLength(3)
    expect(new Set(memberships.map((membership) => membership.symbolDefinitionId))).toEqual(new Set(['spst-switch']))
    expect(memberships.map((membership) => membership.categoryId)).toEqual(['library-electrical:1', 'library-electrical:2', 'library-electronic:2'])
    expect(Array.from(document.querySelectorAll('.cs-location-row span')).map((node) => node.textContent)).toEqual([
      'Eléctrica / Interruptores', 'Eléctrica / Relés', 'Electrónica / Resistencias',
    ])
  })

  it('crea y renombra categorías y subcategorías en la interfaz, persiste la jerarquía y conserva asociaciones y catálogo', async () => {
    const catalogBefore = localComponentRepository.load()
    const existingMembership = { symbolDefinitionId: 'spst-switch', libraryId: 'library-electrical', categoryId: 'library-electrical:1' }
    const session = await renderStudio()
    const starting = await session.repository.load()
    await session.repository.save({ ...starting.snapshot, registry: { ...starting.snapshot.registry, memberships: [existingMembership] } }, starting.manifest.generationId)
    session.unmount()
    await renderStudio({ repository: session.reopen(), reopen: session.reopen })

    fireEvent.click(document.querySelector('.cs-library-tree-item details summary')!)
    fireEvent.click(screen.getByRole('button', { name: 'Nueva categoría en Eléctrica' }))
    fireEvent.change(screen.getByLabelText('Nombre de categoría'), { target: { value: 'Generadores especiales' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar categoría' }))
    const newRoot = (await saveStudio(session.reopen())).snapshot.registry.categories.find((item) => item.name === 'Generadores especiales')!
    expect(newRoot.parentId).toBeNull()
    expect(document.querySelector('.cs-category-select')?.textContent).toContain('Interruptores')
    expect([...document.querySelectorAll('.cs-category-select')].some((item) => item.textContent?.includes('Generadores especiales'))).toBe(true)

    const generators = [...document.querySelectorAll<HTMLButtonElement>('.cs-category-select')].find((item) => item.textContent?.startsWith('Generadores') && !item.textContent.includes('especiales'))!
    const generatorsId = (await session.repository.load()).snapshot.registry.categories.find((item) => item.name === 'Generadores')!.id
    fireEvent.click(generators)
    fireEvent.click(screen.getByRole('button', { name: 'Nueva subcategoría de Generadores' }))
    fireEvent.change(screen.getByLabelText('Nombre de categoría'), { target: { value: 'Generadores AC' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar categoría' }))
    const child = (await saveStudio(session.reopen())).snapshot.registry.categories.find((item) => item.name === 'Generadores AC')!
    expect(child.parentId).toBe(generatorsId)
    expect(document.querySelector('.cs-category-children')?.textContent).toContain('Generadores AC')

    fireEvent.click(screen.getByRole('button', { name: 'Renombrar categoría' }))
    expect(screen.getByText(`ID estable: ${child.id}`)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Nombre de categoría'), { target: { value: 'Generadores de corriente alterna' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar categoría' }))
    const saved = await saveStudio(session.reopen())
    expect(saved.snapshot.registry.categories.find((item) => item.id === child.id)).toMatchObject({ id: child.id, parentId: child.parentId, name: 'Generadores de corriente alterna' })
    expect(saved.snapshot.registry.memberships).toEqual([existingMembership])
    expect(localComponentRepository.load().components).toEqual(catalogBefore.components)
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBeNull()

    session.unmount()
    const reopenedSession = { repository: session.reopen(), reopen: session.reopen }
    await renderStudio(reopenedSession)
    fireEvent.click(screen.getByText(/Categorías \(14\)/))
    const generatorToggle = screen.queryByRole('button', { name: 'Expandir Generadores' }) ?? screen.getByRole('button', { name: 'Contraer Generadores' })
    if (generatorToggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(generatorToggle)
    const persistedChild = [...document.querySelectorAll<HTMLButtonElement>('.cs-category-select')].find((item) => item.textContent?.startsWith('Generadores de corriente alterna'))!
    expect(persistedChild).toBeTruthy()
    fireEvent.click(persistedChild)
    expect(screen.getByLabelText('Ruta de navegación').textContent).toContain('Eléctrica / Generadores / Generadores de corriente alterna')
    fireEvent.click(screen.getByRole('button', { name: 'Contraer Generadores' }))
    expect([...document.querySelectorAll('.cs-category-select')].some((item) => item.textContent?.includes('Generadores de corriente alterna'))).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Expandir Generadores' }))
    expect([...document.querySelectorAll('.cs-category-select')].some((item) => item.textContent?.includes('Generadores de corriente alterna'))).toBe(true)
    const persisted = await reopenedSession.repository.load()
    expect(persisted.snapshot.registry.categories.find((item) => item.id === newRoot.id)?.id).toBe(newRoot.id)
    expect(persisted.snapshot.registry.memberships).toEqual([existingMembership])
  })

  it('presenta el catálogo genérico y permite crear una definición en borrador', async () => {
    await renderStudio()
    expect(screen.getByText('12 componentes')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Nuevo componente/ }))
    expect(screen.getByDisplayValue('Componente nuevo')).toBeTruthy()
    expect(screen.getByDisplayValue(/^CUSTOM-/)).toBeTruthy()
  })

  it('expone las secciones técnicas y el diseñador como pestaña principal', async () => {
    await renderStudio()
    for (const tab of ['Identificación', 'Símbolo', 'Terminales', 'Características', 'Estados y posiciones', 'Comportamiento', 'Fallas', 'Validación']) {
      expect(screen.getByRole('button', { name: tab })).toBeTruthy()
    }
  })

  it('coloca un terminal identificado sobre la geometría local', async () => {
    await renderStudio()
    fireEvent.click(screen.getByRole('button', { name: /Nuevo componente/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Terminales' }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Terminal' }))
    const canvas = document.querySelector('.cs-vector-canvas')!
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 25, clientY: 25 })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 25, clientY: 25 })
    expect(screen.getByDisplayValue('P1')).toBeTruthy()
  })

  it('permite seleccionar P1 y P2 con Ctrl y Mayús sin cambiar sus coordenadas', async () => {
    await renderStudio()
    fireEvent.click(screen.getByRole('button', { name: /Válvula neumática genérica/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Símbolo' }))
    const canvas = document.querySelector<SVGSVGElement>('.cs-vector-canvas')!
    const p1 = canvas.querySelector<SVGGElement>('[data-port-id="p1"]')!
    const p2 = canvas.querySelector<SVGGElement>('[data-port-id="p2"]')!
    const clickPort = (port: SVGGElement, modifiers: { ctrlKey?: boolean; shiftKey?: boolean } = {}) => {
      fireEvent.pointerDown(port, { pointerId: 1, button: 0, clientX: 25, clientY: 25, ...modifiers })
      fireEvent.pointerUp(port, { pointerId: 1, button: 0, clientX: 25, clientY: 25, ...modifiers })
    }

    clickPort(p1)
    clickPort(p2, { ctrlKey: true })
    expect(canvas.getAttribute('data-selected-port-ids')).toBe('p1,p2')
    expect(screen.getByText('2 terminales seleccionados')).toBeTruthy()
    expect(screen.getByText('X 0 · Y 40')).toBeTruthy()
    expect(screen.getByText('X 90 · Y 40')).toBeTruthy()

    clickPort(p1, { ctrlKey: true })
    expect(canvas.getAttribute('data-selected-port-ids')).toBe('p2')
    clickPort(p1, { shiftKey: true })
    expect(canvas.getAttribute('data-selected-port-ids')).toBe('p1,p2')
  })

  it('crea una revisión nueva sin mutar la versión anterior', async () => {
    await renderStudio()
    fireEvent.click(screen.getByRole('button', { name: 'Nueva revisión' }))
    expect(screen.getByText('Revisión actual · 0.2.0')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Validación' }))
    expect(screen.getByText('v0.1.0')).toBeTruthy()
    expect(screen.getByText('v0.2.0')).toBeTruthy()
  })

  it('guarda una variante de Nivel 1 separada del símbolo técnico Nivel 3', async () => {
    const session = await renderStudio()
    fireEvent.click(screen.getByRole('button', { name: /Nuevo componente/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Símbolo' }))
    fireEvent.change(screen.getByLabelText('Nivel de representación'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar variante de Nivel 1' }))
    const savedSnapshot = await saveStudio(session.repository)
    const saved = savedSnapshot.snapshot.catalog.components.find((item) => item.id.startsWith('custom-'))
    expect(saved).toBeDefined()
    expect(currentRevision(saved!).symbolVariants?.map((item) => item.level)).toContain(1)
    expect(screen.getByText(/Biblioteca guardada en archivos/)).toBeTruthy()
    expect(localStorage.getItem('aerocircuit.component-studio.db03-pending.v1')).toBeNull()
  })

  it('registra un ensayo en almacenamiento aislado sin modificar el catálogo maestro', async () => {
    await renderStudio()
    const catalogBefore = localStorage.getItem(CATALOG_STORAGE_KEY)
    fireEvent.click(screen.getByRole('button', { name: 'Probar en laboratorio' }))
    fireEvent.click(screen.getByRole('button', { name: /Crear ensayo desde/ }))
    expect(screen.getByText(/Snapshot independiente del catálogo/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '＋ Instancia de ensayo' }))
    const ports = document.querySelectorAll('[data-lab-port]')
    expect(ports.length).toBeGreaterThanOrEqual(4)
    fireEvent.click(ports[0]!)
    fireEvent.click(ports[2]!)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar ensayo' }))
    expect(localStorage.getItem(COMPONENT_LAB_STORAGE_KEY)).toContain('lab-wire-')
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBe(catalogBefore)
  })

  it('configura posiciones discretas/intermedias, geometría independiente y transiciones en ambos sentidos', async () => {
    const session = await renderStudio()
    const semanticPortIds = currentRevision(localComponentRepository.load().components.find((item) => item.id === 'generic.dc-source')!).ports.map((port) => port.id)
    fireEvent.click(screen.getByRole('button', { name: 'Nueva revisión' }))
    fireEvent.click(screen.getByRole('button', { name: 'Estados y posiciones' }))
    fireEvent.change(screen.getByLabelText('Naturaleza funcional'), { target: { value: 'active' } })
    fireEvent.change(screen.getByLabelText('Nombre de nueva posición'), { target: { value: 'Reposo' } })
    fireEvent.click(screen.getByRole('button', { name: '＋ Añadir posición' }))
    const firstId = (screen.getByLabelText('Estado visual de edición') as HTMLSelectElement).value
    fireEvent.click(screen.getByRole('button', { name: 'Copiar geometría desde…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar copia' }))
    fireEvent.change(screen.getByLabelText('Nombre de nueva posición'), { target: { value: 'Modulando' } })
    fireEvent.change(screen.getByLabelText('Clase de nueva posición'), { target: { value: 'intermediate' } })
    fireEvent.click(screen.getByRole('button', { name: '＋ Añadir posición' }))
    const secondId = (screen.getByLabelText('Estado visual de edición') as HTMLSelectElement).value
    fireEvent.change(screen.getByLabelText('Nombre de nueva posición'), { target: { value: 'Accionado' } })
    fireEvent.click(screen.getByRole('button', { name: '＋ Añadir posición' }))
    const thirdId = (screen.getByLabelText('Estado visual de edición') as HTMLSelectElement).value
    fireEvent.change(screen.getByLabelText('Nombre de copia de representación'), { target: { value: 'Accionado copia' } })
    fireEvent.click(screen.getByRole('button', { name: 'Duplicar estado desde esta geometría' }))
    const duplicateId = (screen.getByLabelText('Estado visual de edición') as HTMLSelectElement).value
    fireEvent.change(screen.getByLabelText('Desde posición'), { target: { value: firstId } })
    fireEvent.change(screen.getByLabelText('Hasta posición'), { target: { value: secondId } })
    fireEvent.click(screen.getByRole('button', { name: '＋ Añadir transición' }))
    fireEvent.change(screen.getByLabelText('Desde posición'), { target: { value: secondId } })
    fireEvent.change(screen.getByLabelText('Hasta posición'), { target: { value: firstId } })
    fireEvent.click(screen.getByRole('button', { name: '＋ Añadir transición' }))
    const savedSnapshot = await saveStudio(session.repository)
    const saved = savedSnapshot.snapshot.catalog.components.find((item) => item.id === 'generic.dc-source')!
    const model = currentRevision(saved).behavior.operationalModel!
    expect(model.functionalNature).toBe('active')
    expect(model.positions.map((position) => position.id)).toEqual([firstId, secondId, thirdId, duplicateId])
    expect(model.positions.find((position) => position.id === secondId)?.kind).toBe('intermediate')
    expect(model.positions.filter((position) => position.initial)).toHaveLength(1)
    expect(model.transitions.map((transition) => [transition.fromPositionId, transition.toPositionId])).toEqual([[firstId, secondId], [secondId, firstId]])
    expect(currentRevision(saved).stateVariants?.map((variant) => variant.stateId)).toEqual([firstId, duplicateId])
    expect(currentRevision(saved).ports.map((port) => port.id)).toEqual(semanticPortIds)
  })

  it('hace visible el flujo de estados, comandos y eliminación confirmada', async () => {
    await renderStudio()
    fireEvent.click(screen.getByRole('button', { name: 'Estados y posiciones' }))
    fireEvent.change(screen.getByLabelText('Nombre de nueva posición'), { target: { value: 'Abierto' } })
    fireEvent.click(screen.getByRole('button', { name: '＋ Añadir posición' }))
    const openId = (screen.getByLabelText('Estado visual de edición') as HTMLSelectElement).value
    fireEvent.change(screen.getByLabelText('Nombre de copia de representación'), { target: { value: 'Cerrado' } })
    fireEvent.click(screen.getByRole('button', { name: 'Duplicar estado desde esta geometría' }))
    const closedId = (screen.getByLabelText('Estado visual de edición') as HTMLSelectElement).value
    fireEvent.change(screen.getByLabelText('Desde posición'), { target: { value: openId } })
    fireEvent.change(screen.getByLabelText('Hasta posición'), { target: { value: closedId } })
    fireEvent.change(screen.getByLabelText('Comando de transición'), { target: { value: 'orden de prueba' } })
    fireEvent.click(screen.getByRole('button', { name: '＋ Añadir transición' }))
    expect(screen.getByText(/comando: orden de prueba/)).toBeTruthy()
    const deleteButton = screen.getAllByRole('button', { name: 'Eliminar posición…' })[0]!
    fireEvent.click(deleteButton)
    expect(screen.getByRole('button', { name: 'Confirmar eliminación' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByLabelText('Etiqueta Abierto')).toBeTruthy()
  })

  it('requiere responsable y evidencia, luego completa aprobación interna', async () => {
    const session = await renderStudio()
    fireEvent.click(screen.getByRole('button', { name: 'Nueva revisión' }))
    fireEvent.click(screen.getByRole('button', { name: 'Validación' }))
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar ensayo' }))
    expect(screen.getByText('Indique el responsable de esta etapa.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Responsable de revisión'), { target: { value: 'Revisor de prueba' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar ensayo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Registrar revisión' }))
    expect(screen.getByText('Agregue al menos una evidencia de revisión.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Evidencia de revisión'), { target: { value: 'Evidencia de prueba local' } })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar revisión' }))
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar para biblioteca' }))
    expect(screen.getByText('Aprobación interna para biblioteca registrada con evidencia.')).toBeTruthy()
    expect(screen.getByText('Estado: approved_for_library')).toBeTruthy()
    const saved = await saveStudio(session.repository)
    expect(currentRevision(saved.snapshot.catalog.components.find((item) => item.id === 'generic.dc-source')!).reviewWorkflow?.externalApproval).toBe('none')
  })

  it('muestra las ocho bibliotecas y sus categorías con catálogo vacío y permite crear un componente', async () => {
    const session = createTestFileRepositorySession()
    await session.repository.chooseFolder()
    await session.repository.initializeCleanTechnicalLibrary()
    render(<ComponentStudio onBack={() => undefined} repositoryFactory={() => session.repository} />)
    await waitFor(() => {
      expect(screen.getByText('Catálogo vacío · crea un componente para iniciar')).toBeTruthy()
    })
    expect(screen.getByText('Sin componente seleccionado')).toBeTruthy()
    expect(screen.getByText('0 componentes')).toBeTruthy()
    for (const libraryName of [
      'Eléctrica',
      'Electrónica',
      'Hidráulica',
      'Neumática',
      'Mecánica',
      'Instrumentación y sensores',
      'Cableado e interconexión',
      'Electromecánica',
    ]) {
      expect(screen.getByRole('button', { name: new RegExp(`^▸${libraryName}`) })).toBeTruthy()
    }
    const electricalItem = screen.getByRole('button', { name: /^▸Eléctrica/ }).closest('.cs-library-tree-item')!
    const summary = electricalItem.querySelector('summary')!
    fireEvent.click(summary)
    expect(electricalItem.querySelectorAll('.cs-category-select').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: '＋ Nuevo componente' }))
    await waitFor(() => {
      expect(document.querySelector('.cs-vector-canvas')).toBeTruthy()
    })
    expect(screen.getByText('1 componentes')).toBeTruthy()
  })

  it('selecciona el signo + de Fuente DC genérica por recuadro (Inclusión e Intersección), agrupa, edita trazo en lote y deshace atómicamente', async () => {
    await renderStudio()
    const canvas = document.querySelector<SVGSVGElement>('.cs-vector-canvas')!
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 90, bottom: 80, width: 90, height: 80, toJSON: () => ({}),
    })

    // Marquee Inclusión sobre el signo + (M 39 34 H 51 y M 45 28 V 40) + click sintético tras pointerup
    fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, clientX: 35, clientY: 25 })
    fireEvent.pointerMove(canvas, { pointerId: 1, button: 0, clientX: 55, clientY: 43 })
    fireEvent.pointerUp(canvas, { pointerId: 1, button: 0, clientX: 55, clientY: 43 })
    fireEvent.click(canvas, { clientX: 55, clientY: 43 })

    expect(screen.getByText('Trazo de la selección (2)')).toBeTruthy()
    expect(screen.getByText('2 objetos seleccionados')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Agrupar (Ctrl+G)' })).toBeTruthy()

    // Arrastre conjunto desde el recuadro común
    const selectionBox = document.querySelector<SVGRectElement>('[data-selection-box="true"]')!
    expect(selectionBox).toBeTruthy()
    fireEvent.pointerDown(selectionBox, { pointerId: 3, button: 0, clientX: 45, clientY: 34 })
    fireEvent.pointerMove(canvas, { pointerId: 3, button: 0, clientX: 50, clientY: 39 })
    fireEvent.pointerUp(canvas, { pointerId: 3, button: 0, clientX: 50, clientY: 39 })

    // Escalado conjunto desde el handle de esquina inferior derecha
    const resizeHandle = document.querySelector<SVGRectElement>('[data-selection-handle="3"]')!
    expect(resizeHandle).toBeTruthy()
    fireEvent.pointerDown(resizeHandle, { pointerId: 4, button: 0, clientX: 56, clientY: 45 })
    fireEvent.pointerMove(canvas, { pointerId: 4, button: 0, clientX: 62, clientY: 51 })
    fireEvent.pointerUp(canvas, { pointerId: 4, button: 0, clientX: 62, clientY: 51 })

    // Deshacer atómico del escalado en 1 paso
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))

    // Shift + marquee cubriendo las 2 líneas del + y la línea del - (3 objetos) + click posterior
    fireEvent.pointerDown(canvas, { pointerId: 2, button: 0, clientX: 35, clientY: 25, shiftKey: true })
    fireEvent.pointerMove(canvas, { pointerId: 2, button: 0, clientX: 55, clientY: 52, shiftKey: true })
    fireEvent.pointerUp(canvas, { pointerId: 2, button: 0, clientX: 55, clientY: 52, shiftKey: true })
    fireEvent.click(canvas, { clientX: 55, clientY: 52, shiftKey: true })

    expect(screen.getByText('Trazo de la selección (3)')).toBeTruthy()
    expect(screen.getByText('3 objetos seleccionados')).toBeTruthy()

    // Agrupar
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Agrupar' }))
    expect(screen.getByText('1 objeto(s) seleccionado(s) · Área: inclusión completa · ajuste a cuadrícula activo')).toBeTruthy()

    // Edición de trazo en lote
    fireEvent.change(screen.getByLabelText('Espesor de línea'), { target: { value: '3.2' } })
    expect((screen.getByLabelText('Espesor de línea') as HTMLInputElement).value).toBe('3.2')

    // Deshacer atómico
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect((screen.getByLabelText('Espesor de línea') as HTMLInputElement).value).not.toBe('3.2')

    // Rehacer
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer' }))
    expect((screen.getByLabelText('Espesor de línea') as HTMLInputElement).value).toBe('3.2')
  })
})
