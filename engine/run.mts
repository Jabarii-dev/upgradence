import historyConfig from '../profiles/shop-history.json' with {type:'json'}
import {randomUUID,createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {parseEnv} from 'node:util'
import assert from 'node:assert/strict'
import {reference} from './reference.mts'
import {apply,Rejected} from './policy.mts'
import {journal} from './state.mts'
import {provision,tests,observe} from './docker.mts'
import {compare,validateBaseline,type Report} from '../verification/compare.mts'

const id=randomUUID(),root='.runs/'+id
const live=process.argv[2]==='--gemini'
const baseline=process.argv[3]??historyConfig.baseline
const digest=process.argv[4]??historyConfig.digest
const vault=baseline+'/vault'
const {move,record,close}=journal(id)
const read=(p:string)=>readFileSync(p,'utf8')
const save=(p:string,value:unknown)=>writeFileSync(p,JSON.stringify(value,null,2))
const sha=(s:string)=>createHash('sha256').update(s).digest('hex')
import {integrity,stage} from './fixture.mts'
async function migrate(){
  move('CAPTURE',{id,baseline,digest,mode:live?'gemini':'manual reference'})
  integrity(baseline,digest)
  const original:Report & {commit:string,express:string}=JSON.parse(read(vault+'/report.json'))
  validateBaseline(original)
  assert.equal(original.commit,historyConfig.commit)
  assert.equal(original.express,'4.22.3')
  const source=read(vault+'/shop/src/app.ts')
  const image=provision()
  stage(vault,root+'/bump',source)
  const bump=tests(image,root+'/bump')
  move('PLAN',{image,bumpPassed:bump.ok,target:'5.3.0'})
  const key=live?parseEnv(read('.env')).GEMINI_API_KEY:undefined
  if(live&&!key) throw Error('Missing Gemini key')
  const agent=key?(await import('./agents.mts')).agents(key,source,record,historyConfig.source):reference
  const plan=await agent.plan(bump.log)
  save(root+'/plan.json',{allowedPaths:['src/app.ts'],...plan})
  let feedback=''
  for(let i=1;i<=(live?3:1);i++){
    move('PATCH')
    const dir=root+'/attempt-'+i
    mkdirSync(dir)
    const proposal=await agent.patch(plan,feedback)
    save(dir+'/proposal.json',proposal)
    try {
      const patched=apply(source,proposal)
      integrity(baseline,digest)
      stage(vault,dir,patched)
      move('VERIFY',{sourceSha256:sha(patched)})
      const checks=tests(image,dir)
      if(!checks.ok) throw new Rejected(checks.log)
      save(dir+'/requests.json',original.results.map(({name,request,expected})=>({name,request,expected})))
      const results=observe(image,dir,vault)
      save(dir+'/observations.json',results)
      const diff=compare(original,{seed:original.seed,results})
      save(dir+'/diff.json',diff)
      integrity(baseline,digest)
      assert.equal(read(dir+'/src/app.ts'),patched)
      if(diff.verdict!=='PASS') throw new Rejected(JSON.stringify(diff.changes).slice(0,1800))
      move('PASS',{cases:results.length})
      move('REVIEW',{dir})
      return
    } catch(error) {
      if(!(error instanceof Rejected)) throw error
      feedback=JSON.stringify({proposal,diagnostic:error.message})
      move('REJECT',{reason:error.message})
    }
  }
  move('BLOCKED',{reason:live?'Three rejected attempts':'Reference rejected'})
  process.exitCode=1
}
try {await migrate()} catch(error) {
  const message=error instanceof Error?error.message:'Unknown error'
  move('BLOCKED',{error:message.replace(/AIza[\w-]+|[\w-]{35,}/g,'[redacted]').slice(-650)})
  process.exitCode=1
} finally {close()}
