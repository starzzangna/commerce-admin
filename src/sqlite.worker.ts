import init, { type Database as Sqlite } from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { bindStore, type Database } from '../shared/store'
import { type Role, type Command, roles } from '../shared/model'

function adapter(sqlite: Sqlite): Database {
  let active = false
  return {
    get isTransaction() {
      return active
    },
    exec(sql) {
      sqlite.run(sql)
      active = sql.startsWith('BEGIN')
    },
    prepare(sql) {
      function read(params: (number | string)[], first = false) {
        const statement = sqlite.prepare(sql, params)
        const rows = []
        try {
          while (statement.step()) {
            rows.push(statement.getAsObject())
            if (first) break
          }
        } finally {
          statement.free()
        }
        return rows
      }
      return {
        all: (...params) => read(params),
        get: (...params) => read(params, true)[0],
        run(...params) {
          sqlite.run(sql, params)
          return { changes: sqlite.getRowsModified() }
        },
      }
    },
  }
}

const name = 'commerce-admin-v1'
type Snapshot = { revision: string; role: Role; epoch: string; bytes: Uint8Array }
let connection: IDBDatabase | undefined
async function storage() {
  if (connection) return connection
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open(name, 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore('store')
    opening.onsuccess = () => resolve(opening.result)
    opening.onerror = () => reject(opening.error)
  })
  connection = db
  return db
}
function load(db: IDBDatabase, key: string) {
  return new Promise((resolve, reject) => {
    const request = db.transaction('store').objectStore('store').get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
function persist(db: IDBDatabase, snapshot: Snapshot) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('store', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    const store = tx.objectStore('store')
    store.put(snapshot, 'data')
    store.put(snapshot.revision, 'version')
  })
}
let sqlite: Sqlite | undefined
let repo: ReturnType<typeof bindStore> | undefined
let current: Snapshot | undefined
let epoch: string | undefined
type Message = { id: number; path: string; body?: { commands?: Command[]; failIndex?: number; role?: Role } }
async function handle({ path, body }: Message) {
  const db = await storage()
  const revision = await load(db, 'version')
  const reset = path === 'reset'
  if (!current || current.revision !== revision || reset) {
    const data = reset ? undefined : ((await load(db, 'data')) as Snapshot | undefined)
    const SQL = await init({ locateFile: () => wasm })
    sqlite?.close()
    sqlite = new SQL.Database(data?.bytes)
    repo = bindStore(adapter(sqlite))
    current = data ?? {
      revision: crypto.randomUUID(),
      epoch: crypto.randomUUID(),
      bytes: sqlite.export(),
      role: '관리자',
    }
    if (!data) await persist(db, current)
  }
  if (!repo || !sqlite) throw Error()
  if (reset) return true
  // 다른 탭이 초기화한 뒤 같은 버전 번호가 다시 생겨도 이전 명령을 적용하지 않습니다.
  if (epoch && current.epoch !== epoch) {
    if (body?.commands)
      return body.commands.map(({ id }) => ({
        id,
        code: 'conflict',
        message: '다른 탭이 데모를 초기화했습니다. 새로고침 후 다시 시작하세요.',
      }))
    throw Error('다른 탭에서 초기화했습니다. 새로고침하세요.')
  }
  epoch = current.epoch
  const url = new URL(path, 'https://demo.invalid/')
  if (url.pathname === '/orders') return repo.list(url.searchParams, current.role)
  if (path.startsWith('orders/')) return repo.detail(Number(path.split('/')[1]))
  if (path === 'stock') return repo.inventory()
  if (path === 'history') return repo.history()
  let value: unknown
  if (path === 'commands' && body?.commands) {
    const store = repo,
      role = current.role
    value = body.commands.map((cmd, i) => store.execute(cmd, role, body.failIndex === i))
  } else if (path === 'role' && body?.role && roles.includes(body.role)) {
    current.role = body.role
    value = { role: body.role }
  } else throw Error()
  const snapshot = { ...current, revision: crypto.randomUUID(), bytes: sqlite.export() }
  await persist(db, snapshot)
  current = snapshot
  return value
}
self.onmessage = async ({ data }: MessageEvent<Message>) => {
  try {
    const value = await navigator.locks.request(name, async () => {
      try {
        return await handle(data)
      } catch (e) {
        current = undefined
        throw e
      }
    })
    self.postMessage({ id: data.id, value })
  } catch {
    self.postMessage({ id: data.id, error: true })
  }
}
