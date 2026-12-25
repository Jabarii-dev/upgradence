import test from 'node:test'
import assert from 'node:assert/strict'
import {inventory} from '../lib/inventory.mjs'
const tree=(...paths)=>paths.map(path=>({type:'blob',mode:'100644',path}))
test('non-Node and mixed layouts get meaningful read-only results',()=>{
 const python=inventory({tree:tree('pyproject.toml','tests/client.py','.github/workflows/check.yml')})
 assert.deepEqual(python.detected,['Python'])
 assert.match(python.message,/No Node/)
 assert.equal(python.checks.filter(([,yes])=>yes).length,3)
 const mixed=inventory({tree:tree('client/view.tsx','go.mod','backend/package.json','backend/package-lock.json','vendor/package.json')})
 assert.deepEqual(mixed.roots,['backend'])
 assert.ok(mixed.detected.includes('Go'))
 assert.equal(mixed.count,1)
})
test('unknown stacks, incomplete trees, symlinks and missing locks never imply readiness',()=>{
 assert.deepEqual(inventory({tree:tree('README.md')}).detected,[])
 assert.match(inventory({tree:[],truncated:true}).message,/partial/)
 assert.match(inventory({tree:[...tree('package.json'),{type:'blob',mode:'120000',path:'package-lock.json'}]}).message,/Only npm/)
 assert.deepEqual(inventory({tree:tree('package.json','package-lock.json')}).roots,['.'])
})
