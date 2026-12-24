import { readFileSync, writeFileSync, mkdirSync, readdirSync, mkdtempSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const [, , original, digest] = process.argv
const copy = mkdtempSync('.runs/tamper-')
function copyFileSync(from:string,to:string) {
  writeFileSync(to,readFileSync(from))
}
function duplicate(from:string,to:string) {
  mkdirSync(to)
  for (const item of readdirSync(from,{withFileTypes:true})) {
    assert(item.isFile() || item.isDirectory())
    const transfer=item.isDirectory()?duplicate:copyFileSync
    transfer(join(from,item.name),join(to,item.name))
  }
}
duplicate(join(original,'vault'),join(copy,'vault'))
copyFileSync(join(original,'manifest.json'),join(copy,'manifest.json'))
function check() {
  return spawnSync(process.execPath,['--experimental-strip-types','verification/run.mts','check',copy,digest],{encoding:'utf8'})
}
assert.equal(check().status,0)
copyFileSync(join(original,'altered.test.ts'),join(copy,'vault/shop/test/shop.test.ts'))
const result=check()
assert.equal(result.status,1)
assert.match(result.stderr,/shop\/test\/shop.test.ts/)
console.log('Verifier accepted clean copy and rejected altered assertion in '+copy)
