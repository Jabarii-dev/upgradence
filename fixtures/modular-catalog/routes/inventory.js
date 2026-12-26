const express=require('express')
const router=express.Router()
router.get('/',(req,res)=>{
  const filtered=req.query.hasOwnProperty('item')
  const count=filtered?0:req.app.locals.database.prepare('SELECT count(*) AS total FROM products').get().total
  return res.json({filtered,count})
})
module.exports=router
