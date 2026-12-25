const express=require('express')
const {DatabaseSync}=require('node:sqlite')
function start(filename){
  const db=new DatabaseSync(filename)
  db.exec("CREATE TABLE stock(sku TEXT PRIMARY KEY, qty INTEGER); INSERT INTO stock VALUES ('paper',3)")
  const app=express()
  app.get('/stock',(req,res)=>res.json(db.prepare('SELECT * FROM stock ORDER BY sku').all()))
  app.get('/stock/:sku',(req,res)=>{
    const row=db.prepare('SELECT * FROM stock WHERE sku=?').get(req.params.sku)
    if(row)return res.json(row)
    return res.send(404)
  })
  app.get('/sync',(req,res)=>res.json({pending:true},202))
  app.del('/stock/:sku',(req,res)=>{
    db.prepare('DELETE FROM stock WHERE sku=?').run(req.params.sku)
    res.status(204).end()
  })
  return app
}
module.exports=start
if(require.main===module)start(process.env.STOCK_PATH).listen(Number(process.env.PORT),'127.0.0.1')
