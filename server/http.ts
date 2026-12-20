import { createServer, type RequestListener } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { roles, type Role, type Command } from '../shared/model.ts'
import type { Store } from './store.ts'

const mime: Record<string, string> = {
  '.js': 'text/javascript',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}
const staticFiles: RequestListener = async (req, res) => {
  const root = resolve('dist')
  const url = new URL(req.url || '/', 'http://localhost')
  const file = resolve(root, `.${url.pathname === '/' ? '/index.html' : url.pathname}`)
  try {
    if (!file.startsWith(root + sep) || !mime[extname(file)]) throw Error()
    const data = await readFile(file)
    res.setHeader('Content-Type', mime[extname(file)])
    res.end(data)
  } catch {
    res.writeHead(404).end('Not found')
  }
}
export function api(db: Store, frontend: RequestListener = staticFiles) {
  const sessions = new Map<string, Role>()
  return createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost')
    const path = url.pathname
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (!path.startsWith('/api/')) return frontend(req, res)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    const send = (value: unknown, status = 200) => {
      res.writeHead(status).end(JSON.stringify(value))
    }
    const sid = req.headers.cookie?.match(/(?:^|; *)commerce=([a-f0-9-]+)/)?.[1]
    const active = sid && sessions.has(sid) ? sid : undefined
    const role = active ? (sessions.get(active) as Role) : '관리자'
    try {
      if (req.method === 'GET') {
        if (path === '/api/orders') {
          if (!active) {
            const key = randomUUID()
            if (sessions.size >= 1000) sessions.delete(sessions.keys().next().value as string)
            sessions.set(key, role)
            res.setHeader('Set-Cookie', `commerce=${key}; Path=/; SameSite=Strict; HttpOnly`)
          }
          return send(db.list(url.searchParams, role))
        }
        if (path === '/api/history') return send(db.history())
        if (path === '/api/stock') return send(db.inventory())
        if (/^\/api\/orders\/\d+$/.test(path)) {
          const item = db.detail(Number(path.split('/')[3]))
          if (item) return send(item)
        }
      } else if (req.method === 'POST') {
        if (!active) return send({ error: '세션이 만료되었습니다. 페이지를 새로고침하세요.' }, 403)
        if (
          !req.headers['content-type']?.startsWith('application/json') ||
          req.headers['sec-fetch-site'] === 'cross-site'
        )
          return send({ error: '잘못된 요청입니다.' }, 400)
        let text = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          text += chunk
          if (text.length > 64000) return send({ error: '요청이 너무 큽니다.' }, 413)
        }
        const body = JSON.parse(text)
        if (path === '/api/role' && roles.includes(body?.role)) {
          sessions.set(active, body.role)
          return send({ role: body.role })
        }
        if (path === '/api/commands') {
          const cmds: Command[] = body?.commands
          if (
            !Array.isArray(cmds) ||
            !cmds.length ||
            cmds.length > 100 ||
            cmds.some((c) => !c || typeof c !== 'object')
          )
            return send({ error: '1~100개 주문을 선택하세요.' }, 400)
          return send(cmds.map((c, i) => db.execute(c, sessions.get(active) as Role, body.failIndex === i)))
        }
      }
      send({ error: '해당 경로 또는 주문이 없습니다.' }, 404)
    } catch (e) {
      if (e instanceof SyntaxError) return send({ error: '요청 형식을 확인하세요.' }, 400)
      send({ error: '처리 결과를 확인하지 못했습니다. 같은 요청으로 재시도하세요.' }, 503)
    }
  })
}
