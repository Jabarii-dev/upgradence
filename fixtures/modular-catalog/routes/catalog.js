const express=require('express')
const router=express.Router()
router.get('/',(req,res)=>{
  const paged=req.query.hasOwnProperty('limit')
  const limit=paged?Number(req.query.limit):20
  if(!Number.isInteger(limit)||limit<0||limit>50)return res.sendStatus(400)
  const items=req.app.locals.database.prepare('SELECT id,name FROM products ORDER BY id LIMIT ?').all(limit)
  return res.json({paged,items})
})
module.exports=router
