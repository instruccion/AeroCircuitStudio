import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Pool } from 'mysql2/promise'
import { buildServer } from '../server.js'

const env: NodeJS.ProcessEnv = { DB_NAME: 'aerocircuit_studio_test', DB_USER: 'aerocircuit_app', DB_PASSWORD: 'test-secret', MIGRATION_DB_USER: 'aerocircuit_migrator', MIGRATION_DB_PASSWORD: 'migration-test-secret', DATABASE_REQUIRED_HOSTNAME: 'QLMIQ001LEA77', CORS_ORIGINS: 'http://127.0.0.1:5173' }
const roots: string[] = []
async function tempRoot(): Promise<string> { const root = await mkdtemp(join(tmpdir(), 'aerocircuit-private-route-')); roots.push(root); return root }
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))) })

describe('private file routes', () => {
  it('stores and retrieves a synthetic export only through the API with verified manifest/hash', async () => {
    const dataRoot = await tempRoot()
    const backupRoot = await tempRoot()
    const pool = { end: vi.fn() }
    const server = await buildServer({ env: { ...env, AEROCIRCUIT_DATA_ROOT: dataRoot, AEROCIRCUIT_BACKUP_ROOT: backupRoot }, pool: pool as unknown as Pool, strictDatabase: false })
    const content = Buffer.from('{"synthetic":true,"id":"db03-ui-synthetic-file-test"}')
    const created = await server.app.inject({ method: 'POST', url: '/api/v1/private-files', headers: { origin: 'http://127.0.0.1:5173' }, payload: { kind: 'component-export', sourceId: 'db03-ui-synthetic-file-test', fileName: 'synthetic.json', mediaType: 'application/json', contentBase64: content.toString('base64') } })
    expect(created.statusCode).toBe(201)
    expect(created.json().manifest.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(created.json().manifest.relativeFile).not.toContain('public')
    const { storageId } = created.json().manifest as { storageId: string }
    const [date, uuid] = storageId.split('/')
    const recovered = await server.app.inject({ method: 'GET', url: `/api/v1/private-files/component-export/${date}/${uuid}`, headers: { origin: 'http://127.0.0.1:5173' } })
    expect(recovered.statusCode).toBe(200)
    expect(recovered.headers['content-disposition']).toContain('attachment')
    expect(recovered.headers['x-content-sha256']).toBe(created.json().manifest.sha256)
    expect(recovered.rawPayload).toEqual(content)
    await server.app.close()
  })
})
