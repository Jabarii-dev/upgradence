import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {digest} from '../lib/discovery.mjs'
import matrix from '../samples/evaluation.json' with {type:'json'}
import specs from '../../engine/evaluation.json' with {type:'json'}

test('each registered snapshot has exactly three distinct measured methods',()=>{
  assert.deepEqual(matrix.map(r=>r.commit),specs.map(s=>s.commit))
  for(const row of matrix)assert.deepEqual(row.cells.map(c=>c.method),['Bump','Codemod','Gemini'])
})
for(const summary of matrix)test('recompute exported evidence for '+summary.name,()=>{
  const {row,vault,observations,patches}=JSON.parse(readFileSync(new URL('../public/evaluation/'+summary.commit+'.json',import.meta.url)))
  assert.deepEqual(row,summary)
  assert.equal(digest(vault),row.hash)
  assert.equal(vault.revision,row.commit)
  assert.equal(vault.captures,2)
  assert.equal(vault.profile.cases.length,vault.observations.length)
  assert.deepEqual(vault.accepted,row.accepted)
  assert.ok(vault.accepted.some(c=>c.origin==='generated'))
  assert.deepEqual(observations.rules,vault.observations)
  for(const cell of row.cells){
    const label=cell.method==='Bump'?'bump':cell.method==='Codemod'?'recipe':'ai-'+cell.n
    if(cell.probes==='not reached'){assert.notEqual(cell.verdict,'PASS');continue}
    const seen=observations[label]
    assert.equal(seen.length,vault.observations.length)
    const changes=seen.flatMap((v,i)=>isDeepStrictEqual(v,vault.observations[i])?[]:[v.name])
    assert.deepEqual(changes,cell.diffs.map(d=>d.name))
    assert.equal(cell.probes,(seen.length-changes.length)+'/'+seen.length)
    if(cell.verdict==='PASS'){
      assert.equal(changes.length,0)
      assert.equal(digest(patches[label]),cell.patchHash)
    }
  }
  const altered=structuredClone(vault)
  altered.profile.cases[vault.accepted.findIndex(c=>c.origin==='generated')].request.path='/tamper'
  assert.notEqual(digest(altered),row.hash)
})
