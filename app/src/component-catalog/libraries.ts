export type LibraryStatus = 'active' | 'archived'

export interface Library {
  id: string
  name: string
  description: string | null
  status: LibraryStatus
  order: number
}

export interface LibraryCategory {
  id: string
  libraryId: string
  parentId: string | null
  name: string
  order: number
}

export interface NewLibraryCategory {
  libraryId: string
  parentId: string | null
  name: string
}

export interface LibraryMembership {
  symbolDefinitionId: string
  libraryId: string
  categoryId: string | null
}

export interface LibraryRegistry {
  schemaVersion: 1
  libraries: Library[]
  categories: LibraryCategory[]
  memberships: LibraryMembership[]
}

export const LIBRARY_REGISTRY_STORAGE_KEY = 'aerocircuit.library-registry.v1'
export const LIBRARY_REGISTRY_UPDATED_EVENT = 'aerocircuit:library-registry-updated'

const seed = [
  { id: 'library-electrical', name: 'Eléctrica', categories: ['Interruptores', 'Relés', 'Contactores', 'Generadores', 'Protecciones', 'Motores'] },
  { id: 'library-electronic', name: 'Electrónica', categories: ['Circuitos integrados', 'Resistencias', 'Condensadores', 'Diodos', 'Transistores', 'Bobinas', 'Transformadores'] },
  { id: 'library-logic', name: 'Lógica', categories: ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'XNOR', 'NOT', 'Biestables', 'Temporizadores'] },
  { id: 'library-pneumatic', name: 'Neumática', categories: ['Ductos', 'Tuberías', 'Válvulas', 'Reguladores', 'Sensores'] },
  { id: 'library-hydraulic', name: 'Hidráulica', categories: ['Tuberías', 'Reservorios', 'Bombas mecánicas', 'Bombas eléctricas', 'Válvulas', 'Actuadores'] },
  { id: 'library-mechanical', name: 'Mecánica', categories: ['Elementos de transmisión', 'Acoplamientos', 'Mecanismos'] },
] as const

export const DEFAULT_LIBRARY_REGISTRY: LibraryRegistry = {
  schemaVersion: 1,
  libraries: seed.map((item, order) => ({ id: item.id, name: item.name, description: null, status: 'active', order })),
  categories: seed.flatMap((library) => library.categories.map((name, order) => ({ id: `${library.id}:${order + 1}`, libraryId: library.id, parentId: null, name, order }))),
  memberships: [],
}

function expectRecord(value: unknown, message: string): asserts value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(message)
}

function expectText(value: unknown, message: string, maxLength = 200): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) throw new Error(message)
}

function categoryNameKey(name: string): string {
  return name.normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase('es')
}

function assertUniqueSiblingName(categories: LibraryCategory[], libraryId: string, parentId: string | null, name: string, exceptId?: string): void {
  const key = categoryNameKey(name)
  if (categories.some((item) => item.id !== exceptId && item.libraryId === libraryId && item.parentId === parentId && categoryNameKey(item.name) === key)) {
    throw new Error('Ya existe una categoría con ese nombre bajo el mismo padre (sin distinguir mayúsculas ni espacios).')
  }
}

