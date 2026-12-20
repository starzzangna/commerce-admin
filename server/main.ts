import { mkdirSync } from 'node:fs'
import { openStore } from './store.ts'
import { api } from './http.ts'
const port = Number(process.env.PORT || 4570)
const host = process.env.HOST || '127.0.0.1'
mkdirSync('data', { recursive: true })
const db = openStore(process.env.DB_PATH || 'data/commerce.sqlite')
const vite = process.argv.includes('--dev')
  ? await (await import('vite')).createServer({ server: { middlewareMode: true } })
  : null
const server = api(db, vite ? (req, res) => vite.middlewares(req, res) : undefined)
server.listen(port, host, () => console.log(`Commerce Admin · http://${host}:${port}`))
