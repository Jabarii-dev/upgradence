import historyConfig from '../profiles/shop-history.json' with {type:'json'}
import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {stage,integrity} from './fixture.mts'
import {provision,tests,observe} from './docker.mts'
import {compare,validateBaseline,type Report} from '../verification/compare.mts'
import {apply,proposalFor} from './policy.mts'
import {recipe} from './recipe.mts'

const root='.runs/benchmark-'+randomUUID()
mkdirSync(root)
console.log(root)
const read=(path:string)=>readFileSync(path,'utf8')
const save=(path:string,obj:unknown)=>writeFileSync(root+'/'+path,JSON.stringify(obj,null,2)+'\n')
const sha=(s:string)=>createHash('sha256').update(s).digest('hex')
const run=process.argv[2]??historyConfig.run
assert.match(run,/^[a-f0-9-]{36}$/)
const db=new DatabaseSync('.runs/runs.sqlite',{readOnly:true})
const events=db.prepare('SELECT * FROM events WHERE run=? ORDER BY seq').all(run)
  .map(row=>({...row,state:String(row.state),attempt:Number(row.attempt),details:JSON.parse(String(row.details))}))
db.close()
assert.equal(events[0].details.mode,'gemini')
assert.equal(events.at(-1)?.state,'REVIEW')
assert.equal(events.at(-2)?.state,'PASS')
const {baseline,digest}=events[0].details
const vault=baseline+'/vault'
integrity(baseline,digest)
const original:Report & {commit:string,express:string}=JSON.parse(read(vault+'/report.json'))
validateBaseline(original)
assert.equal(original.commit,historyConfig.commit)
const source=read(vault+'/shop/src/app.ts')
const attempt=events.at(-1)!.attempt
const agent='.runs/'+run+'/attempt-'+attempt
const patched=apply(source,proposalFor(historyConfig.source).parse(JSON.parse(read(agent+'/proposal.json'))))
assert.equal(read(agent+'/src/app.ts'),patched)
assert.equal(events.filter(e=>e.state==='VERIFY').at(-1)?.details.sourceSha256,sha(patched))
const image=provision()
const cached=process.argv[3]==='--saved-recipe'
const transform=cached?JSON.parse(read('.runs/recipe.json')):recipe(image,vault,root)
if(cached) writeFileSync(root+'/recipe.log',read('.runs/recipe.log'))
assert.equal(transform.db,read(vault+'/shop/src/db.ts'))
assert.equal(transform.server,read(vault+'/shop/src/server.ts'))
assert.match(transform.app,/app\.delete\(/)
save('trace.json',events)
const rows=[]
for(const [name,app] of [['bump',source],['codemod',transform.app],['agent',patched]]){
  const dir=root+'/'+name
  stage(vault,dir,app)
  const start=Date.now()
  const checks=tests(image,dir,true)
  const log=read(dir+'/tests.log')
  assert.match(log,/BUILD_OK|BUILD_FAILED/)
  const build=log.includes('BUILD_OK')
  const suite=/3 passed/.test(log)
  let cases:number|null=null
  if(checks.ok){
    assert(build&&suite)
    save(name+'/requests.json',original.results.map(({name,request,expected})=>({name,request,expected})))
    const results=observe(image,dir,vault)
    save(name+'/observations.json',results)
    const diff=compare(original,{seed:original.seed,results})
    save(name+'/diff.json',diff)
    cases=original.results.filter((row,i)=>compare({seed:original.seed,results:[row]},
      {seed:original.seed,results:[results[i]]}).verdict==='PASS').length
    if(diff.verdict!=='PASS'&&cases===14) throw Error('Unexpected additional cases')
  }
  const ms=Date.now()-start
  integrity(baseline,digest)
  assert.equal(read(dir+'/src/app.ts'),app)
  assert.equal(read(dir+'/test/shop.test.ts'),read(vault+'/shop/test/shop.test.ts'))
  const row={name,build,suite,cases,ms,source:sha(app),verdict:checks.ok&&cases===14?'PASS':'REJECT'}
  console.log(row)
  rows.push(row)
}
save('results.json',{run,baseline,digest,commit:original.commit,attempt,image,recipeMs:transform.ms,rows})
assert.equal(rows[2].verdict,'PASS')
