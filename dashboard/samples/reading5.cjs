const express = require('express5')
const { DatabaseSync } = require('node:sqlite')

module.exports = function library(file = ':memory:') {
  const db = new DatabaseSync(file)
  db.exec("CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT UNIQUE); INSERT INTO books VALUES (1,'Dune')")
  const api = express(); api.locals.store=db
  api.use(express.json())
  api.use(express.urlencoded({ extended: true }))
  api.get('/books', (req,res) => res.json(db.prepare('SELECT * FROM books ORDER BY id').all()))
  api.post('/books', (req,res) => {
    const { book } = req.body ?? {}
    if (typeof book?.title !== 'string' || !book.title.trim()) return res.status(422).json({error:'Title required'})
    const title = book.title.trim()
    const result = db.prepare('INSERT OR IGNORE INTO books(title) VALUES(?)').run(title)
    if (!result.changes) return res.status(409).json({error:'Duplicate'})
    const saved = {id: result.lastInsertRowid, title}
    return res.status(201).json(saved)
  })
  api.delete('/books/:id', (req,res) => {
    const result = db.prepare('DELETE FROM books WHERE id = ?').run(req.params.id)
    return res.sendStatus(result.changes ? 204 : 404)
  })
  return api
}
