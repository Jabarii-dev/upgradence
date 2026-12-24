const {DatabaseSync}=require('node:sqlite')
// Hosted demo adapter for the subset of better-sqlite3 used in the shop.
module.exports=class Store extends DatabaseSync {
  pragma(value){this.exec('PRAGMA '+value)}
  transaction(fn){
    const execute=(mode,args)=>{
      this.exec('BEGIN '+mode)
      try{const result=fn(...args);this.exec('COMMIT');return result}
      catch(error){this.exec('ROLLBACK');throw error}
    }
    const call=(...args)=>execute('DEFERRED',args)
    call.immediate=(...args)=>execute('IMMEDIATE',args)
    return call
  }
}
