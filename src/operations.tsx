import { useState, useRef, useEffect } from 'react'
import { Dialog } from '@forma-ui/react'
import { AlertTriangle, Check, ArrowRight, RotateCcw } from 'lucide-react'
import {
  type Command,
  type Role,
  type Order,
  type Outcome,
  type Detail,
  type Listing,
  catalog,
  next,
  money,
  states,
  reasons,
  channels,
} from '../shared/model'
import { Product, Status, Loading, Timeline, Feedback, Memo } from './ui'
import { commit, useRead } from './api'
type Props = { close: () => void; changed: () => void; role: Role }
const base = (o: Order) => ({ key: crypto.randomUUID(), id: o.id, version: o.version })
export function Inspector({ id, close, changed, role }: Props & { id: number }) {
  const state = useRead<Detail>(`orders/${id}`)
  const [result, set] = useState<Outcome>()
  const [draft, edit] = useState<string>()
  const dirty = draft !== undefined && draft !== state.data?.order.note
  const [pending, wait] = useState<Command>()
  const [busy, lock] = useState(false)
  const [confirm, ask] = useState(false)
  const [qty, choose] = useState(1)
  const [why, reason] = useState(reasons[0])
  const feedback = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (result) feedback.current?.focus()
  }, [result])
  const detail = state.data
  async function submit(cmd: Command) {
    lock(true)
    const [r] = await commit([cmd])
    set(r)
    lock(false)
    wait(r.code === 'retry' ? cmd : undefined)
    if (r.code === 'ok') {
      if (cmd.kind === 'note') edit(undefined)
      state.reload()
      changed()
      ask(false)
      choose(1)
    }
  }
  const blocked = !!pending || busy || result?.code === 'conflict' || result?.code === 'denied'
  const o = detail?.order
  const left = o ? o.qty - o.canceled : 0
  return (
    <Dialog
      open
      title="주문 상세"
      onOpenChange={() => {
        if (!busy) close()
      }}
    >
      <div className="inspector">
        {result && (
          <div tabIndex={-1} ref={feedback}>
            <Feedback ok={result.code === 'ok'} message={result.message} />
            {pending && (
              <button type="button" disabled={busy} onClick={() => submit(pending)}>
                같은 요청 재시도
              </button>
            )}
            {result.code === 'conflict' && (
              <button
                type="button"
                onClick={() => {
                  set(undefined)
                  state.reload()
                  changed()
                  ask(false)
                  choose(1)
                }}
              >
                최신 주문 불러오기
              </button>
            )}
          </div>
        )}
        {!o || !detail ? (
          <Loading {...state} />
        ) : (
          <>
            <div className="row">
              <h3>{o.no}</h3>
              <Status stage={o.stage} />
            </div>
            <small>
              {o.created} · {o.buyer} · {channels[o.channel]} · 버전 {o.version}
            </small>
            <div className="orderLine">
              <Product sku={o.sku} sub={`${catalog[o.sku][1]} · ${money(catalog[o.sku][2])} × ${o.qty}개`} />
              <dl>
                <dt>잔여 수량 / 주문 수량</dt>
                <dd>
                  {left}개 / {o.qty}개
                </dd>
                <dt>현재 판매 가능 재고</dt>
                <dd>{detail.stock}개</dd>
                <dt>누적 환불액</dt>
                <dd>{money(o.canceled * catalog[o.sku][2])}</dd>
                <dt>실결제 금액</dt>
                <dd>{money(o.amount)}</dd>
              </dl>
            </div>
            {role === '조회자' ? (
              <small>조회자는 주문을 변경할 수 없습니다.</small>
            ) : (
              <>
                {next(o.stage) && !confirm && (
                  <div className="buttons">
                    {o.stage < 2 && role === '관리자' && (
                      <button
                        type="button"
                        disabled={blocked || dirty}
                        onClick={() => {
                          ask(true)
                          set(undefined)
                        }}
                      >
                        취소 · 환불
                      </button>
                    )}
                    <button
                      type="button"
                      className="primary"
                      disabled={blocked || dirty}
                      onClick={() => submit({ ...base(o), kind: 'advance' })}
                    >
                      {next(o.stage)} 처리
                      <ArrowRight />
                    </button>
                  </div>
                )}
                {o.stage < 2 && role === '운영자' && (
                  <small>취소와 환불은 관리자만 처리할 수 있습니다.</small>
                )}
                {confirm && (
                  <section className="cancel">
                    <h3>취소 · 모의 환불</h3>
                    <div className="row">
                      <label>
                        취소 수량
                        <select
                          value={qty}
                          disabled={blocked}
                          onChange={(e) => choose(Number(e.target.value))}
                        >
                          {Array.from({ length: left }, (_, i) => (
                            <option key={i + 1} value={i + 1}>
                              {i + 1}개
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        취소 사유
                        <select disabled={blocked} value={why} onChange={(e) => reason(e.target.value)}>
                          {reasons.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <p>
                      {qty === left ? '전량' : '부분'} 취소 후 잔여 {left - qty}개 · 재고 {detail.stock} →{' '}
                      {detail.stock + qty}개
                    </p>
                    <div className="buttons">
                      <button type="button" disabled={blocked} onClick={() => ask(false)}>
                        돌아가기
                      </button>
                      <button
                        type="button"
                        className="danger"
                        disabled={blocked}
                        onClick={() => submit({ ...base(o), kind: 'cancel', qty, reason: why })}
                      >
                        {money(catalog[o.sku][2] * qty)} 환불 확정
                      </button>
                    </div>
                  </section>
                )}
              </>
            )}
            <Memo
              text={draft ?? o.note}
              edit={edit}
              note={o.note}
              disabled={role === '조회자' || blocked || confirm}
              save={(text) => submit({ ...base(o), kind: 'note', text })}
            />
            {dirty && (
              <small role="status">메모를 저장하거나 기존 내용으로 되돌린 후 주문을 처리하세요.</small>
            )}
            <h3>변경 이력</h3>
            <Timeline logs={detail.logs} />
            <small>{o.created} · 주문 접수</small>
          </>
        )}
      </div>
    </Dialog>
  )
}

export function Demo(props: Props) {
  const state = useRead<Listing>('orders?stage=0')
  if (!state.data)
    return (
      <Dialog title="일괄 처리 데모" open onOpenChange={props.close}>
        <Loading {...state} />
      </Dialog>
    )
  if (state.data.rows.length < 3)
    return (
      <Dialog title="일괄 처리 데모" open onOpenChange={props.close}>
        결제 완료 주문이 3건 이상 필요합니다.
      </Dialog>
    )
  return <Batch {...props} demo rows={state.data.rows.slice(0, 3)} />
}
export function Batch({ close, changed, rows, demo = false }: Props & { rows: Order[]; demo?: boolean }) {
  const [commands] = useState(() => rows.map((o): Command => ({ ...base(o), kind: 'advance' })))
  const [outcomes, set] = useState<Outcome[]>([])
  const [busy, lock] = useState(false)
  const [fail, toggle] = useState(demo)
  const retry = outcomes.filter((r) => r.code === 'retry')
  const success = outcomes.filter((r) => r.code === 'ok').length
  const summary = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (outcomes.length) summary.current?.focus()
  }, [outcomes])
  async function run() {
    lock(true)
    const todo = outcomes.length ? commands.filter((c) => retry.some((r) => r.id === c.id)) : commands
    const result = await commit(todo, !outcomes.length && fail ? 1 : undefined)
    set([...outcomes.filter((r) => r.code !== 'retry'), ...result])
    changed()
    lock(false)
  }
  return (
    <Dialog
      title={demo ? '일괄 처리 데모' : '주문 일괄 처리'}
      open
      onOpenChange={() => {
        if (!busy) close()
      }}
    >
      <div className="batch">
        {!outcomes.length ? (
          <>
            <p>
              {demo
                ? '최근 결제 완료 주문 3건을 상품 준비로 변경합니다. 두 번째 주문만 실패하도록 설정했습니다.'
                : '각 주문을 다음 단계로 변경합니다. 처리한 주문은 이전 단계로 되돌릴 수 없습니다.'}
            </p>
            {rows.length > 1 && !demo && (
              <label className="simulate">
                <input type="checkbox" checked={fail} onChange={(e) => toggle(e.target.checked)} />두 번째
                주문 일시 장애 재현
              </label>
            )}
            <small>데모 데이터에 변경이 저장됩니다. 실제 출고는 진행되지 않습니다.</small>
          </>
        ) : (
          <div ref={summary} tabIndex={-1}>
            <Feedback
              ok={success === rows.length}
              message={`성공 ${success}건 · 실패 ${rows.length - success}건`}
            />
            {retry.length > 0 && <p>성공한 주문은 유지하고 일시 실패 건만 다시 처리합니다.</p>}
          </div>
        )}
        {rows.map((o) => {
          const r = outcomes.find((r) => r.id === o.id)
          return (
            <div key={o.id} className="batchRow">
              <div>
                <b>
                  {o.no} · {o.buyer}
                </b>
                <small>{r?.message || `${states[o.stage]} → ${states[o.stage + 1]}`}</small>
              </div>
              {r && (r.code === 'ok' ? <Check color="#00765e" /> : <AlertTriangle color="#bb3f29" />)}
            </div>
          )
        })}
        <div className="buttons">
          <button type="button" disabled={busy} onClick={close}>
            {outcomes.length ? '완료' : '취소'}
          </button>
          {(!outcomes.length || retry.length > 0) && (
            <button type="button" className="primary" disabled={busy} onClick={run}>
              {busy ? (
                '처리 중'
              ) : retry.length ? (
                <>
                  <RotateCcw />
                  실패 {retry.length}건만 재시도
                </>
              ) : (
                `${rows.length}건 처리 시작`
              )}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
