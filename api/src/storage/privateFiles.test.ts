import { mkdtemp, readFile, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { PrivateFileStore } from './privateFiles.js'

const roots: string[] = []
async function temporaryRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'aerocircuit-private-files-'))
  roots.push(root)
  return root
}
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))) })

describe('PrivateFileStore', () => {
  it('writes an export and manifest outside public web storage and verifies SHA-256 on read', async () => {
    const dataRoot = await temporaryRoot()
    const backupRoot = await temporaryRoot()
    const store = new PrivateFileStore({ dataRoot, backupRoot, databaseName: 'aerocircuit_studio_test', databasePort: 3307 })
    const payload = Buffer.from('{"synthetic":true,"symbol":"M 1 2"}')
    const manifest = await store.put({ kind: 'component-export', sourceId: 'db03-ui-synthetic-example', fileName: 'example.json', mediaType: 'application/json', contentBase64: payload.toString('base64') })
    expect(manifest).toMatchObject({ kind: 'component-export', byteLength: payload.length, source: { database: 'aerocircuit_studio_test', port: 3307 } })
    expect(manifest.sha256).toMatch(/^[a-f0-9]{64}$/)
    const saved = await store.get('component-export', manifest.storageId)
    expect(saved.content).toEqual(payload)
    expect(JSON.parse(await readFile(join(dataRoot, manifest.kind, manifest.storageId, 'manifest.json'), 'utf8'))).toEqual(manifest)
  })

  it('routes backup artifacts to a distinct root and refuses path-like source data', async () => {
    const dataRoot = await temporaryRoot()
    const backupRoot = await temporaryRoot()
    const store = new PrivateFileStore({ dataRoot, backupRoot, databaseName: 'aerocircuit_studio_test', databasePort: 3307 })
    const zip = Buffer.from('synthetic-backup-archive')
    const manifest = await store.put({ kind: 'backup-artifact', sourceId: 'aerocircuit_studio_test', fileName: 'db.zip', mediaType: 'application/zip', contentBase64: zip.toString('base64') })
    expect(manifest.relativeFile.startsWith('backup-artifact')).toBe(true)
    await expect(store.get('backup-artifact', manifest.storageId)).resolves.toMatchObject({ content: zip })
    await expect(store.put({ kind: 'component-export', sourceId: '..\\private', fileName: 'x.json', mediaType: 'application/json', contentBase64: Buffer.from('{}').toString('base64') })).rejects.toMatchObject({ code: 'PRIVATE_FILE_SOURCE' })
  })

  it('fails closed when a private root has not been configured', async () => {
    const store = new PrivateFileStore({ dataRoot: null, backupRoot: null, databaseName: 'aerocircuit_studio_test', databasePort: 3307 })
    await expect(store.put({ kind: 'reference-document', sourceId: 'REF-1', fileName: 'manual.pdf', mediaType: 'application/pdf', contentBase64: Buffer.from('synthetic').toString('base64') })).rejects.toMatchObject({ code: 'PRIVATE_STORAGE_UNCONFIGURED' })
  })

  it('rejects path traversal storage identifiers before touching a private root', async () => {
    const store = new PrivateFileStore({ dataRoot: null, backupRoot: null, databaseName: 'aerocircuit_studio_test', databasePort: 3307 })
    await expect(store.get('component-export', '../../outside/manifest')).rejects.toMatchObject({ code: 'PRIVATE_FILE_NOT_FOUND' })
  })

  it('rejects a payload replaced by a symbolic link when the OS permits creating one', async (context) => {
    const dataRoot = await temporaryRoot()
    const backupRoot = await temporaryRoot()
    const externalRoot = await temporaryRoot()
    const store = new PrivateFileStore({ dataRoot, backupRoot, databaseName: 'aerocircuit_studio_test', databasePort: 3307 })
    const manifest = await store.put({ kind: 'component-export', sourceId: 'db03-ui-synthetic-symlink', fileName: 'symbol.json', mediaType: 'application/json', contentBase64: Buffer.from('{"synthetic":true}').toString('base64') })
    const payloadPath = join(dataRoot, manifest.kind, manifest.storageId, 'payload.json')
    const outsidePath = join(externalRoot, 'outside.json')
    await writeFile(outsidePath, '{"outside":true}')
    await unlink(payloadPath)
    try { await symlink(outsidePath, payloadPath, 'file') }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EPERM' || (error as NodeJS.ErrnoException).code === 'EACCES' || (error as NodeJS.ErrnoException).code === 'ENOTSUP') return context.skip()
      throw error
    }
    await expect(store.get('component-export', manifest.storageId)).rejects.toMatchObject({ code: 'PRIVATE_FILE_NOT_FOUND' })
  })
})
