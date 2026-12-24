import { createApp, token } from './app'
import { openStore } from './db'

const db = openStore(process.env.SHOP_DB)
const server = createApp(db).listen(Number(process.env.PORT ?? 3001), '127.0.0.1', () => {
  const address = server.address()
  if (address && typeof address === 'object') console.log('Shop listening on http://127.0.0.1:' + address.port)
})
if (process.argv.includes('--demo-token')) console.log(token('alice'))
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.close(() => db.close()))
