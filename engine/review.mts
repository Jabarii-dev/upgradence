import historyConfig from '../profiles/shop-history.json' with {type:'json'}
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {resolve,dirname,relative} from 'node:path'
import assert from 'node:assert/strict'
import {integrity} from './fixture.mts'
import {compare,validateBaseline} from '../verification/compare.mts'
import {apply,proposalFor} from './policy.mts'

const root=process.argv[2]
assert.match(root,/^\.runs[/\\]benchmark-[a-f0-9-]{36}$/)
const read=(file:string)=>readFileSync(file,'utf8')
const load=(file:string)=>JSON.parse(read(file))
const hash=(path:string)=>createHash('sha256').update(readFileSync(path)).digest('hex')
const {run,baseline,digest,commit,attempt,rows,recipeMs,image}=load(root+'/results.json')
assert.match(run,/^[a-f0-9-]{36}$/)
assert.equal(commit,historyConfig.commit)
const vault=baseline+'/vault', agent=root+'/agent', history='.runs/'+run
integrity(baseline,digest)
const original=load(vault+'/report.json')
validateBaseline(original)
assert.equal(original.commit,commit)
const trace=load(root+'/trace.json')
assert.equal(trace.at(-1).state,'REVIEW')
assert.equal(trace.at(-2).state,'PASS')
assert.equal(trace[0].details.mode,'gemini')
assert.equal(trace[0].details.digest,digest)
assert.equal(trace.at(-1).attempt,attempt)
const result=rows.find((r:any)=>r.name==='agent')
assert(result.build&&result.suite&&result.cases===14&&result.verdict==='PASS')
assert.equal(hash(agent+'/src/app.ts'),result.source)
assert.equal(trace.filter((e:any)=>e.state==='VERIFY').at(-1).details.sourceSha256,result.source)
assert.equal(apply(read(vault+'/shop/src/app.ts'),proposalFor(historyConfig.source).parse(load(history+'/attempt-'+attempt+'/proposal.json'))),read(agent+'/src/app.ts'))
for(const file of ['package.json','package-lock.json']) assert.equal(hash(agent+'/'+file),hash('engine/target/'+file))
for(const file of ['test/shop.test.ts','src/db.ts','src/server.ts','tsconfig.json']) assert.equal(hash(agent+'/'+file),hash(vault+'/shop/'+file))
assert.match(read(agent+'/tests.log'),/3 passed/)
assert.deepEqual(load(agent+'/diff.json'),{verdict:'PASS',changes:[]})
assert.equal(compare(original,{seed:original.seed,results:load(agent+'/observations.json')}).verdict,'PASS')
const review=root+'/review',repo=review+'/repo',out=review+'/evidence'
const git=(...args:string[])=>execFileSync('git',['-C',repo,'-c','core.autocrlf=false',...args],{encoding:'utf8',maxBuffer:4000000})
const branch='upgradence/express-5-'+run.slice(0,8)
const paths=['package-lock.json','package.json','src/app.ts'].map(p=>'fixtures/shop/'+p)
if(!existsSync(repo)){
  mkdirSync(repo,{recursive:true})
  git('init','-q')
  git('fetch','--quiet','--no-tags',resolve('.'),commit)
  git('checkout','-q','-b',branch,commit)
  for(const path of paths)writeFileSync(repo+'/'+path,read(agent+'/'+path.slice('fixtures/shop/'.length)))
  git('add','--',...paths)
  git('commit','-qm','Migrate shop to Express 5.3.0 and preserve request handling')
}
const candidate=git('rev-parse','HEAD').trim()
assert.equal(git('rev-parse','HEAD^').trim(),commit)
assert.equal(git('branch','--show-current').trim(),branch)
assert.deepEqual(git('diff','--name-only',commit,candidate).trim().split('\n'),paths)
for(const path of paths)assert.equal(git('show',candidate+':'+path),read(agent+'/'+path.slice('fixtures/shop/'.length)))
assert.equal(git('status','--porcelain'),'')
const put=(name:string,content:string|Buffer)=>{
  const dest=out+'/'+name
  mkdirSync(dirname(dest),{recursive:true})
  writeFileSync(dest,content,{flag:'wx'})
}
put('migration.patch',git('diff','--binary',commit,candidate))
git('apply','--check','--reverse',resolve(out,'migration.patch'))
for(const name of ['results.json','trace.json','recipe.log','agent/diff.json','agent/observations.json','agent/tests.log','codemod/tests.log','bump/tests.log','codemod/src/app.ts','agent/requests.json'])
  put(name,read(root+'/'+name))
