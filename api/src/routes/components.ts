import { createHash } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { Pool } from 'mysql2/promise'
import { inTransaction } from '../services/transaction.js'

interface RevisionInput {
  revisionId: string; revisionNumber: number; versionLabel: string; lifecycle: string; metadata: Record<string, unknown>
  representations: Array<{ representationId: string; level: 1 | 2 | 3; variantId: string; width: number; height: number; geometry: Record<string, unknown>; positions: Array<{ terminalId: string; x: number; y: number }> }>
  terminals: Array<{ terminalId: string; domain: string; interfaceId: string; direction: string; roleName: string; properties: Record<string, unknown> }>
  states: Array<{ stateId: string; label: string; kind: string; initial: boolean; data: Record<string, unknown> }>
  transitions: Array<{ transitionId: string; fromStateId: string; toStateId: string; data: Record<string, unknown> }>
}
interface ComponentInput { componentId: string; code: string; expectedRowVersion?: number; revision: RevisionInput }
const id = { type: 'string', minLength: 1, maxLength: 191 } as const
const json = { type: 'object', additionalProperties: true } as const
const revSchema = {
  type: 'object', additionalProperties: false,
  required: ['revisionId', 'revisionNumber', 'versionLabel', 'lifecycle', 'metadata', 'representations', 'terminals', 'states', 'transitions'],
  properties: {
    revisionId: id, revisionNumber: { type: 'integer', minimum: 1 }, versionLabel: { type: 'string', minLength: 1, maxLength: 64 }, lifecycle: { type: 'string', minLength: 1, maxLength: 32 }, metadata: json,
    representations: { type: 'array', minItems: 1, items: { type: 'object', additionalProperties: false, required: ['representationId', 'level', 'variantId', 'width', 'height', 'geometry', 'positions'], properties: { representationId: id, level: { type: 'integer', enum: [1,2,3] }, variantId: id, width: { type: 'number', exclusiveMinimum: 0 }, height: { type: 'number', exclusiveMinimum: 0 }, geometry: json, positions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['terminalId','x','y'], properties: { terminalId: id, x: { type:'number' }, y: { type:'number' } } } } } } },
    terminals: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['terminalId','domain','interfaceId','direction','roleName','properties'], properties: { terminalId: id, domain: { type:'string', minLength:1, maxLength:64 }, interfaceId: { type:'string', minLength:1, maxLength:191 }, direction: { type:'string', minLength:1, maxLength:32 }, roleName: { type:'string', minLength:1, maxLength:128 }, properties: json } } },
    states: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['stateId','label','kind','initial','data'], properties: { stateId: id, label: { type:'string', minLength:1, maxLength:191 }, kind: { type:'string', minLength:1, maxLength:32 }, initial: { type:'boolean' }, data: json } } },
    transitions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['transitionId','fromStateId','toStateId','data'], properties: { transitionId: id, fromStateId: id, toStateId: id, data: json } } },
  },
} as const
const bodySchema = { type:'object', additionalProperties:false, required:['componentId','code','revision'], properties:{ componentId:id, code:{type:'string',minLength:1,maxLength:191}, expectedRowVersion:{type:'integer',minimum:1}, revision:revSchema } } as const
const canonical = (value: unknown): string => JSON.stringify(value, (_key, child: unknown) => child && typeof child === 'object' && !Array.isArray(child) ? Object.fromEntries(Object.entries(child).sort(([a],[b]) => a.localeCompare(b))) : child)
const digest = (value: unknown) => createHash('sha256').update(canonical(value)).digest('hex')

async function insertRevision(connection: PoolConnection, componentId: string, revision: RevisionInput): Promise<void> {
  await connection.execute('INSERT INTO component_revisions (revision_id,component_id,revision_number,version_label,lifecycle,metadata_json,created_at) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(6))', [revision.revisionId, componentId, revision.revisionNumber, revision.versionLabel, revision.lifecycle, canonical(revision.metadata)])
  for (const representation of revision.representations) {
    await connection.execute('INSERT INTO component_representations (representation_id,component_id,revision_id,symbol_level,variant_id,width,height,geometry_json,geometry_sha256) VALUES (?,?,?,?,?,?,?,?,?)', [representation.representationId, componentId, revision.revisionId, representation.level, representation.variantId, representation.width, representation.height, canonical(representation.geometry), digest(representation.geometry)])
  }
  for (const terminal of revision.terminals) await connection.execute('INSERT INTO component_terminals (revision_id,terminal_id,domain,interface_id,direction,role_name,properties_json) VALUES (?,?,?,?,?,?,?)', [revision.revisionId, terminal.terminalId, terminal.domain, terminal.interfaceId, terminal.direction, terminal.roleName, canonical(terminal.properties)])
  for (const representation of revision.representations) for (const position of representation.positions) await connection.execute('INSERT INTO component_terminal_positions (revision_id,representation_id,terminal_id,x,y) VALUES (?,?,?,?,?)', [revision.revisionId, representation.representationId, position.terminalId, position.x, position.y])
  for (const state of revision.states) await connection.execute('INSERT INTO component_operational_states (revision_id,state_id,label,state_kind,is_initial,state_json) VALUES (?,?,?,?,?,?)', [revision.revisionId, state.stateId, state.label, state.kind, state.initial, canonical(state.data)])
  for (const transition of revision.transitions) await connection.execute('INSERT INTO component_state_transitions (revision_id,transition_id,from_state_id,to_state_id,transition_json) VALUES (?,?,?,?,?)', [revision.revisionId, transition.transitionId, transition.fromStateId, transition.toStateId, canonical(transition.data)])
}

