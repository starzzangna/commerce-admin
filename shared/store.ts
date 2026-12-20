type Bind = number | string
type Row = Record<string, unknown>
export interface Database {
  exec(sql: string): void
  readonly isTransaction: boolean
  prepare(sql: string): {
    get(...params: Bind[]): Row | undefined
    all(...params: Bind[]): Row[]
    run(...params: Bind[]): { changes: number | bigint }
  }
}
import {
  catalog,
  channels,
  states,
  orderNo,
  size,
  money,
  reasons,
  next,
  type Command,
  type Order,
  type Role,
  type Outcome,
  type Detail,
  type Listing,
  type Item,
  type Log,
} from './model.ts'

const kst = (ms = Date.now()) => new Date(ms + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ')
const names =
  '김민준 이서윤 박도현 최지우 정하늘 문서진 배유진 윤지민 강지호 장현우 신예진 조은서 한예린 송지훈 이민지 권수빈 백도윤 김아린'.split(
    ' ',
  )
export function bindStore<T extends Database>(db: T, count = 20000) {
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS orders(
 id INTEGER PRIMARY KEY,no TEXT UNIQUE,created TEXT,buyer TEXT,sku INTEGER,qty INTEGER,
 canceled INTEGER CHECK(canceled BETWEEN 0 AND qty),channel INTEGER,stage INTEGER,version INTEGER,note TEXT,amount INTEGER CHECK(amount>=0));
 CREATE TABLE IF NOT EXISTS stock(sku INTEGER PRIMARY KEY,stock INTEGER);
 CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY,orderId INTEGER,no TEXT,actor TEXT,at TEXT,label TEXT,amount INTEGER);
 CREATE INDEX IF NOT EXISTS history ON logs(orderId,id);

 CREATE TABLE IF NOT EXISTS results(key TEXT PRIMARY KEY,body TEXT,result TEXT);
 CREATE INDEX IF NOT EXISTS queue ON orders(stage,channel,id);
 CREATE INDEX IF NOT EXISTS dates ON orders(created);
 CREATE INDEX IF NOT EXISTS prices ON orders(amount,id);`)
  const order = db.prepare('SELECT * FROM orders WHERE id=?')
  const stock = db.prepare('SELECT stock FROM stock WHERE sku=?')
  const log = db.prepare('INSERT INTO logs VALUES(NULL,?,?,?,?,?,?)')
  const restore = db.prepare('UPDATE stock SET stock=stock+? WHERE sku=?')
  const save = db.prepare(
    'UPDATE orders SET stage=?,canceled=?,note=?,amount=?,version=version+1 WHERE id=? AND version=?',
  )
  const previous = db.prepare('SELECT * FROM results WHERE key=?')
  const remember = db.prepare('INSERT INTO results VALUES(?,?,?)')
  if (!order.get(1)) {
    db.exec('BEGIN IMMEDIATE')
    const insert = db.prepare("INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?,1,'',?)")
    const start = Date.now()
    const put = db.prepare('INSERT INTO stock VALUES(?,?)')
    catalog.forEach((_, i) => {
      put.run(i, 80 + i * 17)
    })
    let seed = 123
    function random(n: number) {
      seed = (seed * 16807) % 2147483647
      return Math.floor((seed / 2147483647) * n)
    }
    for (let i = 0; i < count; i++) {
      const id = count - i,
        sku = i < 9 ? i : random(9),
        qty = i === 0 ? 3 : i < 9 ? 1 : 1 + random(3)
      const age = i * 216000 + random(160000),
        day = Math.floor(age / 86400000)
      const stage = [0, 1, 2, 0, 3, 1, 4, 0, 2][i] ?? (random(20) === 0 ? 4 : day < 7 ? random(4) : 3)
      const canceled = stage === 4 ? qty : 0,
        price = catalog[sku][2] * qty
      const date = kst(start - age)
      insert.run(
        id,
        orderNo(id),
        date,
        names[i < 9 ? i : random(names.length)],
        sku,
        qty,
        canceled,
        i < 9 ? [0, 1, 2, 0, 3, 1, 0, 2, 3][i] : random(channels.length),
        stage,
        price * (stage === 4 ? 0 : 1),
      )
      if (canceled) log.run(id, orderNo(id), '시스템', date, `초기 취소 · ${qty}개 환불 및 재고 복원`, price)
    }
    db.exec('COMMIT')
  }
  const latest = () =>
    String(db.prepare('SELECT created FROM orders ORDER BY id DESC LIMIT 1').get()?.created).slice(0, 10)
  const today = latest()
  function list(q: URLSearchParams, role: Role): Listing {
    const where: string[] = [],
      args: (string | number)[] = []
    const period = [0, 1, 7, 30][Number(q.get('range'))]
    if (period) {
      where.push('created >= date(?,?)')
      args.push(today, `-${period - 1} days`)
    }
    if (q.get('returns')) where.push('canceled>0')
    if (q.get('channel')) {
      where.push('channel=?')
      args.push(Number(q.get('channel')))
    }
    const word = q.get('q')?.trim().slice(0, 60)
    if (word) {
      if (/^(ORD-)?\d+$/i.test(word)) {
        where.push('id=?')
        args.push(Number(word.replace(/^ORD-/i, '')))
      } else {
        const products = catalog.flatMap(([name, opt], i) => (`${name} ${opt}`.includes(word) ? [i] : []))
        where.push(`(instr(buyer,?)>0 OR sku IN (${products.join(',')}))`)
        args.push(word)
      }
    }
    const filter = () => (where.length ? ` WHERE ${where.join(' AND ')}` : '')
    const counts = states.map(() => 0)
    for (const row of db
      .prepare(`SELECT stage,count(*) AS n FROM orders${filter()} GROUP BY stage`)
      .all(...args))
      counts[Number(row.stage)] = Number(row.n)
    const stage = q.get('stage')
    if (stage) {
      where.push('stage=?')
      args.push(Number(stage))
    }
    const total = stage ? counts[Number(stage)] || 0 : counts.reduce((a, b) => a + b, 0)
    const page = Math.min(
      Math.max(1, Math.ceil(total / size)),
      Math.max(1, parseInt(q.get('page') || '1', 10) || 1),
    )
    const sort = ['id DESC', 'id ASC', 'amount DESC,id DESC', 'amount,id'][Number(q.get('sort'))] || 'id DESC'
    const rows = db
      .prepare(`SELECT * FROM orders${filter()} ORDER BY ${sort} LIMIT ? OFFSET ?`)
      .all(...args, size, (page - 1) * size) as Order[]
    const stats = states.map(() => Array<number>(7).fill(0))
    for (const r of db
      .prepare(
        "SELECT 6-cast(julianday(?)-julianday(date(created)) as int) AS d,stage,count(*) AS n FROM orders WHERE created>=date(?,'-6 days') GROUP BY stage,d",
      )
      .all(today, today))
      stats[Number(r.stage)][Number(r.d)] = Number(r.n)
    return { rows, counts, total, page, stats, today, role }
  }
  function detail(id: number): Detail | undefined {
    const o = order.get(id) as Order | undefined
    if (!o) return
    return {
      order: o,
      stock: Number(stock.get(o.sku)?.stock),
      logs: db.prepare('SELECT * FROM logs WHERE orderId=? ORDER BY id DESC').all(id) as Log[],
    }
  }
  function execute(c: Command, role: Role, simulate = false): Outcome {
    const { id, version, kind, key } = c
    const response = (code: Outcome['code'], message: string) => ({ id, code, message })
    if (role === '조회자' || (kind === 'cancel' && role !== '관리자'))
      return response('denied', '이 작업에 필요한 권한이 없습니다.')
    if (
      !Number.isSafeInteger(id) ||
      !Number.isSafeInteger(version) ||
      typeof key !== 'string' ||
      !/^[-\w]{8,80}$/.test(key)
    )
      return response('invalid', '주문 또는 요청 번호를 확인하세요.')
    const body = JSON.stringify([
      id,
      version,
      kind,
      kind === 'note' ? c.text : kind === 'cancel' ? [c.qty, c.reason] : null,
    ])
    db.exec('BEGIN IMMEDIATE')
    try {
      const cached = previous.get(key)
      if (cached)
        return cached.body === body
          ? JSON.parse(String(cached.result))
          : response('invalid', '이미 다른 요청에 사용한 키입니다.')
      const o = order.get(id) as Order | undefined
      if (!o) return response('invalid', '주문이 없습니다.')
      if (version !== o.version)
        return response('conflict', '다른 작업자가 수정했습니다. 최신 주문을 확인하세요.')
      let label = '',
        refund = 0
      if (kind === 'note' && typeof c.text === 'string' && c.text.length <= 200) {
        o.note = c.text.trim()
        label = o.note ? `메모 수정 · ${o.note}` : '메모 삭제'
      } else if (kind === 'advance' && next(o.stage)) {
        label = `${states[o.stage]} → ${states[o.stage + 1]}`
        o.stage++
      } else if (
        kind === 'cancel' &&
        o.stage < 2 &&
        Number.isSafeInteger(c.qty) &&
        c.qty > 0 &&
        c.qty <= o.qty - o.canceled &&
        reasons.includes(c.reason)
      ) {
        refund = c.qty * catalog[o.sku][2]
        o.amount -= refund
        o.canceled += c.qty
        if (o.canceled === o.qty) o.stage = 4
        restore.run(c.qty, o.sku)
        label = `${c.reason} · ${c.qty}개 취소 · ${money(refund)} 환불 · 재고 +${c.qty}`
      } else return response('invalid', '현재 상태 또는 입력값으로 처리할 수 없습니다.')
      if (!save.run(o.stage, o.canceled, o.note, o.amount, id, version).changes)
        return response('conflict', '최신 주문을 확인하세요.')
      if (simulate) return response('retry', '일시 장애 · 저장 취소')
      log.run(id, o.no, role, kst(), label, refund)
      const result = response('ok', label)
      remember.run(key, body, JSON.stringify(result))
      db.exec('COMMIT')
      return result
    } finally {
      if (db.isTransaction) db.exec('ROLLBACK')
    }
  }
  return {
    db,
    list,
    detail,
    execute,
    inventory: () => db.prepare('SELECT * FROM stock ORDER BY sku').all() as Item[],
    history: () => db.prepare('SELECT * FROM logs ORDER BY id DESC LIMIT 100').all() as Log[],
  }
}
