import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import * as shop4 from '../../../samples/shop4.cjs'
import * as shop5 from '../../../samples/shop5.cjs'
import reading4 from '../../../samples/reading4.cjs'
import reading5 from '../../../samples/reading5.cjs'
import * as store from '../../../samples/database.cjs'
import shop from '../../../samples/shop.json'
import reading from '../../../samples/reading.json'

export const runtime='nodejs'
export const maxDuration=30
const samples={shop:[shop,shop4,shop5],reading:[reading,reading4,reading5]}
const plain=v=>JSON.parse(JSON.stringify(v))
async function probe(sample,mod,{name,request}){
  const db=sample===shop?store.openStore():null
  const app=db?mod.createApp(db):mod()
  const connection=db??app.locals.store
  const snapshot=()=>plain(Object.fromEntries(sample.p.tables.map(t=>[t,connection.prepare('SELECT * FROM "'+t+'" ORDER BY rowid').all()])))
  const server=app.listen(0,'127.0.0.1')
  try{
    await once(server,'listening')
    const seed=snapshot()
    const headers={}
    if(request.type)headers['content-type']=request.type
    if(request.user)headers.authorization='Bearer '+mod.token(request.user)
    const response=await fetch('http://127.0.0.1:'+server.address().port+request.path,{
      headers,method:request.method,body:request.body,cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(3000)})
    const contentType=response.headers.get('content-type')
    const raw=await response.text()
    const http={status:response.status,contentType,location:response.headers.get('location'),body:contentType?.includes('application/json')?JSON.parse(raw):raw}
    return {name,seed,http,final:snapshot()}
  } finally {server.close();server.closeAllConnections();connection.close()}
}
export async function POST(req){
  const project=new URL(req.url).searchParams.get('project')
  if(!Object.hasOwn(samples,project))return Response.json({error:'Unknown project'},{status:400})
  const [sample,old,next]=samples[project]
  const start=Date.now(),cases=[]
  for(const [i,c] of sample.p.cases.entries()){
    const before=await probe(sample,old,c)
    const after=await probe(sample,next,c)
    const match=isDeepStrictEqual(before,after)&&isDeepStrictEqual(before,sample.baseline[i])
    cases.push({name:c.name,match,before,after})
  }
  return Response.json({id:randomUUID(),project,ms:Date.now()-start,cases,verdict:cases.every(c=>c.match)?'PASS':'REJECT'})
}
