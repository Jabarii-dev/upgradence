// Build reviewed modules offline. The deployed route never accepts executable source.
import fs from 'node:fs'
import ts from 'typescript'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const read=p=>fs.readFileSync(p,'utf8')
const gen=(f,s)=>fs.writeFileSync('samples/'+f,s)
fs.mkdirSync('samples',{recursive:true})
const transpile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
for(const [project,id] of [['shop','51667645046'],['reading','51667638131']]){
  const dir='../.runs/ci-'+id+'/'
  const data=name=>JSON.parse(read(dir+name+'.json'))
  const p=data('profile'),result=data('result'),plan=data('plan')
  assert.equal(result.verdict,'PASS')
  const source=read('../'+p.root+'/'+p.source)
  assert.equal(createHash('sha256').update(source).digest('hex'),data('manifest')[p.source])
  const lines=source.split('\n')
  const edits=plan.edits.map(({line,replacement})=>({line,before:lines[line-1].trim(),after:replacement}))
  for(const edit of plan.edits)lines[edit.line-1]=edit.replacement?lines[edit.line-1].match(/^ */)[0]+edit.replacement:null
  const candidate=lines.filter(s=>s!==null).join('\n')
  const diff=read(dir+'migration.patch')
  assert.equal(createHash('sha256').update(diff).digest('hex'),result.patchHash)
  for(const [version,text] of [[4,source],[5,candidate]]){
    const module=text.replaceAll("'express'","'express"+version+"'").replace('  const api = express()', '  const api = express(); api.locals.store=db')
    gen(project+version+'.cjs',project==='shop'?transpile(module):module)
  }
  gen(project+'.json',JSON.stringify({id,p,result,edits,baseline:data('baseline')},null,2))
  fs.mkdirSync('public',{recursive:true})
  gen('../public/'+project+'.patch',diff)
}
gen('database.cjs',transpile(read('../fixtures/shop/src/db.ts').replace("'better-sqlite3'","'./sqlite.cjs'")))
