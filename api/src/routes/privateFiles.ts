import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { timingSafeEqual } from 'node:crypto'
import type { PrivateFileKind } from '../storage/privateFiles.js'
import { PrivateFileStore } from '../storage/privateFiles.js'

const kinds = ['component-export', 'project-export', 'reference-document', 'backup-artifact'] as const
const bodySchema = {
  type: 'object', additionalProperties: false,
  required: ['kind', 'sourceId', 'fileName', 'mediaType', 'contentBase64'],
  properties: {
    kind: { type: 'string', enum: kinds },
    sourceId: { type: 'string', minLength: 1, maxLength: 191 },
    fileName: { type: 'string', minLength: 1, maxLength: 180 },
    mediaType: { type: 'string', minLength: 1, maxLength: 64 },
    contentBase64: { type: 'string', minLength: 4, maxLength: 28_000_000 },
  },
} as const

export function registerPrivateFileRoutes(app: FastifyInstance, roots: { dataRoot: string | null; backupRoot: string | null; databaseName: string; databasePort: number }, accessToken: string | null): void {
  const store = new PrivateFileStore(roots)
  const requestWindows = new Map<string, { start: number; count: number }>()
  const authorize = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!accessToken) return reply.code(503).send({ error: 'PRIVATE_FILES_DISABLED', message: 'El acceso a archivos privados no está activado; requiere aprobación y una credencial local.' })
    const now = Date.now()
    const key = request.ip || 'unknown'
    let window = requestWindows.get(key)
    if (!window || now - window.start >= 60_000) window = { start: now, count: 0 }
    window.count += 1
    requestWindows.set(key, window)
    if (requestWindows.size > 256) {
      const oldestKey = requestWindows.keys().next().value
      if (oldestKey) requestWindows.delete(oldestKey)
    }
    if (window.count > 60) return reply.code(429).header('retry-after', '60').send({ error: 'RATE_LIMITED', message: 'Se superó el límite local de solicitudes a archivos privados.' })
    const header = request.headers.authorization
    const supplied = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : ''
    const expectedBytes = Buffer.from(accessToken)
    const suppliedBytes = Buffer.from(supplied)
    if (!supplied || suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) {
      return reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'UNAUTHORIZED', message: 'Se requiere autorización para archivos privados.' })
    }
  }
  app.post<{ Body: { kind: PrivateFileKind; sourceId: string; fileName: string; mediaType: string; contentBase64: string } }>('/api/v1/private-files', { bodyLimit: 29 * 1024 * 1024, schema: { body: bodySchema }, onRequest: authorize }, async (request, reply) => {
    const manifest = await store.put(request.body)
    return reply.code(201).send({ manifest })
  })
  app.get<{ Params: { kind: PrivateFileKind; date: string; storageId: string } }>('/api/v1/private-files/:kind/:date/:storageId', { schema: { params: { type: 'object', additionalProperties: false, required: ['kind', 'date', 'storageId'], properties: { kind: { type: 'string', enum: kinds }, date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, storageId: { type: 'string', format: 'uuid' } } } }, onRequest: authorize }, async (request, reply) => {
    const { manifest, content } = await store.get(request.params.kind, `${request.params.date}/${request.params.storageId}`)
    const filename = manifest.originalFileName.replace(/["\\r\\n]/g, '_')
    return reply.type(manifest.mediaType).header('content-disposition', `attachment; filename="${filename}"`).header('x-content-sha256', manifest.sha256).send(content)
  })
}
