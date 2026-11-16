import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ComponentStudio from './ComponentStudio'
import { CATALOG_STORAGE_KEY, currentRevision, localComponentRepository } from './component-catalog/catalog'
import { DEFAULT_LIBRARY_REGISTRY, LIBRARY_REGISTRY_STORAGE_KEY, localLibraryRepository } from './component-catalog/libraries'
import { COMPONENT_LAB_STORAGE_KEY } from './component-lab/lab'

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); localStorage.clear() })

describe('Estudio de Componentes', () => {
  it('crea y renombra bibliotecas, conserva el ID y restaura catálogo y registro al reabrir', () => {
    const { unmount } = render(<ComponentStudio onBack={() => undefined}/> )
    expect(screen.getByText('12 componentes')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Todos los símbolos/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Sin clasificar/ }).textContent).toContain('12')
    expect(document.querySelector('.cs-library-select')?.textContent).toContain('Eléctrica')

    fireEvent.click(screen.getByRole('button', { name: '＋ Nueva biblioteca' }))
    fireEvent.change(screen.getByLabelText('Nombre de biblioteca'), { target: { value: 'Biblioteca de Ensayo' } })
    fireEvent.change(screen.getByLabelText(/Descripción de biblioteca/), { target: { value: 'Prueba de persistencia' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar biblioteca' }))

    const initial = JSON.parse(localStorage.getItem(LIBRARY_REGISTRY_STORAGE_KEY)!) as { libraries: Array<{ id: string; name: string; description: string | null }> }
    const created = initial.libraries.find((item) => item.name === 'Biblioteca de Ensayo')!
    expect(created.description).toBe('Prueba de persistencia')
    expect([...document.querySelectorAll('.cs-library-select')].some((item) => item.textContent?.includes('Biblioteca de Ensayo'))).toBe(true)
    expect(screen.getByText(/No hay símbolos asociados/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Renombrar biblioteca' }))
    expect(screen.getByText(`ID estable: ${created.id}`)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Nombre de biblioteca'), { target: { value: 'Ensayo Eléctrico' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar biblioteca' }))
    const renamed = JSON.parse(localStorage.getItem(LIBRARY_REGISTRY_STORAGE_KEY)!) as { libraries: Array<{ id: string; name: string }> }
    expect(renamed.libraries.find((item) => item.name === 'Ensayo Eléctrico')?.id).toBe(created.id)
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBeNull()

    unmount()
    render(<ComponentStudio onBack={() => undefined}/> )
    fireEvent.click(screen.getByRole('button', { name: /Todos los símbolos/ }))
    expect([...document.querySelectorAll('.cs-library-select')].some((item) => item.textContent?.includes('Ensayo Eléctrico'))).toBe(true)
    expect(document.querySelectorAll('.cs-list button')).toHaveLength(12)
  })

  it('no sobrescribe ni permite guardar sobre un registro de bibliotecas inválido', () => {
    const raw = '{"schemaVersion":999,"userData":"keep"}'
    localStorage.setItem(LIBRARY_REGISTRY_STORAGE_KEY, raw)
    render(<ComponentStudio onBack={() => undefined}/> )

    expect(screen.getByRole('status').textContent).toContain('no compatible')
    expect((screen.getByRole('button', { name: '＋ Nueva biblioteca' }) as HTMLButtonElement).disabled).toBe(true)
    expect(localStorage.getItem(LIBRARY_REGISTRY_STORAGE_KEY)).toBe(raw)
  })

  it('navega a una categoría vacía, muestra la ruta y conserva el componente seleccionado fuera del filtro', () => {
    render(<ComponentStudio onBack={() => undefined}/> )
    fireEvent.click(screen.getAllByText('Categorías (6)')[0]!)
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

  it('filtra por membresía de categoría y mantiene la búsqueda dentro del filtro', () => {
    const electricalLibraryId = 'library-electrical'
    const switchesCategoryId = `${electricalLibraryId}:1`
    const relayCategoryId = `${electricalLibraryId}:2`
    localLibraryRepository.save({ ...structuredClone(DEFAULT_LIBRARY_REGISTRY), memberships: [
      { symbolDefinitionId: 'generic.dc-source', libraryId: electricalLibraryId, categoryId: switchesCategoryId },
      { symbolDefinitionId: 'resistor', libraryId: electricalLibraryId, categoryId: relayCategoryId },
    ] })
    render(<ComponentStudio onBack={() => undefined}/> )
    fireEvent.click(screen.getAllByText('Categorías (6)')[0]!)
    fireEvent.click(screen.getByRole('button', { name: /Interruptores\s*1/ }))

    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(1)
    expect(document.querySelector('.cs-list .cs-list-symbol')?.textContent).toContain('Fuente DC genérica')
    expect(screen.queryByRole('button', { name: /Resistencia genérica/ })).toBeNull()
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre, código, dominio…'), { target: { value: 'Resistencia' } })
    expect(screen.getByText('No hay resultados para esta búsqueda en «Interruptores».')).toBeTruthy()
    expect(screen.getByLabelText('Ruta de navegación').textContent).toContain('Eléctrica / Interruptores')
  })

  it('asocia un símbolo existente desde una categoría, persiste, retira solo la membresía y conserva la definición maestra', () => {
    const catalogBefore = localComponentRepository.load()
    const sourceBefore = catalogBefore.components.find((item) => item.id === 'generic.spst-switch') ?? catalogBefore.components.find((item) => currentRevision(item).code === 'SPST-SWITCH')!
    const sourceSnapshot = structuredClone(sourceBefore)
    const { unmount } = render(<ComponentStudio onBack={() => undefined}/> )
    fireEvent.click(screen.getAllByText('Categorías (6)')[0]!)
    fireEvent.click(screen.getByRole('button', { name: /Interruptores\s*0/ }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Asociar símbolo' }))
    expect(screen.getByRole('dialog', { name: 'Asociar símbolos existentes' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Buscar por nombre o código'), { target: { value: 'SPST-SWITCH' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /SPST-SWITCH/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar asociación' }))

    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /SPST-SWITCH/ })).toBeTruthy()
    expect(localLibraryRepository.load().memberships).toContainEqual({ symbolDefinitionId: sourceSnapshot.id, libraryId: 'library-electrical', categoryId: 'library-electrical:1' })
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBeNull()
    expect(localComponentRepository.load().components.find((item) => item.id === sourceSnapshot.id)).toEqual(sourceSnapshot)

    unmount()
    render(<ComponentStudio onBack={() => undefined}/> )
    fireEvent.click(screen.getAllByText('Categorías (6)')[0]!)
    fireEvent.click(screen.getByRole('button', { name: /Interruptores\s*1/ }))
    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Retirar Interruptor SPST genérico de Interruptores' }))
    expect(screen.getByText('No hay símbolos asociados a la categoría «Interruptores».')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Todos los símbolos/ }))
    expect(document.querySelectorAll('.cs-list .cs-list-symbol')).toHaveLength(12)
    expect(localComponentRepository.load().components).toEqual(catalogBefore.components)
    expect(localLibraryRepository.load().memberships).toEqual([])
  })

  it('permite iniciar la misma asociación desde Ubicación en bibliotecas de la ficha', () => {
    render(<ComponentStudio onBack={() => undefined}/> )
    fireEvent.click(screen.getByRole('button', { name: /SPST-SWITCH/ }))
    expect(screen.getByLabelText('Ubicación en bibliotecas')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '＋ Asociar a biblioteca' }))
    expect(screen.getByRole('dialog', { name: 'Asociar símbolos existentes' })).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: /SPST-SWITCH/ }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByLabelText('Biblioteca de destino')).toBeTruthy()
    expect(screen.getByLabelText('Categoría de destino')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localLibraryRepository.load().memberships).toEqual([])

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
    const memberships = localLibraryRepository.load().memberships
    expect(memberships).toHaveLength(3)
    expect(new Set(memberships.map((membership) => membership.symbolDefinitionId))).toEqual(new Set(['spst-switch']))
    expect(memberships.map((membership) => membership.categoryId)).toEqual(['library-electrical:1', 'library-electrical:2', 'library-electronic:2'])
    expect(Array.from(document.querySelectorAll('.cs-location-row span')).map((node) => node.textContent)).toEqual([
      'Eléctrica / Interruptores', 'Eléctrica / Relés', 'Electrónica / Resistencias',
    ])
  })

  it('crea y renombra categorías y subcategorías en la interfaz, persiste la jerarquía y conserva asociaciones y catálogo', () => {
    const catalogBefore = localComponentRepository.load()
    const existingMembership = { symbolDefinitionId: 'spst-switch', libraryId: 'library-electrical', categoryId: 'library-electrical:1' }
    localLibraryRepository.save({ ...structuredClone(DEFAULT_LIBRARY_REGISTRY), memberships: [existingMembership] }, new Set(catalogBefore.components.map((item) => item.id)))
    const { unmount } = render(<ComponentStudio onBack={() => undefined}/> )

    fireEvent.click(document.querySelector('.cs-library-tree-item details summary')!)
    fireEvent.click(screen.getByRole('button', { name: 'Nueva categoría en Eléctrica' }))
    fireEvent.change(screen.getByLabelText('Nombre de categoría'), { target: { value: 'Generadores especiales' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar categoría' }))
    const newRoot = localLibraryRepository.load().categories.find((item) => item.name === 'Generadores especiales')!
    expect(newRoot.parentId).toBeNull()
    expect(document.querySelector('.cs-category-select')?.textContent).toContain('Interruptores')
    expect([...document.querySelectorAll('.cs-category-select')].some((item) => item.textContent?.includes('Generadores especiales'))).toBe(true)

    const generators = [...document.querySelectorAll<HTMLButtonElement>('.cs-category-select')].find((item) => item.textContent?.startsWith('Generadores') && !item.textContent.includes('especiales'))!
    const generatorsId = localLibraryRepository.load().categories.find((item) => item.name === 'Generadores')!.id
    fireEvent.click(generators)
    fireEvent.click(screen.getByRole('button', { name: 'Nueva subcategoría de Generadores' }))
    fireEvent.change(screen.getByLabelText('Nombre de categoría'), { target: { value: 'Generadores AC' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar categoría' }))
    const child = localLibraryRepository.load().categories.find((item) => item.name === 'Generadores AC')!
    expect(child.parentId).toBe(generatorsId)
    expect(document.querySelector('.cs-category-children')?.textContent).toContain('Generadores AC')

    fireEvent.click(screen.getByRole('button', { name: 'Renombrar categoría' }))
    expect(screen.getByText(`ID estable: ${child.id}`)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Nombre de categoría'), { target: { value: 'Generadores de corriente alterna' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar categoría' }))
    expect(localLibraryRepository.load().categories.find((item) => item.id === child.id)).toMatchObject({ id: child.id, parentId: child.parentId, name: 'Generadores de corriente alterna' })
    expect(localLibraryRepository.load().memberships).toEqual([existingMembership])
    expect(localComponentRepository.load().components).toEqual(catalogBefore.components)
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBeNull()

    unmount()
    render(<ComponentStudio onBack={() => undefined}/> )
    fireEvent.click(screen.getByText(/Categorías \(8\)/))
    fireEvent.click(screen.getByRole('button', { name: 'Expandir Generadores' }))
    const persistedChild = [...document.querySelectorAll<HTMLButtonElement>('.cs-category-select')].find((item) => item.textContent?.startsWith('Generadores de corriente alterna'))!
    expect(persistedChild).toBeTruthy()
    fireEvent.click(persistedChild)
    expect(screen.getByLabelText('Ruta de navegación').textContent).toContain('Eléctrica / Generadores / Generadores de corriente alterna')
    fireEvent.click(screen.getByRole('button', { name: 'Contraer Generadores' }))
    expect([...document.querySelectorAll('.cs-category-select')].some((item) => item.textContent?.includes('Generadores de corriente alterna'))).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Expandir Generadores' }))
    expect([...document.querySelectorAll('.cs-category-select')].some((item) => item.textContent?.includes('Generadores de corriente alterna'))).toBe(true)
    expect(localLibraryRepository.load().categories.find((item) => item.id === newRoot.id)?.id).toBe(newRoot.id)
    expect(localLibraryRepository.load().memberships).toEqual([existingMembership])
  })

  it('presenta el catálogo genérico y permite crear una definición en borrador', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
    expect(screen.getByText('12 componentes')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Crear componente/ }))
    expect(screen.getByDisplayValue('Componente nuevo')).toBeTruthy()
    expect(screen.getByDisplayValue(/^CUSTOM-/)).toBeTruthy()
  })

  it('expone las secciones técnicas y el diseñador como pestaña principal', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
    for (const tab of ['Identificación', 'Símbolo', 'Terminales', 'Características', 'Estados y posiciones', 'Comportamiento', 'Fallas', 'Validación']) {
      expect(screen.getByRole('button', { name: tab })).toBeTruthy()
    }
  })

  it('coloca un terminal identificado sobre la geometría local', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
    fireEvent.click(screen.getByRole('button', { name: /Crear componente/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Terminales' }))
    fireEvent.click(screen.getByRole('button', { name: '＋ Terminal' }))
    const canvas = document.querySelector('.cs-vector-canvas')!
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 25, clientY: 25 })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 25, clientY: 25 })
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

  it('registra un ensayo en almacenamiento aislado sin modificar el catálogo maestro', () => {
    render(<ComponentStudio onBack={() => undefined}/>)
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

  it('configura posiciones discretas/intermedias, geometría independiente y transiciones en ambos sentidos', () => {
    render(<ComponentStudio onBack={() => undefined}/> )
    const semanticPortIds = currentRevision(localComponentRepository.load().components.find((item) => item.id === 'generic.dc-source')!).ports.map((port) => port.id)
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
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('Catálogo guardado en este navegador')).toBeTruthy()
    const saved = localComponentRepository.load().components.find((item) => item.id === 'generic.dc-source')!
    const model = currentRevision(saved).behavior.operationalModel!
    expect(model.functionalNature).toBe('active')
    expect(model.positions.map((position) => position.id)).toEqual([firstId, secondId, thirdId, duplicateId])
    expect(model.positions.find((position) => position.id === secondId)?.kind).toBe('intermediate')
    expect(model.positions.filter((position) => position.initial)).toHaveLength(1)
    expect(model.transitions.map((transition) => [transition.fromPositionId, transition.toPositionId])).toEqual([[firstId, secondId], [secondId, firstId]])
    expect(saved.revisions[0]?.stateVariants?.map((variant) => variant.stateId)).toEqual([firstId, duplicateId])
    expect(currentRevision(saved).ports.map((port) => port.id)).toEqual(semanticPortIds)
  })

  it('hace visible el flujo de estados, comandos y eliminación confirmada', () => {
    render(<ComponentStudio onBack={() => undefined}/> )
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

  it('requiere responsable y evidencia, luego completa aprobación interna', () => {
    render(<ComponentStudio onBack={() => undefined}/> )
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
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(localComponentRepository.load().components.find((item) => item.id === 'generic.dc-source')?.revisions[0]?.reviewWorkflow?.externalApproval).toBe('none')
  })
})
