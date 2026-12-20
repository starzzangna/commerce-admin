import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../server/store.ts'
import { api } from '../server/http.ts'
import type { Command } from '../shared/model.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const cancel: Command = { id: 100, key: 'cancel-01', kind: 'cancel', version: 1, qty: 1, reason: '고객 요청' }
test('부분 취소와 재전송, 다른 내용의 키 재사용, 잔여 전량 취소', () => {
  const s = openStore(':memory:', 100)
  const before = s.detail(100)
  const ok = s.execute(cancel, '관리자')
  assert.equal(ok.code, 'ok')
  assert.deepEqual(s.execute(cancel, '관리자'), ok)
  assert.equal(s.execute({ ...cancel, qty: 2 }, '관리자').code, 'invalid')
  assert.equal(s.execute({ ...cancel, key: 'cancel-02' }, '관리자').code, 'conflict')
  const d = s.detail(100)
  assert.ok(d && before)
  assert.equal(d.stock, before.stock + 1)
  assert.equal(d.order.stage, 0)
  assert.equal(d.order.amount, 258000)
  assert.equal(d.logs.length, 1)
  assert.equal(d.logs[0].amount, 129000)
  assert.equal(s.execute({ ...cancel, key: 'cancel-03', qty: 2, version: 2 }, '관리자').code, 'ok')
  const end = s.detail(100)
  assert.equal(end?.order.amount, 0)
  assert.equal(end?.order.stage, 4)
  assert.equal(end?.stock, before.stock + 3)
  assert.equal(s.execute({ ...cancel, key: 'cancel-04', version: 3 }, '관리자').code, 'invalid')
  s.db.close()
})
test('재고 변경 후 오류를 주입해 주문과 재고, 이력 모두 롤백한 다음 재시도', () => {
  const s = openStore(':memory:', 100)
  const original = s.detail(100)
  assert.equal(s.execute(cancel, '관리자', true).code, 'retry')
  assert.deepEqual(s.detail(100), original)
  assert.equal(s.execute(cancel, '관리자').code, 'ok')
  s.db.close()
})
test('권한 거부, 잘못된 수량, 배송 이후 취소, 배송 완료 후 전이 차단', () => {
  const s = openStore(':memory:', 100)
  assert.equal(s.execute(cancel, '운영자').code, 'denied')
  for (const qty of [0, -1, 1.2, 4]) assert.equal(s.execute({ ...cancel, qty }, '관리자').code, 'invalid')
  assert.equal(s.execute({ ...cancel, id: 98 }, '관리자').code, 'invalid')
  const next: Command = { id: 100, version: 1, key: 'advance-1', kind: 'advance' }
  assert.equal(s.execute(next, '조회자').code, 'denied')
  for (const version of [1, 2, 3, 4])
    assert.equal(
      s.execute({ ...next, version, key: `advance-${version}` }, '운영자').code,
      version === 4 ? 'invalid' : 'ok',
    )
  assert.equal(s.detail(100)?.logs.length, 3)
  s.db.close()
})
test('두 SQLite 연결에서 같은 버전을 읽고 저장할 때 갱신 유실 방지, 재시작 뒤 키 유지', () => {
  const dir = mkdtempSync(join(tmpdir(), 'commerce-test-'))
  const file = join(dir, 'orders.db')
  const a = openStore(file, 100),
    b = openStore(file, 100)
  try {
    const v = b.detail(100)?.order.version || 0
    assert.equal(a.execute(cancel, '관리자').code, 'ok')
    assert.equal(
      b.execute({ id: 100, version: v, key: 'write-001', kind: 'note', text: '변경' }, '운영자').code,
      'conflict',
    )
    assert.equal(b.detail(100)?.order.note, '')
  } finally {
    a.db.close()
    b.db.close()
  }
  const c = openStore(file, 100)
  try {
    assert.equal(c.execute(cancel, '관리자').code, 'ok')
    assert.equal(c.detail(100)?.logs.length, 1)
  } finally {
    c.db.close()
    rmSync(dir, { recursive: true })
  }
})
test('주문 2만 건 검색, 다중 필터, 정렬과 페이지 경계', () => {
  const s = openStore()
  const get = (q: string) => s.list(new URLSearchParams(q), '관리자')
  assert.equal(get('').total, 20000)
  assert.equal(get('q=ORD-020000').rows[0].id, 20000)
  const a = get('stage=0&channel=0&sort=2&range=2'),
    b = get('stage=0&channel=0&sort=2&range=2&page=2')
  assert.equal(a.rows.length, 10)
  assert.equal(new Set([...a.rows, ...b.rows].map((o) => o.id)).size, 20)
  assert.ok(
    a.rows.every((o, i) => o.channel === 0 && o.stage === 0 && (!i || o.amount <= a.rows[i - 1].amount)),
  )
  assert.equal(get('page=99999').page, 2000)
  assert.equal(get("q=' OR 1=1").total, 0)
  s.db.close()
})
test('HTTP 권한은 클라이언트 필드 대신 서버 세션을 따르고 동일 환불 두 건을 한 번만 반영', async () => {
  const s = openStore(':memory:', 100)
  const server = api(s)
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  try {
    const addr = server.address()
    assert.ok(addr && typeof addr === 'object')
    const base = `http://127.0.0.1:${addr.port}/api/`
    const first = await fetch(`${base}orders`)
    const cookie = first.headers.get('set-cookie')?.split(';')[0] || ''
    const post = async (p: string, data: unknown) =>
      await (
        await fetch(base + p, {
          method: 'POST',
          headers: { cookie, 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
      ).json()
    await post('role', { role: '조회자' })
    assert.equal((await post('commands', { commands: [cancel], role: '관리자' }))[0].code, 'denied')
    await post('role', { role: '관리자' })
    const results = await Promise.all([1, 2].map(() => post('commands', { commands: [cancel] })))
    assert.ok(results.every((r) => r[0].code === 'ok'))
    assert.equal(s.detail(100)?.logs.length, 1)
  } finally {
    server.close()
    s.db.close()
  }
})
