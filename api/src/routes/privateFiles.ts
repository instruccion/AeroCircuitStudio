import type { FastifyInstance } from 'fastify'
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

export function registerPrivateFileRoutes(app: FastifyInstance, roots: { dataRoot: string | null; backupRoot: string | null; databaseName: string; databasePort: number }): void {
  const store = new PrivateFileStore(roots)
  app.post<{ Body: { kind: PrivateFileKind; sourceId: string; fileName: string; mediaType: string; contentBase64: string } }>('/api/v1/private-files', { bodyLimit: 29 * 1024 * 1024, schema: { body: bodySchema } }, async (request, reply) => {
    const manifest = await store.put(request.body)
    return reply.code(201).send({ manifest })
  })
  app.get<{ Params: { kind: PrivateFileKind; date: string; storageId: string } }>('/api/v1/private-files/:kind/:date/:storageId', { schema: { params: { type: 'object', additionalProperties: false, required: ['kind', 'date', 'storageId'], properties: { kind: { type: 'string', enum: kinds }, date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, storageId: { type: 'string', format: 'uuid' } } } } }, async (request, reply) => {
    const { manifest, content } = await store.get(request.params.kind, `${request.params.date}/${request.params.storageId}`)
    const filename = manifest.originalFileName.replace(/["\\r\\n]/g, '_')
    return reply.type(manifest.mediaType).header('content-disposition', `attachment; filename="${filename}"`).header('x-content-sha256', manifest.sha256).send(content)
  })
}
