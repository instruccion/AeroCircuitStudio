import { createHash } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import type { RowDataPacket } from 'mysql2/promise'
import type { Pool } from 'mysql2/promise'
import { inTransaction } from '../services/transaction.js'

const id={type:'string',minLength:1,maxLength:191} as const
const obj={type:'object',additionalProperties:true} as const
interface Endpoint { instanceId?:string;terminalId?:string;junctionId?:string }
interface DocumentInput {
  projectId:string;projectTitle:string;documentId:string;title:string;schemaVersion:1;status:'draft'|'saved';activeSheetId:string;drawingLevel?:1|2|3
  snapshot:Record<string,unknown>;ataCodes:string[]
  sheets:Array<{sheetId:string;name:string;drawingLevel?:1|2|3;width:number;height:number;graph:Record<string,unknown>;instances:Array<{instanceId:string;componentId:string;revisionId:string;representationId:string;tag:string;transform:Record<string,unknown>;propertyOverrides:Record<string,unknown>;snapshot:Record<string,unknown>;terminals:Array<{terminalId:string;snapshot:Record<string,unknown>}>}>;junctions:Array<{junctionId:string;domain:string;position:Record<string,unknown>}>;connections:Array<{connectionId:string;domain:string;interfaceId:string;geometry:Record<string,unknown>;endpoints:Endpoint[]}>}>
  references:Array<{referenceId:string;sourceUri?:string|null;pageNumber?:number|null;region?:string|null;note:string;provenance:Record<string,unknown>}>
}
const sheetSchema={type:'object',additionalProperties:false,required:['sheetId','name','width','height','graph','instances','junctions','connections'],properties:{sheetId:id,name:{type:'string',minLength:1,maxLength:255},drawingLevel:{type:'integer',enum:[1,2,3]},width:{type:'number',exclusiveMinimum:0},height:{type:'number',exclusiveMinimum:0},graph:obj,instances:{type:'array',items:{type:'object',additionalProperties:false,required:['instanceId','componentId','revisionId','representationId','tag','transform','propertyOverrides','snapshot','terminals'],properties:{instanceId:id,componentId:id,revisionId:id,representationId:id,tag:{type:'string',maxLength:191},transform:obj,propertyOverrides:obj,snapshot:obj,terminals:{type:'array',items:{type:'object',additionalProperties:false,required:['terminalId','snapshot'],properties:{terminalId:id,snapshot:obj}}}}}},junctions:{type:'array',items:{type:'object',additionalProperties:false,required:['junctionId','domain','position'],properties:{junctionId:id,domain:{type:'string',maxLength:64},position:obj}}},connections:{type:'array',items:{type:'object',additionalProperties:false,required:['connectionId','domain','interfaceId','geometry','endpoints'],properties:{connectionId:id,domain:{type:'string',maxLength:64},interfaceId:{type:'string',maxLength:191},geometry:obj,endpoints:{type:'array',minItems:2,items:{type:'object',additionalProperties:false,properties:{instanceId:id,terminalId:id,junctionId:id},oneOf:[{required:['instanceId','terminalId']},{required:['junctionId']}]}}}}}}} as const
const schema={type:'object',additionalProperties:false,required:['projectId','projectTitle','documentId','title','schemaVersion','status','activeSheetId','snapshot','ataCodes','sheets','references'],properties:{projectId:id,projectTitle:{type:'string',minLength:1,maxLength:255},documentId:id,title:{type:'string',minLength:1,maxLength:255},schemaVersion:{const:1},status:{type:'string',enum:['draft','saved']},activeSheetId:id,drawingLevel:{type:'integer',enum:[1,2,3]},snapshot:obj,ataCodes:{type:'array',items:{type:'string',maxLength:32}},sheets:{type:'array',minItems:1,items:sheetSchema},references:{type:'array',items:{type:'object',additionalProperties:false,required:['referenceId','note','provenance'],properties:{referenceId:id,sourceUri:{type:['string','null']},pageNumber:{type:['integer','null'],minimum:0},region:{type:['string','null'],maxLength:255},note:{type:'string'},provenance:obj}}}}} as const
const canonical=(value:unknown):string=>JSON.stringify(value,(_key,child:unknown)=>child&&typeof child==='object'&&!Array.isArray(child)?Object.fromEntries(Object.entries(child).sort(([a],[b])=>a.localeCompare(b))):child)
const sha=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex')

