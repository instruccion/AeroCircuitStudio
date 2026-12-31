import { afterEach, describe, expect, it, vi } from 'vitest'
import { componentDraftSha256, MariaDbSyntheticClient, syntheticModeRequested } from './mariadb-test-client'

afterEach(() => vi.unstubAllGlobals())

describe('MariaDbSyntheticClient', () => {
  it('requires explicit synthetic mode before making API requests and a loopback API', async () => {
    const disabled = new MariaDbSyntheticClient('http://127.0.0.1:3301', false)
    await expect(disabled.listComponents()).rejects.toThrow(/explícitamente/)
    expect(() => new MariaDbSyntheticClient('https://example.test', true)).toThrow(/local/)
    expect(syntheticModeRequested('?dbMode=synthetic')).toBe(true)
    expect(syntheticModeRequested('')).toBe(false)
  })

  it('loads identities and libraries without consulting localStorage', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => new Response(JSON.stringify(String(input).endsWith('/api/v1/components')
      ? { components: [{ componentId: 'synthetic-pump', code: 'PUMP-SYN', currentRevisionId: 'rev-1', rowVersion: 2 }] }
      : { schemaVersion: 1, libraries: [], categories: [], memberships: [] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const client = new MariaDbSyntheticClient('http://127.0.0.1:3301', true)
    await expect(client.listComponents()).resolves.toHaveLength(1)
    await expect(client.getLibraries()).resolves.toMatchObject({ schemaVersion: 1, memberships: [] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:3301/api/v1/components', expect.anything())
  })

  it('keeps failed saves pending and exposes version conflicts', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'VERSION_CONFLICT', message: 'Conflicto de versión.' }), { status: 409 })))
    const client = new MariaDbSyntheticClient('http://127.0.0.1:3301', true)
    client.markDirty()
    await expect(client.saveDraft({ componentId: 'synthetic-pump', code: 'PUMP-SYN', revision: {} as never, expectedRowVersion: 2 })).rejects.toThrow('Conflicto de versión.')
    expect(client.status).toBe('conflicto')
  })

  it('reports saved only after the API confirms the receipt', async () => {
    let resolveFetch!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { resolveFetch = resolve })))
    const client = new MariaDbSyntheticClient('http://127.0.0.1:3301', true)
    const saving = client.saveDraft({ componentId: 'synthetic-pump', code: 'PUMP-SYN', revision: {} as never })
    expect(client.status).toBe('guardando')
    resolveFetch(new Response(JSON.stringify({ aggregateId: 'synthetic-pump', rowVersion: 2 }), { status: 201 }))
    await expect(saving).resolves.toMatchObject({ rowVersion: 2 })
    expect(client.status).toBe('guardado')
  })

  it('calculates the same canonical SHA-256 as the API receipt', async () => {
    const componentId = 'db03-ui-synthetic-hash-test'
    const revision = { revisionId: 'rev-1', lifecycle: 'draft', metadata: { synthetic: true, testScope: 'DB-03' }, representations: [{ geometry: { path: 'M 0 0', primitives: [] } }] } as never
    const canonical = JSON.stringify({ componentId, revision }, (_key, child: unknown) => child && typeof child === 'object' && !Array.isArray(child) ? Object.fromEntries(Object.entries(child).sort(([a], [b]) => a.localeCompare(b))) : child)
    const expectedBytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical))
    const expected = [...new Uint8Array(expectedBytes)].map((value) => value.toString(16).padStart(2, '0')).join('')
    expect(await componentDraftSha256(componentId, revision)).toBe(expected)
  })

  it('does not fall back to a local/default catalog on API failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'DATABASE_UNAVAILABLE' }), { status: 503 })))
    const client = new MariaDbSyntheticClient('http://127.0.0.1:3301', true)
    await expect(client.listComponents()).rejects.toThrow(/HTTP 503/)
    expect(client.status).toBe('error')
    expect(localStorage.length).toBe(0)
  })
})
