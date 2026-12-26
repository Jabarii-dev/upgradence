import {execFileSync} from 'node:child_process'
import {writeFileSync,mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {scan,checkout} from '../dashboard/lib/github.mjs'
import {CheckFailed,preview} from '../dashboard/lib/repair.mjs'
import {migrate} from '../dashboard/lib/sandbox.mjs'
import {propose} from '../dashboard/lib/discovery.mjs'
import {dependencies,evaluate,upgrade} from './project-docker.mts'
import assert from 'node:assert/strict'

// Local, read-only Git adapter. Same scan, profile checks and protected migration as the dashboard.
const [repo,expected,approval]=process.argv.slice(2)
const git=(...args)=>execFileSync('git',['-C',repo,...args],{maxBuffer:2_000_000,timeout:15000})
const sha=git('rev-parse','HEAD').toString().trim()
assert.equal(sha,expected)
const tree=git('ls-tree','-r','-l','-z',sha).toString().split('\0').filter(Boolean).map(line=>{
  const index=line.indexOf('\t')
  const [mode,type,sha,size]=line.slice(0,index).trim().split(/\s+/)
  return {path:line.slice(index+1),mode,type,sha,size:Number(size)}
})
const gh=async path=>path.includes('/trees/')?{tree}:{content:git('cat-file','blob',path.split('/').at(-1)).toString('base64')}
const head={sha,tree:git('rev-parse','HEAD^{tree}').toString().trim(),repo:'local'}
const {report}=await scan(gh,head)
assert.ok(report?.valid,report?.unknowns.join(' ')||'Choose a single package')
const {files,p,plan}=await checkout(gh,head,report.candidate)
const suggested=propose(report,p,true)
console.log(JSON.stringify({sha,plan,geminiDisclosure:preview(files.get(p.source),plan),profile:p,excluded:report.excluded,review:report.unknowns,requests:suggested.proposals.map(x=>x.proposal.request)}))
if(!['--reviewed','--reviewed-with-gemini'].includes(approval))process.exit(0)
mkdirSync('.runs',{recursive:true})
const root=mkdtempSync('.runs/review-')
console.log(root)
let n=0,baseline,target,lock
const runs=[]
const result=await migrate(files,p,approval==='--reviewed-with-gemini'?'fallback':'rules',sha,async(input,config,candidate)=>{
  const stage=root+'/stage'+(++n)
  const start=Date.now()
  for(const [name,text] of input){
    mkdirSync(dirname(stage+'/'+name),{recursive:true})
    writeFileSync(stage+'/'+name,text)
  }
  if(candidate){
    if(!target){
      upgrade(stage)
      lock=readFileSync(stage+'/package-lock.json','utf8')
      assert.equal(input.get('package.json'),readFileSync(stage+'/package.json','utf8'))
      target=dependencies(stage)
    }
    input.set('package-lock.json',lock)
    writeFileSync(stage+'/package-lock.json',lock)
  }else baseline??=dependencies(stage)
  writeFileSync(stage+'.json',JSON.stringify(config))
  const image=candidate?target:baseline
  const output=evaluate(image,stage,config,stage+'.json')
  const ms=Date.now()-start
  const row={image,candidate,ms,build:output.build,tests:output.tests}
  runs.push(row)
  console.log(row)
  if(candidate&&!output.results)throw new CheckFailed(output.build==='failed'?'Build failed':'Original tests failed')
  assert.ok(output.results,'Check isolated test log')
  writeFileSync(stage+'-observations.json',JSON.stringify(output.results))
  return {observations:output.results,ms}
},true)
writeFileSync(root+'/review.json',JSON.stringify({report,suggested,result,runs}))
console.log(result.trace.fallback,result.trace.calls)
console.log(result.verdict,result.cases.length,result.discovery.hash,result.cases.filter(c=>!c.match).map(c=>[c.name,c.before.http.status,c.after.http.status]))
if(result.verdict!=='PASS')process.exitCode=1
