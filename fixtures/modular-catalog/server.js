const express=require('express')
const {DatabaseSync}=require('node:sqlite')
const catalog=require('./routes/catalog')
const inventory=require('./routes/inventory')
const app=express()
app.use(express.json())
app.use('/catalog',catalog)
app.use('/inventory',inventory)
const db=new DatabaseSync(process.env.CATALOG_PATH||':memory:')
db.exec("CREATE TABLE products(id INTEGER PRIMARY KEY, name TEXT); INSERT INTO products VALUES (1,'Notebook'),(2,'Marker')")
app.locals.database=db
module.exports=app
if(require.main===module)app.listen(Number(process.env.PORT),'127.0.0.1')
