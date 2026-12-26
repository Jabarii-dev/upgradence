const express=require('express')
const {DatabaseSync}=require('node:sqlite')
function createCatalog(filename){
  const db=new DatabaseSync(filename)
  db.exec("CREATE TABLE products(id INTEGER PRIMARY KEY, name TEXT); INSERT INTO products VALUES (1,'Notebook'),(2,'Marker')")
  const app=express()
  app.get('/catalog',(req,res)=>{
    const paged=req.query.hasOwnProperty('limit')
    const limit=paged?Number(req.query.limit):20
    if(!Number.isInteger(limit)||limit<0||limit>50)return res.sendStatus(400)
    const items=db.prepare('SELECT id,name FROM products ORDER BY id LIMIT ?').all(limit)
    return res.json({paged,items})
  })
  return app
}
module.exports=createCatalog
if(require.main===module)createCatalog(process.env.CATALOG_PATH).listen(Number(process.env.PORT),'127.0.0.1')
