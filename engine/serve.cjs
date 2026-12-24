const { copyFileSync } = require('node:fs')
const { openStore } = require('./dist/db.js')
const { createApp } = require('./dist/app.js')
for (let index=0; index<14; index++) {
  const file='/data/'+index+'.sqlite'
  copyFileSync('/seed.sqlite',file)
  createApp(openStore(file)).listen(4100+index,'127.0.0.1')
}