export function registerComponentRoutes(app: FastifyInstance, pool: Pool): void {
  // Consulta explícita de identidades; no aporta valores predeterminados si el almacén está vacío.
  app.get('/api/v1/components', async () => {
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT component_id,code,current_revision_id,row_version FROM component_definitions ORDER BY component_id',
    )
    return { components: rows.map((row) => ({ componentId: row.component_id, code: row.code, currentRevisionId: row.current_revision_id, rowVersion: Number(row.row_version) })) }
  })

  app.get<{ Params: { componentId: string } }>('/api/v1/components/:componentId', { schema: { params: { type: 'object', required: ['componentId'], properties: { componentId: id } } } }, async (request, reply) => {
    const [rows] = await pool.execute<RowDataPacket[]>('SELECT component_id,code,current_revision_id,row_version FROM component_definitions WHERE component_id=?', [request.params.componentId])
    if (!rows.length) return reply.code(404).send({ error: 'NOT_FOUND', message: 'No existe esa definición.' })
    const row = rows[0]!
    return { componentId: row.component_id, code: row.code, currentRevisionId: row.current_revision_id, rowVersion: Number(row.row_version) }
  })

  app.post<{ Body: ComponentInput }>('/api/v1/components', { schema: { body: bodySchema } }, async (request, reply) => {
    if (request.body.expectedRowVersion !== undefined) return reply.code(400).send({ error:'INVALID_REQUEST', message:'No se acepta versión esperada al crear identidad.' })
    const { componentId, code, revision } = request.body
    if (revision.revisionNumber !== 1) return reply.code(422).send({ error:'REVISION_SEQUENCE', message:'La revisión inicial debe ser 1.' })
    const receipt = await inTransaction(pool, async (connection) => {
      await connection.execute('INSERT INTO component_definitions (component_id,code,current_revision_id,row_version) VALUES (?,?,NULL,1)', [componentId, code])
      await insertRevision(connection, componentId, revision)
      const [updated] = await connection.execute('UPDATE component_definitions SET current_revision_id=?,row_version=row_version+1 WHERE component_id=? AND row_version=1', [revision.revisionId, componentId])
      if (!('affectedRows' in updated) || updated.affectedRows !== 1) throw new Error('Conflicto al fijar la revisión vigente.')
      const contentSha256 = digest({ componentId, code, revision })
      await connection.execute('INSERT INTO change_history (aggregate_type,aggregate_id,action,occurred_at,change_json) VALUES (?,?,?,UTC_TIMESTAMP(6),?)', ['component',componentId,'create',canonical({ revisionId: revision.revisionId, contentSha256 })])
      return { aggregateId: componentId, rowVersion: 2, savedAt: new Date().toISOString(), contentSha256 }
    })
    return reply.code(201).send(receipt)
  })

  app.post<{ Params:{componentId:string}; Body:ComponentInput }>('/api/v1/components/:componentId/revisions', { schema: { params:{type:'object',required:['componentId'],properties:{componentId:id}}, body:bodySchema } }, async (request, reply) => {
    const { componentId } = request.params
    if (request.body.componentId !== componentId) return reply.code(400).send({ error:'INVALID_REQUEST', message:'El componente del cuerpo no coincide con la ruta.' })
    const { expectedRowVersion, revision } = request.body
    if (!expectedRowVersion) return reply.code(428).send({ error:'EXPECTED_VERSION_REQUIRED', message:'Indica la versión leída antes de guardar.' })
    const receipt = await inTransaction(pool, async (connection) => {
      const [rows] = await connection.execute<RowDataPacket[]>('SELECT row_version FROM component_definitions WHERE component_id=? FOR UPDATE', [componentId])
      const current = rows[0] as (RowDataPacket & { row_version:number }) | undefined
      if (!current) return null
      if (Number(current.row_version) !== expectedRowVersion) throw Object.assign(new Error('La definición cambió desde la lectura.'), { code:'VERSION_CONFLICT' })
      const [maxRows] = await connection.execute<RowDataPacket[]>('SELECT COALESCE(MAX(revision_number),0) AS last_revision FROM component_revisions WHERE component_id=?', [componentId])
      if (revision.revisionNumber !== Number((maxRows[0] as RowDataPacket & {last_revision:number}).last_revision)+1) throw Object.assign(new Error('El número de revisión no es el siguiente.'), { code:'REVISION_SEQUENCE' })
      await insertRevision(connection, componentId, revision)
      const [updated] = await connection.execute('UPDATE component_definitions SET current_revision_id=?,row_version=row_version+1 WHERE component_id=? AND row_version=?', [revision.revisionId, componentId, expectedRowVersion])
      if (!('affectedRows' in updated) || updated.affectedRows !== 1) throw Object.assign(new Error('Conflicto optimista.'), { code:'VERSION_CONFLICT' })
      const contentSha256 = digest({ componentId, revision })
      await connection.execute('INSERT INTO change_history (aggregate_type,aggregate_id,action,occurred_at,change_json) VALUES (?,?,?,UTC_TIMESTAMP(6),?)', ['component',componentId,'append-revision',canonical({ revisionId:revision.revisionId,contentSha256 })])
      return { aggregateId:componentId,rowVersion:expectedRowVersion+1,savedAt:new Date().toISOString(),contentSha256 }
    })
    if (!receipt) return reply.code(404).send({ error:'NOT_FOUND', message:'No existe esa definición.' })
    return reply.code(201).send(receipt)
  })

  app.get<{ Params:{componentId:string;revisionId:string} }>('/api/v1/components/:componentId/revisions/:revisionId', { schema:{params:{type:'object',required:['componentId','revisionId'],properties:{componentId:id,revisionId:id}}} }, async (request, reply) => {
    const { componentId,revisionId } = request.params
    const [revisionRows] = await pool.execute<RowDataPacket[]>('SELECT revision_id,revision_number,version_label,lifecycle,metadata_json,created_at FROM component_revisions WHERE component_id=? AND revision_id=?', [componentId,revisionId])
    if (!revisionRows.length) return reply.code(404).send({ error:'NOT_FOUND',message:'No existe esa revisión.' })
    const [representationRows] = await pool.execute<RowDataPacket[]>('SELECT representation_id,symbol_level,variant_id,width,height,geometry_json,geometry_sha256 FROM component_representations WHERE component_id=? AND revision_id=? ORDER BY symbol_level,variant_id', [componentId,revisionId])
    const [terminalRows] = await pool.execute<RowDataPacket[]>('SELECT terminal_id,domain,interface_id,direction,role_name,properties_json FROM component_terminals WHERE revision_id=? ORDER BY terminal_id', [revisionId])
    const [positionRows] = await pool.execute<RowDataPacket[]>('SELECT representation_id,terminal_id,x,y FROM component_terminal_positions WHERE revision_id=? ORDER BY representation_id,terminal_id', [revisionId])
    const [stateRows] = await pool.execute<RowDataPacket[]>('SELECT state_id,label,state_kind,is_initial,state_json FROM component_operational_states WHERE revision_id=? ORDER BY state_id', [revisionId])
    const [transitionRows] = await pool.execute<RowDataPacket[]>('SELECT transition_id,from_state_id,to_state_id,transition_json FROM component_state_transitions WHERE revision_id=? ORDER BY transition_id', [revisionId])
    const unpack = (value: unknown) => typeof value === 'string' ? JSON.parse(value) : value
    return { ...revisionRows[0], metadata:unpack((revisionRows[0] as RowDataPacket & {metadata_json:unknown}).metadata_json), representations:representationRows.map((row) => ({...row,geometry:unpack((row as RowDataPacket & {geometry_json:unknown}).geometry_json)})), terminals:terminalRows.map((row) => ({...row,properties:unpack((row as RowDataPacket & {properties_json:unknown}).properties_json)})), positions:positionRows, states:stateRows.map((row) => ({...row,data:unpack((row as RowDataPacket & {state_json:unknown}).state_json)})), transitions:transitionRows.map((row) => ({...row,data:unpack((row as RowDataPacket & {transition_json:unknown}).transition_json)})) }
  })
}
