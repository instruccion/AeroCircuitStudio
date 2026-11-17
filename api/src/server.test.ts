import { describe, expect, it, vi } from 'vitest'
import { buildServer } from './server.js'
import type { ApiConfig } from './config/env.js'
import type { Pool } from 'mysql2/promise'

const env: NodeJS.ProcessEnv = { DB_NAME: 'aerocircuit_studio_test', DB_USER: 'aerocircuit_app', DB_PASSWORD: 'test-secret', MIGRATION_DB_USER: 'aerocircuit_migrator', MIGRATION_DB_PASSWORD: 'migration-test-secret', DATABASE_REQUIRED_HOSTNAME: 'QLMIQ001LEA77', CORS_ORIGINS: 'http://127.0.0.1:5174' }

describe('API health and failure boundary', () => {
  it('keeps liveness available and reports DB unavailable without a catalog fallback', async () => {
    const pool = { query: vi.fn(async () => { throw new Error('connection refused') }), end: vi.fn() }
    const { app } = await buildServer({ env, pool: pool as unknown as Pool, strictDatabase: false })
    const live = await app.inject({ method: 'GET', url: '/health/live' })
    const ready = await app.inject({ method: 'GET', url: '/health/ready' })
    expect(live.statusCode).toBe(200)
    expect(ready.statusCode).toBe(503)
    expect(ready.json()).toEqual({ status: 'unavailable', error: 'DATABASE_UNAVAILABLE' })
    expect(JSON.stringify(ready.json())).not.toContain('DEFAULT_CATALOG')
    await app.close()
    expect(pool.end).toHaveBeenCalledOnce()
  })
  it('rejects a failed MariaDB handshake in strict startup mode', async () => {
    const pool = { query: vi.fn(async () => [[{ version: '8.4.7', comment: 'MySQL Community Server', port: 3306, hostname: 'QLMIQ001LEA77' }], []]), end: vi.fn() }
    const { app } = await buildServer({ env, pool: pool as unknown as Pool, strictDatabase: true })
    await expect(app.ready()).rejects.toThrow(/MariaDB/)
    await app.close()
  })
  it('does not create or serve a private export root until an external path is configured', async () => {
    const pool = { query: vi.fn(async () => { throw new Error('connection refused') }), end: vi.fn() }
    const { app } = await buildServer({ env, pool: pool as unknown as Pool, strictDatabase: false })
    const response = await app.inject({ method: 'POST', url: '/api/v1/private-files', payload: { kind: 'component-export', sourceId: 'db03-ui-synthetic-test', fileName: 'sample.json', mediaType: 'application/json', contentBase64: Buffer.from('{"synthetic":true}').toString('base64') } })
    expect(response.statusCode).toBe(503)
    expect(response.json().error).toBe('PRIVATE_FILES_DISABLED')
    await app.close()
  })
  it('blocks private file reads and writes without configured authorization even with CORS loopback', async () => {
    const pool = { query: vi.fn(async () => { throw new Error('connection refused') }), end: vi.fn() }
    const { app } = await buildServer({ env, pool: pool as unknown as Pool, strictDatabase: false })
    const response = await app.inject({ method: 'POST', url: '/api/v1/private-files', headers: { origin: 'http://127.0.0.1:5174' }, payload: { kind: 'component-export', sourceId: 'db03-ui-synthetic-test', fileName: 'sample.json', mediaType: 'application/json', contentBase64: Buffer.from('{"synthetic":true}').toString('base64') } })
    expect(response.statusCode).toBe(503)
    expect(response.json().error).toBe('PRIVATE_FILES_DISABLED')
    await app.close()
  })
})
