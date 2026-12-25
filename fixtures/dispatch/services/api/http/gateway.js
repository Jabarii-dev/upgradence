const express = require('express')
const { DatabaseSync } = require('node:sqlite')
function gateway(filename) {
  const db = new DatabaseSync(filename)
  db.exec("CREATE TABLE parcels (id INTEGER PRIMARY KEY, zone TEXT); INSERT INTO parcels VALUES (1,'west')")
  const service = express()
  service.use(express.json())
  service.use(express.urlencoded())
  service.get('/v1/parcels', (req,res) => {
    const rows = db.prepare('SELECT * FROM parcels ORDER BY id').all()
    res.json(rows.filter(row => !req.query.zone || row.zone === req.query.zone))
  })
  service.post('/v1/parcels', (req,res) => {
    const { parcel } = req.body
    if (typeof parcel?.zone !== 'string' || !parcel.zone.trim()) return res.status(422).json({error:'zone required'})
    const zone = parcel.zone.trim()
    const id = db.prepare('INSERT INTO parcels(zone) VALUES (?)').run(zone).lastInsertRowid
    const receipt = { id, zone }
    return res.json(receipt, 201)
  })
  return service
}
if (require.main === module) gateway(process.env.PARCEL_PATH).listen(Number(process.env.PORT), '127.0.0.1')
module.exports = gateway
