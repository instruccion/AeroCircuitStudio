import { describe, expect, it } from 'vitest'
import { SnapshotHistory } from './history'

describe('historial deshacer/rehacer', () => {
  it('restaura estados y descarta la rama futura tras un cambio nuevo', () => {
    const history = new SnapshotHistory<string>()
    history.reset('empty')
    history.push('one')
    history.push('two')
    expect(history.undo()).toBe('one')
    expect(history.undo()).toBe('empty')
    expect(history.canUndo).toBe(false)
    expect(history.redo()).toBe('one')
    history.push('alternate')
    expect(history.canRedo).toBe(false)
    expect(history.undo()).toBe('one')
  })
})
