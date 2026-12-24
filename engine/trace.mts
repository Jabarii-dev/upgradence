import {DatabaseSync} from 'node:sqlite'
const db=new DatabaseSync('.runs/runs.sqlite',{readOnly:true})
const id=process.argv[2]??db.prepare('SELECT run FROM events ORDER BY seq DESC LIMIT 1').get()?.run
if(!id) throw Error('No runs')
for(const row of db.prepare('SELECT * FROM events WHERE run=? ORDER BY seq').all(id)) console.log(JSON.stringify(row))
db.close()