export function assertValidLibraryRegistry(value: unknown, knownSymbolDefinitionIds?: ReadonlySet<string>): asserts value is LibraryRegistry {
  expectRecord(value, 'El registro de bibliotecas debe ser un objeto JSON.')
  if (value.schemaVersion !== 1 || !Array.isArray(value.libraries) || !Array.isArray(value.categories) || !Array.isArray(value.memberships)) {
    throw new Error('El registro de bibliotecas tiene una versión o estructura no compatible.')
  }

  const libraryIds = new Set<string>()
  for (const item of value.libraries) {
    expectRecord(item, 'Una biblioteca tiene una estructura no válida.')
    expectText(item.id, 'Cada biblioteca requiere un ID estable.')
    expectText(item.name, 'Cada biblioteca requiere un nombre.', 100)
    if (item.description !== null && (typeof item.description !== 'string' || item.description.length > 1000)) throw new Error('La descripción de biblioteca no es válida.')
    if (item.status !== 'active' && item.status !== 'archived') throw new Error('El estado de biblioteca no es válido.')
    if (typeof item.order !== 'number' || !Number.isFinite(item.order)) throw new Error('El orden de biblioteca no es válido.')
    if (libraryIds.has(item.id)) throw new Error(`ID de biblioteca duplicado: ${item.id}`)
    libraryIds.add(item.id)
  }

  const categoryIds = new Set<string>()
  const categoryParents = new Map<string, string | null>()
  for (const item of value.categories) {
    expectRecord(item, 'Una categoría tiene una estructura no válida.')
    expectText(item.id, 'Cada categoría requiere un ID estable.')
    expectText(item.libraryId, 'Cada categoría requiere una biblioteca.')
    expectText(item.name, 'Cada categoría requiere un nombre.', 100)
    if (item.parentId !== null && typeof item.parentId !== 'string') throw new Error('El padre de categoría no es válido.')
    if (typeof item.order !== 'number' || !Number.isFinite(item.order)) throw new Error('El orden de categoría no es válido.')
    if (!libraryIds.has(item.libraryId)) throw new Error(`Biblioteca inexistente en categoría ${item.id}.`)
    if (categoryIds.has(item.id)) throw new Error(`ID de categoría duplicado: ${item.id}`)
    categoryIds.add(item.id)
    categoryParents.set(item.id, item.parentId)
  }
  const siblingNames = new Set<string>()
  for (const item of value.categories) {
    const key = `${item.libraryId}\u0000${item.parentId ?? ''}\u0000${categoryNameKey(item.name)}`
    if (siblingNames.has(key)) throw new Error(`Nombre de categoría duplicado bajo el mismo padre: ${item.name}.`)
    siblingNames.add(key)
  }
  for (const item of value.categories) {
    if (item.parentId !== null && !categoryIds.has(item.parentId)) throw new Error(`Categoría padre inexistente en ${item.id}.`)
    if (item.parentId !== null && value.categories.find((candidate) => candidate.id === item.parentId)?.libraryId !== item.libraryId) throw new Error(`La categoría padre debe pertenecer a la misma biblioteca que ${item.id}.`)
    let parentId: string | null = item.parentId
    const visited = new Set([item.id])
    while (parentId !== null) {
      if (visited.has(parentId)) throw new Error(`Ciclo en la jerarquía de categorías: ${item.id}.`)
      visited.add(parentId)
      parentId = categoryParents.get(parentId) ?? null
    }
  }

  const membershipKeys = new Set<string>()
  for (const item of value.memberships) {
    expectRecord(item, 'Una asociación de biblioteca tiene una estructura no válida.')
    expectText(item.symbolDefinitionId, 'Cada asociación requiere un ID de símbolo.')
    expectText(item.libraryId, 'Cada asociación requiere un ID de biblioteca.')
    if (item.categoryId !== null && typeof item.categoryId !== 'string') throw new Error('La categoría de asociación no es válida.')
    if (knownSymbolDefinitionIds && !knownSymbolDefinitionIds.has(item.symbolDefinitionId)) throw new Error(`Símbolo maestro inexistente en asociación: ${item.symbolDefinitionId}.`)
    if (!libraryIds.has(item.libraryId)) throw new Error(`Biblioteca inexistente en asociación de ${item.symbolDefinitionId}.`)
    if (item.categoryId !== null) {
      const category = value.categories.find((candidate) => candidate.id === item.categoryId)
      if (!category || category.libraryId !== item.libraryId) throw new Error(`Categoría incompatible en asociación de ${item.symbolDefinitionId}.`)
    }
    const key = `${item.symbolDefinitionId}\u0000${item.libraryId}\u0000${item.categoryId ?? ''}`
    if (membershipKeys.has(key)) throw new Error(`Asociación de biblioteca/categoría duplicada para ${item.symbolDefinitionId}.`)
    membershipKeys.add(key)
  }
}

function membershipKey(item: LibraryMembership): string {
  return `${item.symbolDefinitionId}\u0000${item.libraryId}\u0000${item.categoryId ?? ''}`
}

export function addLibraryMemberships(registry: LibraryRegistry, memberships: LibraryMembership[], knownSymbolDefinitionIds: ReadonlySet<string>): LibraryRegistry {
  const existing = new Set(registry.memberships.map(membershipKey))
  const additions = memberships.filter((membership) => !existing.has(membershipKey(membership)))
  const next: LibraryRegistry = { ...registry, memberships: [...registry.memberships, ...additions] }
  assertValidLibraryRegistry(next, knownSymbolDefinitionIds)
  return next
}

export function removeLibraryMembership(registry: LibraryRegistry, membership: LibraryMembership): LibraryRegistry {
  const key = membershipKey(membership)
  const next: LibraryRegistry = { ...registry, memberships: registry.memberships.filter((item) => membershipKey(item) !== key) }
  assertValidLibraryRegistry(next)
  return next
}

