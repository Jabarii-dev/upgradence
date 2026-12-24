const {spawn}=require('node:child_process')
const [entry,key,count]=process.argv.slice(2)
for(let i=0;i<Number(count);i++){
  const child=spawn(process.execPath,[entry],{env:{PORT:String(4100+i),[key]:'/data/'+i+'.sqlite'},stdio:'inherit'})
  child.on('exit',()=>process.exit(1))
}
