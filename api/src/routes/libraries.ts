import type { FastifyInstance } from 'fastify'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { inTransaction } from '../services/transaction.js'

const id={type:'string',minLength:1,maxLength:191} as const
const name={type:'string',minLength:1,maxLength:191} as const
export function registerLibraryRoutes(app:FastifyInstance,pool:Pool):void {
  app.get('/api/v1/libraries', async () => {
    const [libraries] = await pool.execute<RowDataPacket[]>('SELECT library_id,name,description,status FROM libraries ORDER BY library_id')
    const [categories] = await pool.execute<RowDataPacket[]>('SELECT category_id,library_id,parent_id,name,sort_order FROM library_categories ORDER BY library_id,sort_order,category_id')
    const [memberships] = await pool.execute<RowDataPacket[]>('SELECT component_id,library_id,category_id FROM library_memberships ORDER BY component_id,library_id,category_id')
    return {
      schemaVersion: 1,
      // El esquema vigente no almacena orden explícito de bibliotecas; el índice estable por ID es solo orden de presentación.
      libraries: libraries.map((row, order) => ({ id: row.library_id, name: row.name, description: row.description, status: row.status, order })),
      categories: categories.map((row) => ({ id: row.category_id, libraryId: row.library_id, parentId: row.parent_id, name: row.name, order: Number(row.sort_order) })),
      memberships: memberships.map((row) => ({ symbolDefinitionId: row.component_id, libraryId: row.library_id, categoryId: row.category_id })),
    }
  })

  app.post<{Body:{libraryId:string;name:string;description?:string|null}}>('/api/v1/libraries',{schema:{body:{type:'object',additionalProperties:false,required:['libraryId','name'],properties:{libraryId:id,name,description:{type:['string','null'],maxLength:4000}}}}},async(request,reply)=>{
    await inTransaction(pool,async(connection)=>{
      await connection.execute('INSERT INTO libraries(library_id,name,description,status,row_version) VALUES(?,?,?,\'active\',1)',[request.body.libraryId,request.body.name.trim(),request.body.description??null])
      await connection.execute('INSERT INTO change_history(aggregate_type,aggregate_id,action,occurred_at,change_json) VALUES(?,?,?,UTC_TIMESTAMP(6),?)',['library',request.body.libraryId,'create',JSON.stringify({name:request.body.name.trim()})])
    })
    return reply.code(201).send({libraryId:request.body.libraryId,rowVersion:1})
  })
  app.post<{Params:{libraryId:string};Body:{categoryId:string;parentId?:string|null;name:string;sortOrder?:number}}>('/api/v1/libraries/:libraryId/categories',{schema:{params:{type:'object',required:['libraryId'],properties:{libraryId:id}},body:{type:'object',additionalProperties:false,required:['categoryId','name'],properties:{categoryId:id,parentId:{type:['string','null'],maxLength:191},name,sortOrder:{type:'integer'}}}}},async(request,reply)=>{
    await inTransaction(pool,async(connection)=>{
      await connection.execute('INSERT INTO library_categories(category_id,library_id,parent_id,name,sort_order,row_version) VALUES(?,?,?,?,?,1)',[request.body.categoryId,request.params.libraryId,request.body.parentId??null,request.body.name.trim(),request.body.sortOrder??0])
      await connection.execute('INSERT INTO change_history(aggregate_type,aggregate_id,action,occurred_at,change_json) VALUES(?,?,?,UTC_TIMESTAMP(6),?)',['library-category',request.body.categoryId,'create',JSON.stringify({libraryId:request.params.libraryId,parentId:request.body.parentId??null,name:request.body.name.trim()})])
    })
    return reply.code(201).send({categoryId:request.body.categoryId,rowVersion:1})
  })
  app.patch<{Params:{categoryId:string};Body:{name:string;expectedRowVersion:number}}>('/api/v1/categories/:categoryId',{schema:{params:{type:'object',required:['categoryId'],properties:{categoryId:id}},body:{type:'object',additionalProperties:false,required:['name','expectedRowVersion'],properties:{name,expectedRowVersion:{type:'integer',minimum:1}}}}},async(request,reply)=>{
    const result=await inTransaction(pool,async(connection)=>{
      const [updated]=await connection.execute('UPDATE library_categories SET name=?,row_version=row_version+1 WHERE category_id=? AND row_version=?',[request.body.name.trim(),request.params.categoryId,request.body.expectedRowVersion])
      if(!('affectedRows' in updated)||updated.affectedRows!==1){const [rows]=await connection.execute<RowDataPacket[]>('SELECT category_id FROM library_categories WHERE category_id=?',[request.params.categoryId]);return rows.length?{conflict:true}:{conflict:false}}
      await connection.execute('INSERT INTO change_history(aggregate_type,aggregate_id,action,occurred_at,change_json) VALUES(?,?,?,UTC_TIMESTAMP(6),?)',['library-category',request.params.categoryId,'rename',JSON.stringify({name:request.body.name.trim(),expectedRowVersion:request.body.expectedRowVersion})])
      return {conflict:null}
    })
    if(result.conflict===false)return reply.code(404).send({error:'NOT_FOUND',message:'No existe esa categoría.'})
    if(result.conflict===true)return reply.code(409).send({error:'VERSION_CONFLICT',message:'La categoría cambió desde la lectura.'})
    return {categoryId:request.params.categoryId,rowVersion:request.body.expectedRowVersion+1}
  })
  app.post<{Body:{componentId:string;libraryId:string;categoryId?:string|null}}>('/api/v1/library-memberships',{schema:{body:{type:'object',additionalProperties:false,required:['componentId','libraryId'],properties:{componentId:id,libraryId:id,categoryId:{type:['string','null'],maxLength:191}}}}},async(request,reply)=>{
    await inTransaction(pool,async(connection)=>{
      await connection.execute('INSERT INTO library_memberships(component_id,library_id,category_id) VALUES(?,?,?)',[request.body.componentId,request.body.libraryId,request.body.categoryId??null])
      await connection.execute('INSERT INTO change_history(aggregate_type,aggregate_id,action,occurred_at,change_json) VALUES(?,?,?,UTC_TIMESTAMP(6),?)',['library-membership',request.body.componentId,'associate',JSON.stringify({libraryId:request.body.libraryId,categoryId:request.body.categoryId??null})])
    })
    return reply.code(201).send({componentId:request.body.componentId,libraryId:request.body.libraryId,categoryId:request.body.categoryId??null})
  })
}