export function registerDocumentRoutes(app:FastifyInstance,pool:Pool):void {
  app.post<{Body:DocumentInput}>('/api/v1/documents',{schema:{body:schema}},async(request,reply)=>{
    const doc=request.body
    if(doc.snapshot.schemaVersion!==1||doc.snapshot.id!==doc.documentId||doc.snapshot.activeSheetId!==doc.activeSheetId||!Array.isArray(doc.snapshot.sheets)||!doc.snapshot.sheets.some((sheet)=>sheet&&typeof sheet==='object'&&(sheet as {id?:unknown}).id===doc.activeSheetId)) return reply.code(422).send({error:'DOCUMENT_SCHEMA',message:'El snapshot no cumple el contrato de proyecto JSON v1.'})
    if(new Set(doc.sheets.map((sheet)=>sheet.sheetId)).size!==doc.sheets.length||!doc.sheets.some((sheet)=>sheet.sheetId===doc.activeSheetId)) return reply.code(422).send({error:'DOCUMENT_SHEETS',message:'Las hojas deben ser únicas e incluir la hoja activa.'})
    const contentSha256=sha(doc.snapshot)
    const receipt=await inTransaction(pool,async(connection)=>{
      await connection.execute('INSERT INTO projects(project_id,title,row_version) VALUES(?,?,1)',[doc.projectId,doc.projectTitle])
      await connection.execute('INSERT INTO schematic_documents(document_id,project_id,title,schema_version,document_status,active_sheet_id,snapshot_json,row_version) VALUES(?,?,?,1,?,NULL,?,1)',[doc.documentId,doc.projectId,doc.title,doc.status,canonical(doc.snapshot)])
      for(const sheet of doc.sheets) await connection.execute('INSERT INTO schematic_sheets(sheet_id,document_id,sheet_name,drawing_level,page_width,page_height,graph_json,row_version) VALUES(?,?,?,?,?,?,?,1)',[sheet.sheetId,doc.documentId,sheet.name,sheet.drawingLevel??doc.drawingLevel??null,sheet.width,sheet.height,canonical(sheet.graph)])
      await connection.execute('UPDATE schematic_documents SET active_sheet_id=? WHERE document_id=?',[doc.activeSheetId,doc.documentId])
      for(const ata of [...new Set(doc.ataCodes)]) await connection.execute('INSERT INTO schematic_document_ata(document_id,ata_code) VALUES(?,?)',[doc.documentId,ata])
      for(const sheet of doc.sheets){
        for(const instance of sheet.instances){
          await connection.execute('INSERT INTO component_instances(instance_id,sheet_id,component_id,revision_id,representation_id,tag,transform_json,property_overrides_json,snapshot_json,row_version) VALUES(?,?,?,?,?,?,?,?,?,1)',[instance.instanceId,sheet.sheetId,instance.componentId,instance.revisionId,instance.representationId,instance.tag,canonical(instance.transform),canonical(instance.propertyOverrides),canonical(instance.snapshot)])
          for(const terminal of instance.terminals) await connection.execute('INSERT INTO component_instance_terminals(instance_id,terminal_id,revision_id,port_snapshot_json) VALUES(?,?,?,?)',[instance.instanceId,terminal.terminalId,instance.revisionId,canonical(terminal.snapshot)])
        }
        for(const junction of sheet.junctions) await connection.execute('INSERT INTO junctions(junction_id,sheet_id,domain,position_json) VALUES(?,?,?,?)',[junction.junctionId,sheet.sheetId,junction.domain,canonical(junction.position)])
        for(const connRecord of sheet.connections){
          if(connRecord.endpoints.length<2) throw Object.assign(new Error('Una conexión requiere al menos dos extremos.'),{code:'ER_CHECK_CONSTRAINT_VIOLATED'})
          await connection.execute('INSERT INTO connection_instances(connection_id,sheet_id,domain,interface_id,geometry_json,row_version) VALUES(?,?,?,?,?,1)',[connRecord.connectionId,sheet.sheetId,connRecord.domain,connRecord.interfaceId,canonical(connRecord.geometry)])
          for(let order=0;order<connRecord.endpoints.length;order++){const endpoint=connRecord.endpoints[order]!;await connection.execute('INSERT INTO connection_endpoints(connection_id,endpoint_order,sheet_id,instance_id,terminal_id,junction_id) VALUES(?,?,?,?,?,?)',[connRecord.connectionId,order,sheet.sheetId,endpoint.instanceId??null,endpoint.terminalId??null,endpoint.junctionId??null])}
        }
      }
      for(const reference of doc.references) await connection.execute('INSERT INTO document_references(reference_id,document_id,source_uri,page_number,region,note,provenance_json) VALUES(?,?,?,?,?,?,?)',[reference.referenceId,doc.documentId,reference.sourceUri??null,reference.pageNumber??null,reference.region??null,reference.note,canonical(reference.provenance)])
      await connection.execute('INSERT INTO change_history(aggregate_type,aggregate_id,action,occurred_at,change_json) VALUES(?,?,?,UTC_TIMESTAMP(6),?)',['schematic-document',doc.documentId,'create',canonical({status:doc.status,contentSha256})])
      return {aggregateId:doc.documentId,rowVersion:1,savedAt:new Date().toISOString(),contentSha256}
    })
    return reply.code(201).send(receipt)
  })
  app.get<{Params:{documentId:string}}>('/api/v1/documents/:documentId',{schema:{params:{type:'object',required:['documentId'],properties:{documentId:id}}}},async(request,reply)=>{
    const [rows]=await pool.execute<RowDataPacket[]>('SELECT document_id,project_id,title,schema_version,document_status,active_sheet_id,snapshot_json,row_version,updated_at FROM schematic_documents WHERE document_id=?',[request.params.documentId])
    if(!rows.length)return reply.code(404).send({error:'NOT_FOUND',message:'No existe el documento.'})
    const row=rows[0] as RowDataPacket & {snapshot_json:unknown}
    const snapshot=typeof row.snapshot_json==='string'?JSON.parse(row.snapshot_json):row.snapshot_json
    const [sheets]=await pool.execute<RowDataPacket[]>('SELECT sheet_id,sheet_name,drawing_level,page_width,page_height,graph_json FROM schematic_sheets WHERE document_id=? ORDER BY sheet_id',[request.params.documentId])
    const [ata]=await pool.execute<RowDataPacket[]>('SELECT ata_code FROM schematic_document_ata WHERE document_id=? ORDER BY ata_code',[request.params.documentId])
    const [references]=await pool.execute<RowDataPacket[]>('SELECT reference_id,source_uri,page_number,region,note,provenance_json FROM document_references WHERE document_id=? ORDER BY reference_id',[request.params.documentId])
    return {documentId:row.document_id,projectId:row.project_id,status:row.document_status,rowVersion:row.row_version,savedAt:row.updated_at,snapshot,sheets,ataCodes:ata.map((item)=>item.ata_code),references}
  })
}
