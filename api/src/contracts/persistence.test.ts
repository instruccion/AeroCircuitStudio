import { describe, expect, it } from 'vitest'
import { requirePersisted } from './persistence.js'

describe('persistencia sin defaults implícitos', () => {
  it('devuelve el registro persistido', () => expect(requirePersisted({ id: 'user-component' }, 'Componente')).toEqual({ id: 'user-component' }))
  it('falla explícitamente si falta, sin fabricar catálogo por defecto', () => expect(() => requirePersisted(null, 'Componente')).toThrow(/no encontrado/))
})
