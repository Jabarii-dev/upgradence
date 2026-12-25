// Resolve registry references into the exact cached workflows in their declared order.
// No edits to the AST transforms, includes, exclusions or language settings.
const fs=require('node:fs')
const {execFileSync:exec}=require('node:child_process')
const cache='/home/node/.local/share/codemod/cache/packages/@expressjs/'
const recipe='v5-migration-recipe/1.1.0--a27844ee4f7b591234228a6e6008da1323012db7c101759fba174a1d3b89afbb'
const home='/tmp/tools'
fs.mkdirSync(home)
const read=name=>fs.readFileSync(cache+name+'/workflow.yaml','utf8')
fs.cpSync(cache+recipe+'/src',home+'/src',{recursive:true})
const versions=[recipe]
const workflow=read(recipe).replace(/      - name: [^\n]+\n        codemod:\n          source: "@expressjs\/([\w-]+)"/g,(_,name)=>{
  const [version,...rest]=fs.readdirSync(cache+name)
  if(rest.length||!version.startsWith('1.0.0--'))throw Error('Unexpected cached version')
  const module=name+'/'+version
  versions.push(module)
  fs.cpSync(cache+module+'/src',home+'/'+name+'/src',{recursive:true})
  return read(module).split('    steps:\n')[1].trimEnd().replaceAll('js_file: src/','js_file: '+name+'/src/')
})
const pinned=[
  "v5-migration-recipe/1.1.0--a27844ee4f7b591234228a6e6008da1323012db7c101759fba174a1d3b89afbb",
  "back-redirect-deprecated/1.0.0--718726e9c952714b7ea4f118c96bac16eb03a331655261cdda877611597c5acc",
  "explicit-request-params/1.0.0--0eb535e7c682757ad2a361fc8cf204877b6c2b05288541a73086da08b3d464e4",
  "pluralize-method-names/1.0.0--852623eb685d0354635c6e219f3ec33587b53120de4b5b8a0161784503e7305b",
  "status-send-order/1.0.0--7655f18b1d1a9cd70f1b03ec9dd18a13e6f56c17a772ee448a2cb2f3a93b2947",
  "redirect-arg-order/1.0.0--1a615adbe44b91e5a84541ea3b5c0a67b907eada3f0dba8eb73388f656b81c58",
  "camelcase-sendfile/1.0.0--0fbc4baf2ab09ea4a7e773b31d94556f85741ae717d3bc263f292ff5e50939a8",
  "route-del-to-delete/1.0.0--8a6188e2592cac51621a8ab0907fff70075d48a05e8ccc5ed27d9d2bb66be53d",
  "static-dotfiles/1.0.0--03ec6bb2f410b7f0356199d885421284c12ba44e97b55916674f0204a3148780",
  "static-mime/1.0.0--d7c1739c0629c0e601ef1953264d3816a0e77e97ae0f6e8bbb18a1dadd5bb8f3",
  "sendfile-options/1.0.0--af1cbd21dd40b3960aad1a864574728039131cfc6140333e817c5f9fe245d6db"
]
if(JSON.stringify(versions)!==JSON.stringify(pinned)||workflow.includes('codemod:\n'))throw Error('Incomplete recipe')
fs.writeFileSync(home+'/workflow.yaml',workflow)
fs.cpSync('/original','/tmp/project',{recursive:true})
process.chdir('/tmp/project')
exec('git',['init','-q'])
exec('git',['add','.'])
exec('git',['-c','user.name=Benchmark','-c','user.email=local@example.invalid','commit','-qm','baseline'])
const bin='/home/node/node_modules/.bin/codemod'
const cli=exec(bin,['--version'],{encoding:'utf8'}).trim()
if(!cli.includes('2.2.1'))throw Error('Unexpected CLI')
exec(bin,['--disable-analytics','workflow','run','-w',home+'/workflow.yaml'],{stdio:['ignore',2,2]})
const changed=exec('git',['diff','--name-only'],{encoding:'utf8'}).trim().split('\n').filter(Boolean)
if(exec('git',['ls-files','--others','--exclude-standard']).length)throw Error('Unexpected file')
console.log(JSON.stringify({cli,versions,changed,source:fs.readFileSync(process.argv[2],'utf8')}))
