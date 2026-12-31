import Fastify from 'fastify'
import cors from '@fastify/cors'
import type { Pool } from 'mysql2/promise'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { parseConfig } from './config/env.js'
import { createPool, assertMariaDb } from './db/pool.js'
import { registerComponentRoutes } from './routes/components.js'
import { registerLibraryRoutes } from './routes/libraries.js'
import { registerDocumentRoutes } from './routes/documents.js'
import { registerPrivateFileRoutes } from './routes/privateFiles.js'

export async function buildServer(options: { env?: NodeJS.ProcessEnv; pool?: Pool; strictDatabase?: boolean } = {}) {
  const config = parseConfig(options.env ?? process.env)
  const pool = options.pool ?? createPool(config)
  const app = Fastify({ logger: { redact: ['req.headers.authorization', 'req.headers.cookie'] }, bodyLimit: 2 * 1024 * 1024 })
  let connected: { version: string; comment: string; port: number; hostname: string } | null = null
  await app.register(cors, { origin: config.corsOrigins, credentials: false, methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] })
  app.setErrorHandler((error, _request, reply) => {
    const candidate = error as { code?: unknown; validation?: unknown }
    const code = typeof candidate.code === 'string' ? candidate.code : ''
    if (candidate.validation) return reply.code(400).send({ error: 'INVALID_REQUEST', message: 'La solicitud no cumple el esquema esperado.' })
    if (code === 'VERSION_CONFLICT') return reply.code(409).send({ error: 'VERSION_CONFLICT', message: error instanceof Error ? error.message : 'Conflicto de persistencia.' })
    if (code === 'REVISION_NOT_EDITABLE') return reply.code(409).send({ error: 'REVISION_NOT_EDITABLE', message: error instanceof Error ? error.message : 'La revisión no admite cambios.' })
    if (code === 'REVISION_IN_USE') return reply.code(409).send({ error: 'REVISION_IN_USE', message: error instanceof Error ? error.message : 'La revisión está referenciada por esquemáticos y no se puede alterar.' })
    if (code === 'REVISION_SEQUENCE') return reply.code(422).send({ error: 'REVISION_SEQUENCE', message: error instanceof Error ? error.message : 'Conflicto de persistencia.' })
    if (code === 'ER_DUP_ENTRY') return reply.code(409).send({ error: 'DUPLICATE_ID', message: 'Ya existe un registro con esa identidad.' })
    if (['ER_NO_REFERENCED_ROW_2', 'ER_ROW_IS_REFERENCED_2', 'ER_CHECK_CONSTRAINT_VIOLATED'].includes(code)) return reply.code(422).send({ error: 'REFERENTIAL_INTEGRITY', message: 'La operación no cumple las relaciones o restricciones declaradas.' })
    const safeMessage = error instanceof Error ? error.message : 'La operación privada no pudo completarse.'
    if (code === 'PRIVATE_STORAGE_UNCONFIGURED') return reply.code(503).send({ error: code, message: safeMessage })
    if (code === 'PRIVATE_FILE_NOT_FOUND') return reply.code(404).send({ error: code, message: 'No existe el archivo privado solicitado.' })
    if (code === 'PRIVATE_FILE_INTEGRITY') return reply.code(409).send({ error: code, message: safeMessage })
    if (code.startsWith('PRIVATE_FILE_') || code === 'PRIVATE_STORAGE_ROOT') return reply.code(400).send({ error: code, message: safeMessage })
    if (code === 'ENOENT' && _request.url.startsWith('/api/v1/private-files/')) return reply.code(404).send({ error: 'PRIVATE_FILE_NOT_FOUND', message: 'No existe el archivo privado solicitado.' })
    if (['EACCES', 'EPERM', 'ENOSPC', 'EROFS', 'EIO'].includes(code) && _request.url.startsWith('/api/v1/private-files')) return reply.code(503).send({ error: 'PRIVATE_STORAGE_UNAVAILABLE', message: 'El almacenamiento privado no confirmó la operación.' })
    if (['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR', 'ER_NO_SUCH_TABLE'].includes(code)) return reply.code(503).send({ error: 'DATABASE_UNAVAILABLE', message: 'MariaDB no confirmó la operación; los cambios siguen pendientes.' })
    app.log.error({ err: error }, 'Fallo de solicitud; se omiten detalles internos.')
    return reply.code(500).send({ error: 'INTERNAL_ERROR', message: 'La solicitud no pudo completarse.' })
  })
  registerComponentRoutes(app,pool)
  registerLibraryRoutes(app,pool)
  registerDocumentRoutes(app,pool)
  registerPrivateFileRoutes(app, { dataRoot: config.dataRoot, backupRoot: config.backupRoot, databaseName: config.dbName, databasePort: config.dbPort }, config.privateFilesToken)
  app.get('/health/live', async () => ({ status: 'live' }))
  app.get('/health/ready', async (_request, reply) => {
    try {
      connected = await assertMariaDb(pool, config.requiredMariaDbMajorMinor, config.requiredMariaDbHostname, config.dbPort)
      return { status: 'ready', engine: 'MariaDB', version: connected.version, hostname: connected.hostname, port: connected.port, database: config.dbName }
    } catch {
      return reply.code(503).send({ status: 'unavailable', error: 'DATABASE_UNAVAILABLE' })
    }
  })
  app.addHook('onReady', async () => {
    if (options.strictDatabase ?? config.databaseRequired) connected = await assertMariaDb(pool, config.requiredMariaDbMajorMinor, config.requiredMariaDbHostname, config.dbPort)
  })
  app.addHook('onClose', async () => { await pool.end() })
  return { app, pool, config, getDatabaseStatus: () => connected }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const server = await buildServer()
  await server.app.listen({ host: server.config.host, port: server.config.port })
}
