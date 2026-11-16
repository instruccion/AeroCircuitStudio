import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CATALOG_STORAGE_KEY } from './catalog'
import { addLibraryMemberships, assertValidLibraryRegistry, createLibrary, createLibraryCategory, DEFAULT_LIBRARY_REGISTRY, LIBRARY_REGISTRY_STORAGE_KEY, localLibraryRepository, removeLibraryMembership, renameLibrary, renameLibraryCategory } from './libraries'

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

  it('permite varias categorías por símbolo en una biblioteca, rechaza duplicados exactos y conserva membresías antiguas sin categoría', () => {
    const registry = structuredClone(DEFAULT_LIBRARY_REGISTRY)
    const firstCategory = registry.categories.find((item) => item.name === 'Interruptores')!
    const secondCategory = registry.categories.find((item) => item.name === 'Relés')!
    const otherLibraryCategory = registry.categories.find((item) => item.libraryId === 'library-electronic')!
    const memberships = [
      { symbolDefinitionId: 'switch-master', libraryId: firstCategory.libraryId, categoryId: firstCategory.id },
      { symbolDefinitionId: 'switch-master', libraryId: secondCategory.libraryId, categoryId: secondCategory.id },
      { symbolDefinitionId: 'switch-master', libraryId: otherLibraryCategory.libraryId, categoryId: otherLibraryCategory.id },
      { symbolDefinitionId: 'legacy-master', libraryId: firstCategory.libraryId, categoryId: null },
    ]
    expect(() => assertValidLibraryRegistry({ ...registry, memberships }, new Set(['switch-master', 'legacy-master']))).not.toThrow()
    expect(() => assertValidLibraryRegistry({ ...registry, memberships: [...memberships, memberships[0]!] })).toThrow(/duplicada/)
    expect(() => assertValidLibraryRegistry({ ...registry, memberships }, new Set(['switch-master']))).toThrow(/Símbolo maestro inexistente/)
  })

  it('asocia por IDs existentes sin duplicar y retira solo la categoría solicitada', () => {
    const registry = structuredClone(DEFAULT_LIBRARY_REGISTRY)
    const interruptors = registry.categories.find((item) => item.name === 'Interruptores')!
    const relays = registry.categories.find((item) => item.name === 'Relés')!
    const validSymbols = new Set(['generic.switch', 'other.master'])
    const first = { symbolDefinitionId: 'generic.switch', libraryId: interruptors.libraryId, categoryId: interruptors.id }
    const second = { symbolDefinitionId: 'generic.switch', libraryId: relays.libraryId, categoryId: relays.id }
    const associated = addLibraryMemberships(registry, [first], validSymbols)
    const noDuplicate = addLibraryMemberships(associated, [first], validSymbols)
    const multiCategory = addLibraryMemberships(noDuplicate, [second], validSymbols)

    expect(noDuplicate.memberships).toHaveLength(1)
    expect(multiCategory.memberships).toEqual([first, second])
    expect(() => addLibraryMemberships(registry, [{ ...first, symbolDefinitionId: 'missing-master' }], validSymbols)).toThrow(/inexistente/)
    const removed = removeLibraryMembership(multiCategory, first)
    expect(removed.memberships).toEqual([second])
    expect(removed.libraries).toEqual(registry.libraries)
    expect(removed.categories).toEqual(registry.categories)
  })

  it('crea categorías y subcategorías configurables y renombra preservando IDs, hijos y membresías', () => {
    const registry = structuredClone(DEFAULT_LIBRARY_REGISTRY)
    const electricalId = 'library-electrical'
    const generators = registry.categories.find((item) => item.libraryId === electricalId && item.name === 'Generadores')!
    const originalMembership = { symbolDefinitionId: 'switch-master', libraryId: electricalId, categoryId: generators.id }
    registry.memberships.push(originalMembership)

    const root = createLibraryCategory(registry, { libraryId: electricalId, parentId: null, name: ' Generadores   especiales ' })
    const child = createLibraryCategory(root, { libraryId: electricalId, parentId: generators.id, name: 'Generadores AC' })
    const stableId = child.categories.find((item) => item.name === 'Generadores AC')!.id
    const renamed = renameLibraryCategory(child, stableId, 'Generadores de corriente alterna')

    expect(renamed.categories.find((item) => item.id === stableId)).toMatchObject({ id: stableId, libraryId: electricalId, parentId: generators.id, name: 'Generadores de corriente alterna' })
    expect(renamed.categories.find((item) => item.name === 'Generadores especiales')?.parentId).toBeNull()
    expect(renamed.memberships).toEqual([originalMembership])
    expect(renamed.categories.find((item) => item.id === generators.id)).toEqual(generators)
  })

  it('rechaza nombres duplicados de hermanos ignorando mayúsculas y espacios', () => {
    const registry = structuredClone(DEFAULT_LIBRARY_REGISTRY)
    const generators = registry.categories.find((item) => item.name === 'Generadores')!
    const withCategory = createLibraryCategory(registry, { libraryId: generators.libraryId, parentId: generators.id, name: 'Generadores AC' })
    const withSibling = createLibraryCategory(withCategory, { libraryId: generators.libraryId, parentId: generators.id, name: 'Generadores DC' })

    expect(() => createLibraryCategory(withSibling, { libraryId: generators.libraryId, parentId: generators.id, name: ' generadoresac ' })).toThrow(/Ya existe una categoría/)
    expect(() => renameLibraryCategory(withSibling, withCategory.categories.at(-1)!.id, ' GENERADORESDC ')).toThrow(/Ya existe una categoría/)
    expect(() => createLibraryCategory(withSibling, { libraryId: 'library-electronic', parentId: generators.id, name: 'Categoría inválida' })).toThrow(/pertenecer/)
    expect(() => createLibraryCategory(withSibling, { libraryId: 'missing-library', parentId: null, name: 'Categoría inválida' })).toThrow(/biblioteca activa/)
  })

  it('rechaza jerarquías cíclicas y conserva el esquema v1', () => {
    const registry = structuredClone(DEFAULT_LIBRARY_REGISTRY)
    const first = createLibraryCategory(registry, { libraryId: 'library-electrical', parentId: null, name: 'Nivel raíz' })
    const second = createLibraryCategory(first, { libraryId: 'library-electrical', parentId: first.categories.at(-1)!.id, name: 'Nivel hijo' })
    const rootId = first.categories.at(-1)!.id
    const childId = second.categories.at(-1)!.id
    const cyclic = { ...second, categories: second.categories.map((item) => item.id === rootId ? { ...item, parentId: childId } : item) }

    expect(() => assertValidLibraryRegistry(cyclic)).toThrow(/Ciclo en la jerarquía/)
    expect(second.schemaVersion).toBe(1)
    expect(() => localLibraryRepository.save(second)).not.toThrow()
    expect(localLibraryRepository.load()).toEqual(second)
  })

  it('rechaza un registro local inválido sin sobrescribir los datos recuperados', () => {
    const raw = '{"schemaVersion":77,"preserve":"existing user data"}'
    localStorage.setItem(LIBRARY_REGISTRY_STORAGE_KEY, raw)

    expect(() => localLibraryRepository.load()).toThrow(/versión/)
    expect(localStorage.getItem(LIBRARY_REGISTRY_STORAGE_KEY)).toBe(raw)
  })
})
