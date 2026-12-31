import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { parseConfig } from '../../src/config/env.js'
import { createPool } from '../../src/db/pool.js'
import { buildServer } from '../../src/server.js'
import type { ApiConfig } from '../../src/config/env.js'

const enabled=process.env.RUN_MARIADB_INTEGRATION==='true'
const suite=enabled?describe:describe.skip
let config:ApiConfig
let app:FastifyInstance
let pool:ReturnType<typeof createPool>
const suffix=crypto.randomUUID().replaceAll('-','')
const componentId=`db02test-component-${suffix}`
const revision1=`${componentId}-r1`
const revision2=`${componentId}-r2`
const representation1=`${componentId}-L3-r1`
const representation2=`${componentId}-L3-r2`
const libraryId=`db02test-library-${suffix}`
const categoryA=`db02test-category-a-${suffix}`
const categoryB=`db02test-category-b-${suffix}`
const documentId=`db02test-document-${suffix}`
const projectId=`db02test-project-${suffix}`
const sheetId=`db02test-sheet-${suffix}`

function revision(revisionId:string,revisionNumber:number,representationId:string,geometry:Record<string,unknown>){return {revisionId,revisionNumber,versionLabel:`0.${revisionNumber}.0`,lifecycle:'draft',metadata:{name:'Synthetic pump symbol',synthetic:true,revisionNumber},representations:[{representationId,level:3 as const,variantId:`L3-r${revisionNumber}`,width:80,height:50,geometry,positions:[{terminalId:'P1',x:0,y:25},{terminalId:'P2',x:80,y:25}]}],terminals:[{terminalId:'P1',domain:'hydraulic',interfaceId:'hydraulic_line',direction:'passive',roleName:'inlet',properties:{label:'P1',synthetic:true}},{terminalId:'P2',domain:'hydraulic',interfaceId:'hydraulic_line',direction:'passive',roleName:'outlet',properties:{label:'P2',synthetic:true}}],states:[{stateId:'off',label:'Off',kind:'discrete',initial:true,data:{synthetic:true}},{stateId:'on',label:'On',kind:'discrete',initial:false,data:{synthetic:true}}],transitions:[{transitionId:`${revisionId}-turn-on`,fromStateId:'off',toStateId:'on',data:{command:'test-only'}}]}}

