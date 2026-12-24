import Database from 'better-sqlite3'

export function openStore(filename = ':memory:') {
  const db = new Database(filename)
  db.pragma('foreign_keys = ON')
  db.exec(`
    BEGIN;
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK(price_cents > 0),
      stock INTEGER NOT NULL CHECK(stock >= 0)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY, owner TEXT NOT NULL,
      product_id INTEGER NOT NULL REFERENCES products(id),
      qty INTEGER NOT NULL CHECK(qty > 0),
      total_cents INTEGER NOT NULL CHECK(total_cents > 0),
      status TEXT NOT NULL CHECK(status IN ('placed','cancelled'))
    ) STRICT;
    INSERT OR IGNORE INTO products VALUES (1,'Notebook',500,8),(2,'Pen',125,4);
    INSERT OR IGNORE INTO orders VALUES (1,'alice',1,2,1000,'placed');
    COMMIT;
  `)
  return db
}
