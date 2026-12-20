import { openStore } from '../server/store.ts'
import { api } from '../server/http.ts'
import { orderNo, type Command, type Outcome } from '../shared/model.ts'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
const store = openStore()
const { db } = store
const server = api(store)
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
function summary(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b)
  return {
    medianMs: +sorted[Math.floor(sorted.length / 2)].toFixed(4),
    p95Ms: +sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(4),
  }
}
function compare(before: number[], after: number[]) {
  const a = summary(before),
    b = summary(after)
  return {
    samples: before.length,
    before: a,
    after: b,
    medianSavingPercent: +((1 - b.medianMs / a.medianMs) * 100).toFixed(1),
  }
}
try {
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const url = `http://127.0.0.1:${address.port}/api/`
  const first = await fetch(`${url}orders`)
  const cookie = first.headers.get('set-cookie')?.split(';')[0] || ''
  await first.json()
  const scan = db.prepare('SELECT * FROM orders NOT INDEXED WHERE no=?')
  const lookup = db.prepare('SELECT * FROM orders WHERE id=?')
  const slow: number[] = [],
    fast: number[] = [],
    single: number[] = [],
    batch: number[] = []
  for (let i = 0; i < 111; i++) {
    const id = 1 + ((i * 227) % 20000)
    const plain = () => {
      const t = performance.now()
      const row = scan.get(orderNo(id))
      const elapsed = performance.now() - t
      if (i >= 10) slow.push(elapsed)
      return row
    }
    const indexed = () => {
      const t = performance.now()
      const row = lookup.get(id)
      const elapsed = performance.now() - t
      if (i >= 10) fast.push(elapsed)
      return row
    }
    if (i % 2) assert.deepEqual(plain(), indexed())
    else assert.deepEqual(indexed(), plain())
  }
  const send = async (commands: Command[]) => {
    const result = await fetch(`${url}commands`, {
      method: 'POST',
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ commands }),
    })
    const outcomes = (await result.json()) as Outcome[]
    assert.equal(outcomes.length, commands.length)
    assert.ok(outcomes.every((r) => r.code === 'ok'))
  }
  const eligible = db.prepare('SELECT id FROM orders WHERE stage=0 ORDER BY id DESC LIMIT 480').all()
  assert.equal(eligible.length, 480)
  for (let i = 0; i < 24; i++) {
    const commands = eligible
      .slice(i * 20, i * 20 + 20)
      .map(({ id }): Command => ({ id: Number(id), kind: 'advance', version: 1, key: crypto.randomUUID() }))
    const sequential = async () => {
      const start = performance.now()
      for (const c of commands.slice(0, 10)) await send([c])
      if (i >= 3) single.push(performance.now() - start)
    }
    const grouped = async () => {
      const start = performance.now()
      await send(commands.slice(10))
      if (i >= 3) batch.push(performance.now() - start)
    }
    if (i % 2) {
      await sequential()
      await grouped()
    } else {
      await grouped()
      await sequential()
    }
  }
  assert.ok(eligible.every((r) => store.detail(Number(r.id))?.order.stage === 1))
  console.log(
    JSON.stringify(
      {
        node: process.version,
        cpu: cpus()[0].model,
        os: process.platform,
        sqlite: process.versions.sqlite,
        orders: 20000,
        search: compare(slow, fast),
        advance10: compare(single, batch),
      },
      null,
      2,
    ),
  )
} finally {
  server.close()
  db.close()
}
