import ts from 'typescript'
import fs from 'node:fs'
fs.mkdirSync('lib/shared',{recursive:true})
const read=file=>fs.readFileSync('../engine/'+file,'utf8').replaceAll('\r\n','\n')
for(const module of ['rules','compat','policy','agents']){
 const js=ts.transpileModule(read(module+'.mts'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
 fs.writeFileSync('lib/shared/'+module+'.mjs',js.replaceAll('./rules.mts','./rules.mjs').replaceAll('./policy.mts','./policy.mjs'))
}
const worker=read('worker.cjs').replaceAll('/data/','/tmp/state/')
const probe=read('probe.cjs').replaceAll('/data/','/tmp/state/').replace("'/profile.json'","'./profile.json'")
fs.writeFileSync('lib/shared/harness.json',JSON.stringify({worker,probe},null,2))