for(const name of ['manifest.json','vault/tests.log','vault/report.json','vault/deltas.json','vault/seed.sqlite','vault/shop/test/shop.test.ts'])
  put('baseline/'+name,readFileSync(baseline+'/'+name))
put('plan.json',read(history+'/plan.json'))
for(let i=1;i<=attempt;i++){
  for(const name of ['proposal.json','diff.json','tests.log']){
    const file='attempt-'+i+'/'+name
    if(existsSync(history+'/'+file))put(file,read(history+'/'+file))
  }
}
const diagnostic=root+'/diagnostic/report.json'
if(existsSync(diagnostic)) put('diagnostic.json',read(diagnostic))
const verifier=Object.fromEntries(['engine/docker.mts','engine/serve.cjs','engine/observe.cjs','engine/policy.mts','engine/benchmark.mts','verification/compare.mts'].map(p=>[p,hash(p)]))
put('verifier.json',JSON.stringify({version:'shop-1',image,verifier},null,2))
const tokens=trace.reduce((n:number,e:any)=>n+(e.details.totalTokens??0),0)
const preview=`# Migrate the shop from Express 4.22.3 to 5.3.0

Request human review of branch \`${branch}\`. Base \`${commit}\`, candidate \`${candidate}\`.

The patch pins Express and its types, replaces the legacy delete and response APIs, keeps nested form parsing enabled and handles absent request bodies. Tests and seed data are unchanged.

## Verification

The build and all three original tests passed. All 14 replay cases matched the baseline HTTP status, selected headers, response body and final product and order rows. The comparison covers these synthetic cases only.

Run \`npm ci\`, \`npm run build\`, \`npm test\` and \`node smoke.mjs\` in fixtures/shop on Node 22. Review the parser and error handling before approval. Revert the candidate commit to roll back.`
put('PR.md',preview+'\n')
const summary=preview+`

## Controlled benchmark

| Variant | Build | Original tests | Matched cases | Verification time | Verdict |
|---|---|---|---|---|---|
${rows.map((r:any)=>'| '+r.name+' | '+(r.build?'Pass':'Fail')+' | '+(r.suite?'Pass':'Fail')+' | '+(r.cases===null?'Skipped':r.cases+'/14')+' | '+r.ms+' ms | '+r.verdict+' |').join('\n')}

Each variant used the same target lockfile and seed. Times cover checks through the last executed stage. Failed builds still ran Vitest for diagnosis. Probes required a clean build and suite. These single runs cover different amounts of work.

[Official recipe](https://github.com/expressjs/codemod/blob/main/codemods/v5-migration-recipe/README.md) via codemod 2.2.1 took ${recipeMs} ms including tool setup. The [raw diff](recipe.log) includes package ranges and mime-types. Only its source edits were used with the fixed dependencies.
${existsSync(diagnostic)?'\nSeparate diagnostic with TypeScript checking disabled, excluded from the benchmark verdict. Cases with differences: '+load(diagnostic).failures.join(', ')+'. See [full diagnostic](diagnostic.json).':''}

## Agent history

Gemini run ${run} took ${trace.at(-1).elapsed_ms} ms across ${attempt} proposals, with ${tokens} reported tokens. Monetary cost was unavailable. The agent row replays the saved patch without a new model call.

${trace.filter((e:any)=>e.state==='REJECT').map((e:any)=>'- Attempt '+e.attempt+' rejected. '+(existsSync(history+'/attempt-'+e.attempt+'/diff.json')?'See [behavior differences](attempt-'+e.attempt+'/diff.json).':e.details.reason)).join('\n')}
- Attempt ${attempt} passed. [Original tests](agent/tests.log), [observations](agent/observations.json), [comparison](agent/diff.json).

## Evidence and replay

The local Upgradence workspace must retain the original run and vault. Run \`npm run benchmark -- ${run}\` with Docker Desktop active. The registry recipe may change. Use the [exact patch](migration.patch) on the base commit for a fixed candidate.

Baseline manifest SHA-256 \`${digest}\`. [Verifier identifiers](verifier.json). [Run history](trace.json). The bundle is unsigned. Compare its checksums with a separately retained digest. No merge or deployment has been performed.
`
put('DOSSIER.md',summary)
const files=readdirSync(out,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>relative(out,resolve(e.parentPath,e.name)).replaceAll('\\','/')).sort()
put('SHA256SUMS',files.map(p=>hash(out+'/'+p)+'  '+p).join('\n')+'\n')
console.log({candidate,branch,files:files.length,digest:hash(out+'/SHA256SUMS')})
