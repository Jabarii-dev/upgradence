import {execFileSync as exec,spawnSync} from 'node:child_process'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {randomUUID} from 'node:crypto'
import {parseEnv,isDeepStrictEqual as equal} from 'node:util'
import assert from 'node:assert/strict'
import {roots,discover,protect,digest} from '../dashboard/lib/discovery.mjs'
import {validate} from '../dashboard/lib/sandbox.mjs'
import {agents,modelId} from './agents.mts'
import {apply,Rejected} from './policy.mts'
import {dependencies,evaluate,upgrade,limits} from './project-docker.mts'
import projects from './evaluation.json' with {type:'json'}

const dir=resolve('.runs','matrix-'+randomUUID())
mkdirSync(dir)
console.log(dir)
const save=(path,data)=>write(path,JSON.stringify(data,null,2)+'\n')
const matrix=[]
const file=(path,text)=>{mkdirSync(dirname(path),{recursive:true});write(path,text,{flag:'wx'})}
const stage=(folder,files)=>{for(const [name,data] of files)file(folder+'/'+name,data)}
const image=exec('docker',['image','inspect','--format','{{.Id}}','upg-recipe-cache:2.2.1'],{encoding:'utf8'}).trim()
assert.match(image,/^sha256:[a-f0-9]{64}$/)
function snapshot(spec){
 const git=(...args)=>exec('git',['-C',spec.repo,...args],{encoding:'utf8',maxBuffer:2000000})
 assert.equal(git('rev-parse',spec.commit+'^{commit}').trim(),spec.commit)
 const paths=git('ls-tree','-r','--name-only',spec.commit).trim().split('\n')
 const packages=roots(paths)
 assert.equal(packages.length,1)
 const root=packages[0],prefix=root==='.'?'':root+'/'
 const files=new Map()
 for(const path of paths.filter(n=>n.startsWith(prefix))){
   assert(/^[\w./-]+$/.test(path)&&!path.includes('..')&&!/\.env|\.npmrc|node_modules|\.pem|\.key/.test(path))
   assert(git('ls-tree',spec.commit,'--',path).startsWith('100644 '))
   files.set(path.slice(prefix.length),git('show',spec.commit+':'+path))
 }
 assert(files.size<=60)
 return {files,root,prefix}
}
function compare(vault,observations){
 assert.equal(observations.length,vault.observations.length)
 return vault.observations.flatMap((before,i)=>{
   const after=observations[i]
   if(equal(before,after))return []
   return [{name:before.name,origin:vault.accepted[i].origin,http:equal(before.http,after.http)?null:[before.http.status,after.http.status],
    db:['seed','final'].filter(field=>!equal(before[field],after[field]))}]
 })
}
async function run(spec){
 const start=Date.now()
 const {files,root,prefix}=snapshot(spec)
 const report=discover(files,root)
 const p=spec.manual?{...JSON.parse(read(spec.manual)),root}:report.candidate
 const plan=validate(p,files)
 const source=files.get(p.source)
 const out=dir+'/'+spec.commit.slice(0,8)
 console.log(spec.name,'DISCOVER',root,report.valid)
 stage(out+'/original',files)
 const baselineImage=dependencies(out+'/original')
 let count=0
 const vault=await protect(files,p,spec.commit,async draft=>{
   const path=out+'/capture-'+(++count)+'.json'
   save(path,draft)
   const result=evaluate(baselineImage,out+'/original',draft,path)
   assert(result.results,'Baseline failed '+result.build+' / '+result.tests)
   return result.results
 },true,!spec.manual)
 const path=out+'/vault.json'
 file(path,vault.bytes)
 const open=()=>vault.open(read(path,'utf8'))
 const frozen=open()
 const profilePath=out+'/verified.json'
 save(profilePath,frozen.profile)
 const harness=()=>digest(['engine/worker.cjs','engine/probe.cjs','engine/project-docker.mts','dashboard/lib/discovery.mjs'].map(n=>digest(read(n,'utf8'))))
 const trusted=harness()
 const altered=open()
 const generated=altered.accepted.findIndex(c=>c.origin==='generated')
 assert(generated>=0)
 altered.profile.cases[generated].request.path='/changed'
 save(out+'/tampered.json',altered)
 assert.throws(()=>vault.open(read(out+'/tampered.json','utf8')),/integrity/)
 const row={name:spec.name,commit:spec.commit,root,source:p.source,from:plan.version,to:'5.3.0',profile:spec.manual?'supplied cases, discovered root':'inferred, reviewed synthetic writes',discovery:report,
   hash:vault.hash,harness:trusted,baselineImage,coverage:frozen.coverage,accepted:frozen.accepted,rejected:frozen.rejected,captures:frozen.captures,tamper:'rejected',cells:[]}
 matrix.push(row)
 const persist=()=>save(dir+'/matrix.json',matrix)
 persist()
 console.log(spec.name,'PROTECT',row.accepted.length)
 const target=out+'/target'
 stage(target,files)
 upgrade(target)
 const targetImage=dependencies(target)
 const base=new Map(files)
 for(const f of ['package.json','package-lock.json'])base.set(f,read(target+'/'+f,'utf8'))
 row.targetImage=targetImage
 row.targetLock=digest(base.get('package-lock.json'))
 row.setupMs=Date.now()-start
 function verify(label,patched,cell){
   const input=new Map(base).set(p.source,patched)
   const folder=out+'/'+label
   stage(folder,input)
   function gate(){
     const current=open()
     assert.equal(harness(),trusted)
     assert.deepEqual(JSON.parse(read(profilePath)),current.profile)
     for(const [name,text] of input){
       assert.equal(digest(read(folder+'/'+name,'utf8')),digest(text))
       assert.equal(digest(read(out+'/original/'+name,'utf8')),current.manifest[name])
     }
   }
   gate()
   const result=evaluate(targetImage,folder,frozen.profile,profilePath)
   gate()
   const checks={build:result.build,tests:result.tests,security:'integrity passed',probes:'not reached',diffs:[]}
   if(result.results){
     save(folder+'.json',result.results)
     checks.diffs=compare(open(),result.results)
     checks.probes=(row.accepted.length-checks.diffs.length)+'/'+row.accepted.length
   }
   Object.assign(cell,checks,{verdict:!result.results||checks.diffs.length?'REJECT':'PASS'})
   if(cell.verdict==='PASS'){
     let diff=''
     for(const f of [p.source,'package.json','package-lock.json']){
       const r=spawnSync('git',['-c','core.autocrlf=false','diff','--no-index','--','original/'+f,label+'/'+f],{cwd:out,encoding:'utf8',maxBuffer:4000000})
       assert([0,1].includes(r.status))
       diff+=r.stdout.replaceAll('a/original/','a/'+prefix).replaceAll('b/'+label+'/','b/'+prefix)
     }
     file(folder+'.patch',diff)
     exec('git',['-C',spec.repo,'apply','--check',folder+'.patch'])
     cell.patchHash=digest(diff)
   }
 }
 for(const method of ['Bump','Codemod','Gemini','Rules control']){
   const tick=Date.now()
   const cell={method,verdict:'ERROR',attempts:[],calls:[],cost:null,build:'not reached',tests:'not reached',probes:'not reached',security:'not reached'}
   console.log(spec.name,method)
   if(method==='Rules control')row.control=cell
   else row.cells.push(cell)
   try{
     if(method==='Bump')verify('bump',source,cell)
     if(method==='Rules control')verify('rules',apply(source,{file:p.source,edits:plan.edits}),cell)
     if(method==='Codemod'){
       const result=JSON.parse(exec('docker',['run','--rm','--network','none',...limits,'-v',out+'/original:/original:ro','-v',resolve('engine/offline-recipe.cjs')+':/run.cjs:ro',image,'timeout','120','node','/run.cjs',p.source],{encoding:'utf8',timeout:140000,stdio:['ignore','pipe','pipe']}))
       const {source:code,...meta}=result
       cell.recipe={...meta,image}
       if(!result.changed.every(name=>['package.json',p.source].includes(name)))throw Error('Outside recipe scope')
       verify('recipe',code,cell)
     }
     if(method==='Gemini'){
       cell.model=modelId
       const agent=agents(parseEnv(read('.env','utf8')).GEMINI_API_KEY,source,c=>cell.calls.push(c),p.source)
       const bump=row.cells[0]
       let feedback='Bump only: build '+bump.build+', tests '+bump.tests+', probes '+bump.probes
       const strategy=await agent.plan(feedback)
       save(out+'/plan.json',strategy)
       for(let n=1;n<=3;n++){
         const proposal=await agent.patch(strategy,feedback)
         const attempt={n}
         cell.attempts.push(attempt)
         save(out+'/proposal-'+n+'.json',proposal)
         try{
           assert.equal(proposal.file,p.source)
           const patched=apply(source,proposal)
           verify('ai-'+n,patched,attempt)
           Object.assign(cell,attempt)
           if(attempt.verdict==='PASS')break
           feedback='Build '+attempt.build+', tests '+attempt.tests+', differences '+JSON.stringify(attempt.diffs.map(d=>({http:d.http,db:d.db})))+'. Review parser defaults and missing request bodies.'
         }catch(e){
           if(!(e instanceof Rejected))throw e
           feedback=e.message
           Object.assign(attempt,{verdict:'REJECT',reason:feedback})
           cell.verdict='REJECT'
         }
       }
     }
   }catch(e){
     cell.verdict='ERROR'
     cell.reason=e.statusCode?'Provider HTTP '+e.statusCode: e.name==='AssertionError'?'Integrity or patch check failed':e.name+' during '+method
     console.error(spec.name,method,cell.reason,e.code??'',e.status??'')
   }
   cell.ms=Date.now()-tick
   console.log(cell.verdict,cell.build,cell.tests,cell.probes,cell.ms)
   persist()
 }
 row.totalMs=Date.now()-start
 save(out+'/dossier.json',row)
 persist()
}
for(const project of projects.filter(p=>!process.argv[2]||p.name===process.argv[2])){
 try{await run(project)}catch(e){console.error(project.name,e.name,e.message.replace(/AIza[\w.-]+/g,'[redacted]').slice(-400));process.exitCode=1}
}
