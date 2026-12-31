import { describe, expect, it, vi } from 'vitest'
import { inTransaction } from './transaction.js'

function poolHarness() {
  const connection = { beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn(), release: vi.fn() }
  const pool = { getConnection: vi.fn(async () => connection) }
  return { pool, connection }
}

describe('inTransaction', () => {
  it('confirma una operación completa antes de devolver su resultado', async () => {
    const { pool, connection } = poolHarness()
    await expect(inTransaction(pool as never, async () => 'receipt')).resolves.toBe('receipt')
    expect(connection.beginTransaction).toHaveBeenCalledOnce()
    expect(connection.commit).toHaveBeenCalledOnce()
    expect(connection.rollback).not.toHaveBeenCalled()
    expect(connection.release).toHaveBeenCalledOnce()
  })
  it('revierte y propaga el error sin simular confirmación', async () => {
    const { pool, connection } = poolHarness()
    const failure = new Error('db down')
    await expect(inTransaction(pool as never, async () => { throw failure })).rejects.toBe(failure)
    expect(connection.commit).not.toHaveBeenCalled()
    expect(connection.rollback).toHaveBeenCalledOnce()
    expect(connection.release).toHaveBeenCalledOnce()
  })
})
