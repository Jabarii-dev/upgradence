import {execFileSync,spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import {parseEnv} from 'node:util'
import assert from 'node:assert/strict'
import {profile,inspect,stagePath} from './compat.mts'
import {apply,Rejected} from './policy.mts'
import {dependencies,evaluate,upgrade} from './project-docker.mts'
import {differences} from '../verification/compare.mts'
import {journal} from './state.mts'

const [config,repo='.',mode='rules']=process.argv.slice(2)
const p=profile.parse(JSON.parse(readFileSync(config,'utf8')))
const git=(...args:string[])=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',maxBuffer:5000000})
const sha=(s:string)=>createHash('sha256').update(s).digest('hex')
const commit=git('rev-parse','HEAD').trim()
const prefix=p.root==='.'?'':p.root+'/'
const files=new Map<string,string>()
for(const line of git('ls-tree','-r',commit,'--',p.root).trim().split('\n')){
  const [meta,full]=line.split('\t')
  if(!full||!full.startsWith(prefix)||!meta.startsWith('100644 '))throw Error('Unsupported path or file mode '+full)
  const file=full.slice(prefix.length)
  if(!stagePath(file,'100644',Number(git('cat-file','-s',commit+':'+full)))){console.log('Excluded template',file);continue}
  if(git('show',commit+':'+full).includes('\0'))throw Error('Binary file: '+file)
  files.set(file,git('show',commit+':'+full))
}
const plan=inspect(p,files)
console.log(JSON.stringify({commit,...plan}))
assert(['check','rules','gemini'].includes(mode))
if(mode==='check')process.exit(0)
const id=process.env.UPG_RUN_ID??randomUUID()
assert.match(id,/^[a-f0-9-]{36}$/)
const root=resolve('.runs',id)
const {move,record,close}=journal(id)
const put=(name:string,value:string)=>{
  const path=root+'/'+name
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,value,{flag:'wx'})
}
const save=(name:string,value:unknown)=>put(name,JSON.stringify(value,null,2)+'\n')
const manifest=Object.fromEntries([...files].map(([name,data])=>[name,sha(data)]))
const source=files.get(p.source)!
const paths=['package.json','package-lock.json',...(plan.edits.length?[p.source]:[])]
function check(stage:string,allowed:string[]){
  for(const [file,hash] of Object.entries(manifest))if(!allowed.includes(file))
    assert.equal(sha(readFileSync(root+'/'+stage+'/'+file,'utf8')),hash,file)
}
async function run(){
  move('CAPTURE',{id,commit,root:p.root,mode})
  save('profile.json',p)
  save('manifest.json',manifest)
  for(const [name,value] of files)put('baseline/'+name,value)
  const baseImage=dependencies(root+'/baseline')
  const baseline=evaluate(baseImage,root+'/baseline',p,root+'/profile.json')
  assert(baseline.results,'Baseline build or tests failed')
  assert.equal(baseline.results.length,p.cases.length)
  for(const [i,c] of p.cases.entries()){
    assert.equal(baseline.results[i].http.status,c.expected,c.name)
    assert.deepEqual(baseline.results[i].seed,baseline.results[0].seed)
  }
  save('baseline.json',baseline.results)
  check('baseline',[])
  move('PLAN',{sites:plan.edits.map(e=>e.line),cases:p.cases.length})
  for(const [name,value] of files)put('target/'+name,value)
  upgrade(root+'/target')
  const targetImage=dependencies(root+'/target')
  const agent=mode==='gemini'&&plan.edits.length?(await import('./agents.mts')).agents(parseEnv(readFileSync('.env','utf8')).GEMINI_API_KEY!,source,record,p.source):null
  const strategy=agent?await agent.plan(evaluate(targetImage,root+'/target',p,root+'/profile.json').log.slice(-2600)):plan
  save('plan.json',strategy)
  let feedback=''
  for(let i=1;i<=(agent?3:1);i++){
    move('PATCH',{mode})
    const proposal=agent?await agent.patch(strategy,feedback):{file:p.source,edits:plan.edits}
    save('proposal-'+i+'.json',proposal)
    try{
      assert.equal(proposal.file,p.source)
      const patched=plan.edits.length?apply(source,proposal):source
      const stage='attempt-'+i
      for(const [name] of files)put(stage+'/'+name,name===p.source?patched:readFileSync(root+'/target/'+name,'utf8'))
      move('VERIFY',{hash:sha(patched)})
      const candidate=evaluate(targetImage,root+'/'+stage,p,root+'/profile.json')
      if(!candidate.results)throw new Rejected(candidate.log.slice(-1500))
      save(stage+'.json',candidate.results)
      const diff=differences(baseline.results,candidate.results)
      save('diff-'+i+'.json',diff)
      if(diff.length)throw new Rejected(JSON.stringify(diff).slice(0,1500))
      check('baseline',[])
      check(stage,paths)
      assert.equal(readFileSync(root+'/'+stage+'/'+p.source,'utf8'),patched)
      let patch=''
      for(const file of paths){
        const r=spawnSync('git',['-c','core.autocrlf=false','diff','--no-index','--','baseline/'+file,stage+'/'+file],{cwd:root,encoding:'utf8',maxBuffer:5000000})
        assert.equal(r.status,1)
        patch+=r.stdout.replace(/^diff --git .*$/m,'diff --git a/'+prefix+file+' b/'+prefix+file)
          .replace('--- a/baseline/'+file,'--- a/'+prefix+file).replace('+++ b/'+stage+'/'+file,'+++ b/'+prefix+file)
      }
      put('migration.patch',patch)
      assert.equal(git('rev-parse','HEAD').trim(),commit)
      git('apply','--check',root+'/migration.patch')
      save('result.json',{id,commit,mode,attempt:i,baseImage,targetImage,verdict:'PASS',from:plan.version,to:'5.3.0',cases:p.cases.length,paths:paths.map(f=>prefix+f),patchHash:sha(patch),manifestHash:sha(JSON.stringify(manifest))})
      move('PASS',{cases:p.cases.length})
      move('REVIEW',{id})
      return
    }catch(e){
      if(!(e instanceof Rejected))throw e
      feedback=e.message
      move('REJECT',{reason:feedback})
    }
  }
  throw Error('No verified candidate')
}
try{await run()}catch(error){
  move('BLOCKED',{reason:String(error).replace(/AIza[\w-]+/g,'[redacted]').slice(-1200)})
  process.exitCode=1
}finally{close()}
