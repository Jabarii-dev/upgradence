import {randomUUID,createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {parseEnv} from 'node:util'
import assert from 'node:assert/strict'
const read=(p:string)=>readFileSync(p,'utf8')
const save=(p:string,value:unknown)=>writeFileSync(p,JSON.stringify(value,null,2))
const sha=(s:string)=>createHash('sha256').update(s).digest('hex')
export function integrity(baseline:string,digest:string){
  execFileSync(process.execPath,['--experimental-strip-types','verification/run.mts','check',baseline,digest],{stdio:'pipe'})
  for (const [file,expected] of Object.entries({
    'package-lock.json':'b5ae84aab0de144184cc00b42f6136b8614f943b4ce0336046bcea5aa8b825e5',
    'package.json':'149065d0dd9669d78eb6ecf039411987f1180cf7f5a545013113099fc2662467'
  })) assert.equal(sha(read('engine/target/'+file).replaceAll('\r\n','\n')),expected)
}
export function stage(vault:string,dir:string,app:string) {
  for(const file of ['src/app.ts','src/db.ts','src/server.ts','test/shop.test.ts','tsconfig.json','package.json','package-lock.json']){
    const path=dir+'/'+file
    mkdirSync(path.slice(0,path.lastIndexOf('/')),{recursive:true})
    writeFileSync(path,file==='src/app.ts'?app:read(file.startsWith('package')?'engine/target/'+file:vault+'/shop/'+file),{flag:'wx'})
  }
}