export function createLibrary(registry: LibraryRegistry, name: string, description: string): LibraryRegistry {
  const trimmedName = name.trim()
  if (!trimmedName || trimmedName.length > 100) throw new Error('El nombre debe contener entre 1 y 100 caracteres.')
  if (description.length > 1000) throw new Error('La descripción no puede superar 1000 caracteres.')
  const library: Library = { id: `library-${crypto.randomUUID()}`, name: trimmedName, description: description.trim() || null, status: 'active', order: registry.libraries.reduce((max, item) => Math.max(max, item.order), -1) + 1 }
  const next = { ...registry, libraries: [...registry.libraries, library] }
  assertValidLibraryRegistry(next)
  return next
}

export function renameLibrary(registry: LibraryRegistry, libraryId: string, name: string, description: string): LibraryRegistry {
  const trimmedName = name.trim()
  if (!trimmedName || trimmedName.length > 100) throw new Error('El nombre debe contener entre 1 y 100 caracteres.')
  if (description.length > 1000) throw new Error('La descripción no puede superar 1000 caracteres.')
  if (!registry.libraries.some((item) => item.id === libraryId)) throw new Error('No se encontró la biblioteca que se desea renombrar.')
  const next = { ...registry, libraries: registry.libraries.map((item) => item.id === libraryId ? { ...item, name: trimmedName, description: description.trim() || null } : item) }
  assertValidLibraryRegistry(next)
  return next
}

export function createLibraryCategory(registry: LibraryRegistry, input: NewLibraryCategory): LibraryRegistry {
  const name = input.name.trim().replace(/\s+/g, ' ')
  if (!name || name.length > 100) throw new Error('El nombre de categoría debe contener entre 1 y 100 caracteres.')
  if (!registry.libraries.some((item) => item.id === input.libraryId && item.status === 'active')) throw new Error('No se encontró una biblioteca activa para la categoría.')
  if (input.parentId !== null && !registry.categories.some((item) => item.id === input.parentId && item.libraryId === input.libraryId)) throw new Error('La categoría padre debe pertenecer a la biblioteca seleccionada.')
  assertUniqueSiblingName(registry.categories, input.libraryId, input.parentId, name)
  const siblings = registry.categories.filter((item) => item.libraryId === input.libraryId && item.parentId === input.parentId)
  const category: LibraryCategory = { id: `category-${crypto.randomUUID()}`, libraryId: input.libraryId, parentId: input.parentId, name, order: siblings.reduce((max, item) => Math.max(max, item.order), -1) + 1 }
  const next = { ...registry, categories: [...registry.categories, category] }
  assertValidLibraryRegistry(next)
  return next
}

export function renameLibraryCategory(registry: LibraryRegistry, categoryId: string, nextName: string): LibraryRegistry {
  const name = nextName.trim().replace(/\s+/g, ' ')
  if (!name || name.length > 100) throw new Error('El nombre de categoría debe contener entre 1 y 100 caracteres.')
  const category = registry.categories.find((item) => item.id === categoryId)
  if (!category) throw new Error('No se encontró la categoría que se desea renombrar.')
  assertUniqueSiblingName(registry.categories, category.libraryId, category.parentId, name, categoryId)
  const next = { ...registry, categories: registry.categories.map((item) => item.id === categoryId ? { ...item, name } : item) }
  assertValidLibraryRegistry(next)
  return next
}

export const localLibraryRepository = {
  load(knownSymbolDefinitionIds?: ReadonlySet<string>): LibraryRegistry {
    const raw = localStorage.getItem(LIBRARY_REGISTRY_STORAGE_KEY)
    if (raw === null) return structuredClone(DEFAULT_LIBRARY_REGISTRY)
    let parsed: unknown
    try { parsed = JSON.parse(raw) } catch { throw new Error('El registro local de bibliotecas contiene JSON dañado; no se sobrescribió.') }
    assertValidLibraryRegistry(parsed, knownSymbolDefinitionIds)
    return parsed
  },
  save(registry: LibraryRegistry, knownSymbolDefinitionIds?: ReadonlySet<string>): void {
    assertValidLibraryRegistry(registry, knownSymbolDefinitionIds)
    localStorage.setItem(LIBRARY_REGISTRY_STORAGE_KEY, JSON.stringify(registry, null, 2))
    window.dispatchEvent(new CustomEvent(LIBRARY_REGISTRY_UPDATED_EVENT))
  },
}
