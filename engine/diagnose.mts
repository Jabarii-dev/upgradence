// Diagnostic only. Never feed this output to the review gate.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {stage,integrity} from './fixture.mts'
import {observe} from './docker.mts'
import {compare} from '../verification/compare.mts'

const root=process.argv[2]
const read=(p:string)=>readFileSync(p,'utf8')
const {image,baseline,digest,rows}=JSON.parse(read(root+'/results.json'))
const row=rows.find((r:any)=>r.name==='codemod')
assert(!row.build && row.suite)
assert.match(read(root+'/codemod/tests.log'),/TS2578/)
integrity(baseline,digest)
const dir=root+'/diagnostic',vault=baseline+'/vault'
const source=read(root+'/codemod/src/app.ts')
assert.equal(createHash('sha256').update(source).digest('hex'),row.source)
stage(vault,dir,source)
const config=JSON.parse(read(dir+'/tsconfig.json'))
config.compilerOptions.noCheck=true
writeFileSync(dir+'/tsconfig.json',JSON.stringify(config,null,2))
writeFileSync(dir+'/requests.json',read(root+'/agent/requests.json'))
const original=JSON.parse(read(vault+'/report.json'))
const results=observe(image,dir,vault)
const diff=compare(original,{seed:original.seed,results})
const failures=results.filter((r:any,i:number)=>JSON.stringify(r)!==JSON.stringify(original.results[i])).map((r:any)=>r.name)
const summary={mode:'Diagnostic only, tsc --noCheck',failures,diff,results}
writeFileSync(dir+'/report.json',JSON.stringify(summary,null,2))
console.log(failures)