suite('MariaDB 11.4.9 integration DB-02 (synthetic records only)',()=>{
  beforeAll(async()=>{
    config=parseConfig(process.env)
    pool=createPool(config)
    const server=await buildServer({env:process.env,pool,strictDatabase:true})
    app=server.app
    await app.ready()
    const [identityRows]=await pool.query<any[]>('SELECT CURRENT_USER() AS user, DATABASE() AS db, @@port AS port')
    expect(identityRows[0].db).toBe('aerocircuit_studio_test')
    expect(identityRows[0].port).toBe(3307)
    expect(identityRows[0].user).toContain('aerocircuit_app')
    const [grantRows]=await pool.query<any[]>('SHOW GRANTS')
    const grants=grantRows.map((row)=>String(Object.values(row)[0])).join('\n')
    expect(grants).toContain('aerocircuit_studio_test')
    expect(grants).not.toMatch(/GRANT ALL PRIVILEGES ON \*\.\*/i)
  },30000)
  afterAll(async()=>{await app?.close()})

  it('guarda componente, geometría/terminales/estados y conserva revisión anterior byte-equivalente',async()=>{
    const first=revision(revision1,1,representation1,{path:'M 0 25 L 40 0 L 80 25 L 40 50 Z',primitives:[{id:'body',type:'polyline',points:[0,25,40,0,80,25,40,50]}]})
    const create=await app.inject({method:'POST',url:'/api/v1/components',payload:{componentId,code:`DB02TEST-${suffix}`,revision:first}})
    expect(create.statusCode).toBe(201)
    const firstReceipt=create.json()
    expect(firstReceipt.rowVersion).toBe(2)
    first.terminals[0]!.roleName='reviewed inlet'
    const editDraft=await app.inject({method:'PUT',url:`/api/v1/components/${componentId}/revisions/${revision1}/draft`,payload:{componentId,code:`DB02TEST-${suffix}`,expectedRowVersion:2,revision:first}})
    expect(editDraft.statusCode).toBe(200)
    expect(editDraft.json().rowVersion).toBe(3)
    const [revisionCountAfterDraftEdit]=await pool.execute<any[]>('SELECT COUNT(*) AS count FROM component_revisions WHERE component_id=?',[componentId])
    expect(Number(revisionCountAfterDraftEdit[0].count)).toBe(1)
    const [draftEditRows]=await pool.execute<any[]>('SELECT role_name FROM component_terminals WHERE revision_id=? AND terminal_id=\'P1\'',[revision1])
    expect(draftEditRows[0].role_name).toBe('reviewed inlet')
    first.representations[0]!.geometry={path:'M 0 25 H 80',primitives:[{id:'editable-line',type:'line',points:[0,25,80,25]}]}
    const secondDraftEdit=await app.inject({method:'PUT',url:`/api/v1/components/${componentId}/revisions/${revision1}/draft`,payload:{componentId,code:`DB02TEST-${suffix}`,expectedRowVersion:3,revision:first}})
    expect(secondDraftEdit.statusCode).toBe(200)
    expect(secondDraftEdit.json().rowVersion).toBe(4)
    const [revisionCountAfterSecondDraftEdit]=await pool.execute<any[]>('SELECT COUNT(*) AS count FROM component_revisions WHERE component_id=?',[componentId])
    expect(Number(revisionCountAfterSecondDraftEdit[0].count)).toBe(1)
    const recovered1=await app.inject({method:'GET',url:`/api/v1/components/${componentId}/revisions/${revision1}`})
    expect(recovered1.statusCode).toBe(200)
    expect(recovered1.json().representations[0].geometry).toEqual(first.representations[0].geometry)
    expect(recovered1.json().terminals.map((item:any)=>item.terminal_id)).toEqual(['P1','P2'])
    expect(recovered1.json().positions.map((item:any)=>[item.terminal_id,Number(item.x),Number(item.y)])).toEqual([['P1',0,25],['P2',80,25]])
    const second=revision(revision2,2,representation2,{path:'M 0 25 H 80',primitives:[{id:'line',type:'line',points:[0,25,80,25]}]})
    const append=await app.inject({method:'POST',url:`/api/v1/components/${componentId}/revisions`,payload:{componentId,code:`DB02TEST-${suffix}`,expectedRowVersion:4,revision:second}})
    expect(append.statusCode).toBe(201)
    expect(append.json().rowVersion).toBe(5)
    const stillFirst=await app.inject({method:'GET',url:`/api/v1/components/${componentId}/revisions/${revision1}`})
    expect(stillFirst.json().representations[0].geometry).toEqual(first.representations[0].geometry)
    const listed=await app.inject({method:'GET',url:'/api/v1/components'})
    expect(listed.statusCode).toBe(200)
    expect(listed.json().components).toContainEqual({componentId,code:`DB02TEST-${suffix}`,currentRevisionId:revision2,rowVersion:5})
    const current=await app.inject({method:'POST',url:`/api/v1/components/${componentId}/revisions`,payload:{componentId,code:`DB02TEST-${suffix}`,expectedRowVersion:2,revision:revision(`${componentId}-r3`,3,`${componentId}-L3-r3`,{path:'M 0 0'} )}})
    expect(current.statusCode).toBe(409)
    const [countRows]=await pool.execute<any[]>('SELECT COUNT(*) AS count FROM component_revisions WHERE component_id=?',[componentId])
    expect(Number(countRows[0].count)).toBe(2)
    expect(firstReceipt.contentSha256).toMatch(/^[a-f0-9]{64}$/)

    await pool.execute('UPDATE component_revisions SET lifecycle=\'published\' WHERE revision_id=?',[revision1])
    await expect(pool.execute('UPDATE component_revisions SET lifecycle=\'draft\' WHERE revision_id=?',[revision1])).rejects.toMatchObject({code:'ER_SIGNAL_EXCEPTION'})
    await expect(pool.execute('DELETE FROM component_revisions WHERE revision_id=?',[revision1])).rejects.toMatchObject({code:'ER_SIGNAL_EXCEPTION'})

    const guardedOperations=[
      ['component_representations','UPDATE component_representations SET width=width WHERE representation_id=?',[representation1],'INSERT INTO component_representations(representation_id,component_id,revision_id,symbol_level,variant_id,width,height,geometry_json,geometry_sha256) VALUES(?,?,?,3,?,80,50,?,?)',[`${representation1}-extra`,componentId,revision1,`${representation1}-extra-variant`,'{}','0'.repeat(64)]],
      ['component_terminals','UPDATE component_terminals SET role_name=role_name WHERE revision_id=? AND terminal_id=\'P1\'',[revision1],'INSERT INTO component_terminals(revision_id,terminal_id,domain,interface_id,direction,role_name,properties_json) VALUES(?,\'P3\',\'hydraulic\',\'hydraulic_line\',\'passive\',\'test\',\'{}\')',[revision1]],
      ['component_terminal_positions','UPDATE component_terminal_positions SET x=x WHERE revision_id=? AND representation_id=? AND terminal_id=\'P1\'',[revision1,representation1],'INSERT INTO component_terminal_positions(revision_id,representation_id,terminal_id,x,y) VALUES(?,?,\'P1\',1,1)',[revision1,representation1]],
      ['component_operational_states','UPDATE component_operational_states SET label=label WHERE revision_id=? AND state_id=\'off\'',[revision1],'INSERT INTO component_operational_states(revision_id,state_id,label,state_kind,is_initial,state_json) VALUES(?,\'test-state\',\'Test\',\'discrete\',FALSE,\'{}\')',[revision1]],
      ['component_state_transitions','UPDATE component_state_transitions SET transition_json=transition_json WHERE revision_id=? AND transition_id=?',[revision1,`${revision1}-turn-on`],'INSERT INTO component_state_transitions(revision_id,transition_id,from_state_id,to_state_id,transition_json) VALUES(?,?,\'off\',\'on\',\'{}\')',[revision1,`${revision1}-test-transition`]],
    ] as const
    for(const [table,updateSql,updateParams,insertSql,insertParams] of guardedOperations){
      await expect(pool.execute(updateSql,updateParams)).rejects.toMatchObject({code:'ER_SIGNAL_EXCEPTION'})
      await expect(pool.execute(insertSql,insertParams)).rejects.toMatchObject({code:'ER_SIGNAL_EXCEPTION'})
      const deleteSql=table==='component_representations'?'DELETE FROM component_representations WHERE representation_id=?':table==='component_terminals'?'DELETE FROM component_terminals WHERE revision_id=? AND terminal_id=\'P1\'':table==='component_terminal_positions'?'DELETE FROM component_terminal_positions WHERE revision_id=? AND representation_id=? AND terminal_id=\'P1\'':table==='component_operational_states'?'DELETE FROM component_operational_states WHERE revision_id=? AND state_id=\'off\'':'DELETE FROM component_state_transitions WHERE revision_id=? AND transition_id=?'
      const deleteParams=table==='component_representations'?[representation1]:table==='component_terminal_positions'?[revision1,representation1]:table==='component_state_transitions'?[revision1,`${revision1}-turn-on`]:[revision1]
      await expect(pool.execute(deleteSql,deleteParams)).rejects.toMatchObject({code:'ER_SIGNAL_EXCEPTION'})
    }
  })

  it('organiza el mismo componente en categorías sin alterar identidad y detecta versión concurrente',async()=>{
    const created=await app.inject({method:'POST',url:'/api/v1/libraries',payload:{libraryId,name:`Synthetic library ${suffix}`}})
    expect(created.statusCode).toBe(201)
    for(const [categoryId,name] of [[categoryA,'Hydraulic test'],[categoryB,'Bench test']]){
      const response=await app.inject({method:'POST',url:`/api/v1/libraries/${libraryId}/categories`,payload:{categoryId,name}})
      expect(response.statusCode).toBe(201)
    }
    for(const categoryId of [categoryA,categoryB]){
      const response=await app.inject({method:'POST',url:'/api/v1/library-memberships',payload:{componentId,libraryId,categoryId}})
      expect(response.statusCode).toBe(201)
    }
    const rename=await app.inject({method:'PATCH',url:`/api/v1/categories/${categoryA}`,payload:{name:'Hydraulic review',expectedRowVersion:1}})
    expect(rename.statusCode).toBe(200)
    const stale=await app.inject({method:'PATCH',url:`/api/v1/categories/${categoryA}`,payload:{name:'Stale write',expectedRowVersion:1}})
    expect(stale.statusCode).toBe(409)
    const [rows]=await pool.execute<any[]>('SELECT component_id,COUNT(*) AS memberships FROM library_memberships WHERE component_id=? AND library_id=? GROUP BY component_id',[componentId,libraryId])
    expect(rows[0].component_id).toBe(componentId)
    expect(Number(rows[0].memberships)).toBe(2)
    const [definition]=await pool.execute<any[]>('SELECT current_revision_id,row_version FROM component_definitions WHERE component_id=?',[componentId])
    expect(definition[0].current_revision_id).toBe(revision2)
    const registry=await app.inject({method:'GET',url:'/api/v1/libraries'})
    expect(registry.statusCode).toBe(200)
    expect(registry.json()).toMatchObject({schemaVersion:1,libraries:expect.arrayContaining([expect.objectContaining({id:libraryId})]),categories:expect.arrayContaining([expect.objectContaining({id:categoryA,parentId:null}),expect.objectContaining({id:categoryB,parentId:null})]),memberships:expect.arrayContaining([expect.objectContaining({symbolDefinitionId:componentId,libraryId,categoryId:categoryA}),expect.objectContaining({symbolDefinitionId:componentId,libraryId,categoryId:categoryB})])})
  })

  it('guarda el documento JSON v1 con referencias, instancias y terminales; un endpoint inválido revierte todo',async()=>{
    const snapshot={schemaVersion:1,id:documentId,title:'Synthetic schematic',drawingLevel:3,activeSheetId:sheetId,sheets:[{id:sheetId,name:'Test sheet',drawingLevel:3,pageSize:{width:800,height:600}}],graph:{cells:[]},sheetGraphs:{[sheetId]:{cells:[]}},componentInstances:[{id:`${documentId}-instance`,definitionId:componentId,tag:'T-01',x:10,y:20,rotation:0,propertyOverrides:{},definitionRevisionId:revision2,symbolLevel:3,symbolVariantId:'L3-r2'}],sheetComponentInstances:{[sheetId]:[]},connections:[{id:`${documentId}-wire`,source:{elementId:`${documentId}-instance`,portId:'P1'},target:{elementId:`${documentId}-instance`,portId:'P2'},domain:'hydraulic',interfaceId:'hydraulic_line',route:'orthogonal'}],sheetConnections:{[sheetId]:[]},technicalReferences:[]}
    const payload={projectId,projectTitle:'Synthetic project',documentId,title:'Synthetic schematic',schemaVersion:1 as const,status:'saved' as const,activeSheetId:sheetId,drawingLevel:3 as const,snapshot,ataCodes:['29'],sheets:[{sheetId,name:'Test sheet',drawingLevel:3 as const,width:800,height:600,graph:{cells:[]},instances:[{instanceId:`${documentId}-instance`,componentId,revisionId:revision2,representationId:representation2,tag:'T-01',transform:{x:10,y:20,rotation:0},propertyOverrides:{},snapshot:{definitionId:componentId,revisionId:revision2,representationId:representation2,ports:['P1','P2']},terminals:[{terminalId:'P1',snapshot:{domain:'hydraulic',interfaceId:'hydraulic_line'}},{terminalId:'P2',snapshot:{domain:'hydraulic',interfaceId:'hydraulic_line'}}]}],junctions:[],connections:[{connectionId:`${documentId}-wire`,domain:'hydraulic',interfaceId:'hydraulic_line',geometry:{route:'orthogonal',points:[[10,20],[20,20]]},endpoints:[{instanceId:`${documentId}-instance`,terminalId:'P1'},{instanceId:`${documentId}-instance`,terminalId:'P2'}]}]}],references:[{referenceId:`${documentId}-ref`,pageNumber:1,region:'synthetic-region',note:'Synthetic test reference',provenance:{synthetic:true}}]}
    const invalid=structuredClone(payload);invalid.documentId=`${documentId}-invalid`;invalid.projectId=`${projectId}-invalid`;invalid.snapshot={...snapshot,id:invalid.documentId};invalid.sheets[0]!.sheetId=`${sheetId}-invalid`;invalid.sheets[0]!.instances[0]!.instanceId=`${documentId}-invalid-instance`;invalid.sheets[0]!.connections[0]!.endpoints[0]={instanceId:`${documentId}-invalid-instance`,terminalId:'MISSING'}
    const failed=await app.inject({method:'POST',url:'/api/v1/documents',payload:invalid})
    expect(failed.statusCode).toBe(422)
    const [rolledBack]=await pool.execute<any[]>('SELECT COUNT(*) AS count FROM projects WHERE project_id=?',[invalid.projectId])
    expect(Number(rolledBack[0].count)).toBe(0)
    const saved=await app.inject({method:'POST',url:'/api/v1/documents',payload})
    expect(saved.statusCode).toBe(201)
    expect(saved.json().contentSha256).toMatch(/^[a-f0-9]{64}$/)
    const [connectionRows]=await pool.execute<any[]>('SELECT ce.connection_id,ce.endpoint_order,ce.instance_id,ce.terminal_id FROM connection_endpoints ce JOIN connection_instances ci ON ci.connection_id=ce.connection_id WHERE ci.sheet_id=? ORDER BY ce.endpoint_order',[sheetId])
    expect(connectionRows.map((row:any)=>row.terminal_id)).toEqual(['P1','P2'])
    expect(connectionRows.every((row:any)=>row.instance_id===`${documentId}-instance`)).toBe(true)
    await app.close()
    pool=createPool(config)
    app=(await buildServer({env:process.env,pool,strictDatabase:true})).app
    const recovered=await app.inject({method:'GET',url:`/api/v1/documents/${documentId}`})
    expect(recovered.statusCode).toBe(200)
    expect(recovered.json().snapshot).toEqual(snapshot)
    expect(recovered.json().ataCodes).toEqual(['29'])
    const recoveredRevision=await app.inject({method:'GET',url:`/api/v1/components/${componentId}/revisions/${revision2}`})
    expect(recoveredRevision.json().representations[0].geometry).toEqual({path:'M 0 25 H 80',primitives:[{id:'line',type:'line',points:[0,25,80,25]}]})
    await pool.execute('UPDATE component_revisions SET lifecycle=\'published\' WHERE revision_id=?',[revision2])
    const publishedRevision=revision(revision2,2,representation2,{path:'M 0 0',primitives:[]})
    const blockedPublishedEdit=await app.inject({method:'PUT',url:`/api/v1/components/${componentId}/revisions/${revision2}/draft`,payload:{componentId,code:`DB02TEST-${suffix}`,expectedRowVersion:5,revision:publishedRevision}})
    expect(blockedPublishedEdit.statusCode).toBe(409)
    const remainsPublished=await app.inject({method:'GET',url:`/api/v1/components/${componentId}/revisions/${revision2}`})
    expect(remainsPublished.json().lifecycle).toBe('published')
    expect(remainsPublished.json().representations[0].geometry).toEqual({path:'M 0 25 H 80',primitives:[{id:'line',type:'line',points:[0,25,80,25]}]})
  })

  it('devuelve 503 ante conexión MariaDB real rechazada sin fallback de catálogo',async()=>{
    const wrongPortPool=createPool({...config,dbPort:33997})
    const offline=(await buildServer({env:process.env,pool:wrongPortPool,strictDatabase:false})).app
    const ready=await offline.inject({method:'GET',url:'/health/ready'})
    expect(ready.statusCode).toBe(503)
    expect(ready.json()).toEqual({status:'unavailable',error:'DATABASE_UNAVAILABLE'})
    await offline.close()
  })
})
