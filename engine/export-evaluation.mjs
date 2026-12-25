// Explicit export for the three approved synthetic snapshots only.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from 'node:fs'
import {digest} from '../dashboard/lib/discovery.mjs'
import specs from './evaluation.json' with {type:'json'}
const readJSON=file=>JSON.parse(read(file,'utf8'))
const folders=process.argv.slice(2)
assert(folders.length)
const records=new Map()
for(const folder of folders){
  for(const row of readJSON(folder+'/matrix.json')){
    const old=records.get(row.commit)
    if(old){
      for(const key of ['hash','harness','targetLock'])assert.equal(row[key],old.row[key])
      assert(old.row.cells.some(c=>c.verdict==='ERROR'),'Replacement restricted to errored evaluations')
      row.previous={reason:'Infrastructure or provider error',cells:old.row.cells,totalMs:old.row.totalMs}
    }
    records.set(row.commit,{folder,row})
  }
}
const output='dashboard/public/evaluation'
mkdirSync(output,{recursive:true})
const matrix=[]
for(const spec of specs){
  const {folder,row}=records.get(spec.commit)
  const dir=folder+'/'+row.commit.slice(0,8)+'/'
  const vault=readJSON(dir+'vault.json')
  assert.equal(digest(vault),row.hash)
  assert.equal(vault.revision,row.commit)
  assert.deepEqual(row.accepted,vault.accepted)
  assert.equal(row.cells.length,3)
  assert.equal(row.control.verdict,'PASS')
  const observations={},patches={}
  for(const label of ['bump','recipe','ai-1','ai-2','ai-3','rules']){
    if(existsSync(dir+label+'.json'))observations[label]=readJSON(dir+label+'.json')
    if(existsSync(dir+label+'.patch'))patches[label]=read(dir+label+'.patch','utf8')
  }
  for(const [i,c] of row.cells.entries()){
    c.wallWithSetupMs=row.setupMs+c.ms
    const label=['bump','recipe','ai-'+c.n][i]
    if(c.patchHash)assert.equal(digest(patches[label]),c.patchHash)
    if(c.verdict==='PASS')assert.deepEqual(observations[label],vault.observations)
    for(const d of c.diffs??[]){
      const index=vault.accepted.findIndex(a=>a.name===d.name)
      const before=vault.observations[index],after=observations[label][index]
      assert.notDeepEqual(before,after)
      if(d.origin==='generated')d.example={request:vault.profile.cases[index].request,before,after}
    }
  }
  const evidence={row,vault,observations,patches,limits:{runtimeNetwork:'none',cpus:2,memoryMiB:1536,pids:320,commandTimeoutSeconds:180},
    reproduce:['node engine/prepare-evaluation.mjs','docker build -t upg-recipe-cache:2.2.1 -f engine/eval-recipe.Dockerfile .runs/recipe-cache','npm run evaluate:three']}
  const data=JSON.stringify(evidence,null,2)+'\n'
  assert(!/AIza[\w-]{30}|gh[pousr]_\w{30}|-----BEGIN .*PRIVATE KEY|[A-Z]:\\\\Users\\\\/.test(data))
  write(output+'/'+row.commit+'.json',data)
  matrix.push(row)
  console.log(row.name,row.cells.map(c=>[c.verdict,c.probes,c.ms]),row.hash)
}
write('dashboard/samples/evaluation.json',JSON.stringify(matrix,null,2)+'\n')
