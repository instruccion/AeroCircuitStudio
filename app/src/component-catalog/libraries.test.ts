import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CATALOG_STORAGE_KEY } from './catalog'
import { assertValidLibraryRegistry, createLibrary, DEFAULT_LIBRARY_REGISTRY, LIBRARY_REGISTRY_STORAGE_KEY, localLibraryRepository, renameLibrary } from './libraries'

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('registro organizativo de bibliotecas', () => {
  it('proporciona bibliotecas iniciales y categorías sin asociar ni reclasificar símbolos', () => {
    expect(DEFAULT_LIBRARY_REGISTRY.schemaVersion).toBe(1)
    expect(DEFAULT_LIBRARY_REGISTRY.libraries.map((library) => library.name)).toEqual(['Eléctrica', 'Electrónica', 'Lógica', 'Neumática', 'Hidráulica', 'Mecánica'])
    expect(DEFAULT_LIBRARY_REGISTRY.categories.length).toBeGreaterThan(0)
    expect(DEFAULT_LIBRARY_REGISTRY.memberships).toEqual([])
    expect(localLibraryRepository.load()).toEqual(DEFAULT_LIBRARY_REGISTRY)
  })

  it('crea y persiste una biblioteca en un registro separado del catálogo de componentes', () => {
    const catalogBefore = localStorage.getItem(CATALOG_STORAGE_KEY)
    const created = createLibrary(localLibraryRepository.load(), '  Biblioteca de Ensayo  ', 'Prueba local')
    localLibraryRepository.save(created)

    expect(localLibraryRepository.load()).toEqual(created)
    expect(created.libraries.at(-1)).toMatchObject({ name: 'Biblioteca de Ensayo', description: 'Prueba local', status: 'active' })
    expect(created.libraries.at(-1)?.id).toMatch(/^library-/)
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBe(catalogBefore)
  })

  it('renombra por el mismo ID y conserva el resto del registro', () => {
    const original = createLibrary(localLibraryRepository.load(), 'Biblioteca de Ensayo', '')
    const id = original.libraries.at(-1)!.id
    const renamed = renameLibrary(original, id, 'Ensayo Eléctrico', 'Descripción')

    expect(renamed.libraries.at(-1)).toMatchObject({ id, name: 'Ensayo Eléctrico', description: 'Descripción' })
    expect(renamed.categories).toEqual(original.categories)
    expect(renamed.memberships).toEqual(original.memberships)
  })

  it('valida referencias y rechaza versiones o categorías inconsistentes', () => {
    const invalid = structuredClone(DEFAULT_LIBRARY_REGISTRY)
    invalid.categories[0]!.libraryId = 'missing-library'
    expect(() => assertValidLibraryRegistry(invalid)).toThrow(/Biblioteca inexistente/)
    expect(() => assertValidLibraryRegistry({ ...DEFAULT_LIBRARY_REGISTRY, schemaVersion: 2 })).toThrow(/versión/)
  })

  it('rechaza un registro local inválido sin sobrescribir los datos recuperados', () => {
    const raw = '{"schemaVersion":77,"preserve":"existing user data"}'
    localStorage.setItem(LIBRARY_REGISTRY_STORAGE_KEY, raw)

    expect(() => localLibraryRepository.load()).toThrow(/versión/)
    expect(localStorage.getItem(LIBRARY_REGISTRY_STORAGE_KEY)).toBe(raw)
  })
})
