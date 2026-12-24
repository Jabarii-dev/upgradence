import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {writeFileSync} from 'node:fs'
export function recipe(image:string,vault:string,dir:string){
  const start=Date.now()
  const output=execFileSync('docker',['run','--rm','--user','1000:1000','--cap-drop','ALL',
    '--security-opt','no-new-privileges','--memory','1g','--cpus','2','-e','CI=true',
    '-v',resolve(vault,'shop')+':/original:ro','-v',resolve('engine/recipe.sh')+':/recipe.sh:ro',
    image,'timeout','300','sh','/recipe.sh'],{encoding:'utf8',timeout:330000})
  const [log,files]=output.split('UPGRADENCE_FILES\n')
  writeFileSync(dir+'/recipe.log',log)
  const parsed=JSON.parse(files)
  return {ms:Date.now()-start,...parsed}
}
