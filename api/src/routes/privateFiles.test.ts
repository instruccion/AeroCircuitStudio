import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Pool } from 'mysql2/promise'
import { buildServer } from '../server.js'

const env: NodeJS.ProcessEnv = { DB_NAME: 'aerocircuit_studio_test', DB_USER: 'aerocircuit_app', DB_PASSWORD: 'test-secret', MIGRATION_DB_USER: 'aerocircuit_migrator', MIGRATION_DB_PASSWORD: 'migration-test-secret', DATABASE_REQUIRED_HOSTNAME: 'QLMIQ001LEA77', CORS_ORIGINS: 'http://127.0.0.1:5173' }
const token = 'synthetic-test-token-with-32-chars-minimum'
const roots: string[] = []
async function tempRoot(): Promise<string> { const root = await mkdtemp(join(tmpdir(), 'aerocircuit-private-route-')); roots.push(root); return root }
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))) })

describe('private file routes', () => {
  it('stores and retrieves a synthetic export only through the API with verified manifest/hash', async () => {
    const dataRoot = await tempRoot()
    const backupRoot = await tempRoot()
    const pool = { end: vi.fn() }
    const server = await buildServer({ env: { ...env, AEROCIRCUIT_DATA_ROOT: dataRoot, AEROCIRCUIT_BACKUP_ROOT: backupRoot, AEROCIRCUIT_PRIVATE_FILES_TOKEN: token }, pool: pool as unknown as Pool, strictDatabase: false })
    const content = Buffer.from('{"synthetic":true,"id":"db03-ui-synthetic-file-test"}')
    const created = await server.app.inject({ method: 'POST', url: '/api/v1/private-files', headers: { origin: 'http://127.0.0.1:5173', authorization: `Bearer ${token}` }, payload: { kind: 'component-export', sourceId: 'db03-ui-synthetic-file-test', fileName: 'synthetic.json', mediaType: 'application/json', contentBase64: content.toString('base64') } })
    expect(created.statusCode).toBe(201)
    expect(created.json().manifest.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(created.json().manifest.relativeFile).not.toContain('public')
    const { storageId } = created.json().manifest as { storageId: string }
    const [date, uuid] = storageId.split('/')
    const recovered = await server.app.inject({ method: 'GET', url: `/api/v1/private-files/component-export/${date}/${uuid}`, headers: { origin: 'http://127.0.0.1:5173', authorization: `Bearer ${token}` } })
    expect(recovered.statusCode).toBe(200)
    expect(recovered.headers['content-disposition']).toContain('attachment')
    expect(recovered.headers['x-content-sha256']).toBe(created.json().manifest.sha256)
    expect(recovered.rawPayload).toEqual(content)
    const unauthorized = await server.app.inject({ method: 'GET', url: `/api/v1/private-files/component-export/${date}/${uuid}` })
    expect(unauthorized.statusCode).toBe(401)
    const tampered = await server.app.inject({ method: 'POST', url: '/api/v1/private-files', headers: { authorization: `Bearer ${token}` }, payload: { kind: 'component-export', sourceId: 'db03-ui-synthetic-tamper-test', fileName: 'synthetic.json', mediaType: 'application/json', contentBase64: Buffer.from('{"tampered":true}').toString('base64') } })
    const tamperedStorageId = String(tampered.json().manifest.storageId)
    const [tamperedDate, tamperedUuid] = tamperedStorageId.split('/')
    const payloadPath = join(dataRoot, 'component-export', tamperedDate!, tamperedUuid!, 'payload.json')
    await (await import('node:fs/promises')).writeFile(payloadPath, '{"altered":true}')
    const integrity = await server.app.inject({ method: 'GET', url: `/api/v1/private-files/component-export/${tamperedDate}/${tamperedUuid}`, headers: { authorization: `Bearer ${token}` } })
    expect(integrity.statusCode).toBe(409)
    expect(integrity.json().error).toBe('PRIVATE_FILE_INTEGRITY')
    await server.app.close()
  })

  it('rejects repeated private-file requests after the local per-address limit', async () => {
    const dataRoot = await tempRoot()
    const server = await buildServer({ env: { ...env, AEROCIRCUIT_DATA_ROOT: dataRoot, AEROCIRCUIT_PRIVATE_FILES_TOKEN: token }, pool: { end: vi.fn() } as unknown as Pool, strictDatabase: false })
    let lastStatus = 0
    for (let index = 0; index < 61; index += 1) {
      const response = await server.app.inject({ method: 'GET', url: '/api/v1/private-files/component-export/2026-11-16/00000000-0000-4000-8000-000000000001', headers: { authorization: `Bearer ${token}` } })
      lastStatus = response.statusCode
    }
    expect(lastStatus).toBe(429)
    await server.app.close()
  })
})
