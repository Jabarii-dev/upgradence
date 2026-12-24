import express from 'express'
import {DatabaseSync} from 'node:sqlite'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export function api(file='.runs/runs.sqlite'){
  const db=new DatabaseSync(file,{readOnly:true})
  const app=express()
  app.disable('x-powered-by')
  app.use((req,res,next)=>{
    if(!/^127\.0\.0\.1(:\d+)?$/.test(req.headers.host??'')) return res.sendStatus(403)
    res.set('Cache-Control','no-store')
    next()
  })
  app.get('/runs',(_,res)=>{
    res.json(db.prepare('SELECT * FROM events WHERE seq IN (SELECT MAX(seq) FROM events GROUP BY run) ORDER BY seq DESC LIMIT 100').all())
  })
  const events=db.prepare('SELECT * FROM events WHERE run=? AND seq>? ORDER BY seq')
  app.get('/runs/:id',(req,res)=>{
    const rows=events.all(req.params.id,0)
    res.status(rows.length?200:404).json(rows)
  })
  app.get('/runs/:id/events',(req,res)=>{
    const id=req.params.id
    let seq=Number(req.get('last-event-id')??0)
    if(!Number.isSafeInteger(seq)||seq<0) return res.sendStatus(400)
    const latest=db.prepare('SELECT state FROM events WHERE run=? ORDER BY seq DESC LIMIT 1')
    if(!latest.get(id)) return res.sendStatus(404)
    res.type('text/event-stream').flushHeaders()
    function poll(){
      const state=latest.get(id)?.state
      for(const row of events.all(id,seq)){
        seq=Number(row.seq)
        res.write('id: '+seq+'\ndata: '+JSON.stringify(row)+'\n\n')
      }
      if(state==='REVIEW'||state==='BLOCKED') res.end()
    }
    const timer=setInterval(poll,1000)
    res.on('close',()=>clearInterval(timer))
    poll()
  })
  return {app,db}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  api().app.listen(3010,'127.0.0.1',()=>console.log('http://127.0.0.1:3010/runs'))
}
