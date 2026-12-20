import {
  ChevronRight,
  CircleAlert,
  RefreshCw,
  Inbox,
  ShoppingBag,
  Package,
  Truck,
  RotateCcw,
  ChevronDown,
  CheckCircle2,
} from 'lucide-react'
import { catalog, states, channels, number, type Listing, type Log, money, type Item } from '../shared/model'
import { useRead } from './api'

export function Product({ sku, sub }: { sku: number; sub?: string }) {
  return (
    <div className="product">
      <span
        className="photo"
        style={{ backgroundPosition: `${(sku % 3) * 50}% ${Math.floor(sku / 3) * 50}%` }}
      />
      <div>
        <b>{catalog[sku][0]}</b>
        <small>{sub || catalog[sku][1]}</small>
      </div>
    </div>
  )
}
export function Status({ stage }: { stage: number }) {
  return (
    <span className={`status s${stage}`}>
      <i />
      {states[stage]}
    </span>
  )
}
export function Channel({ id }: { id: number }) {
  return <span className={`shop shop${id}`}>{channels[id]}</span>
}
export function Picker({
  label,
  choices,
  value,
  change,
  icon,
  disabled,
}: {
  label: string
  choices: string[]
  value: string
  change: (v: string) => void
  icon?: React.ReactNode
  disabled?: boolean
}) {
  return (
    <span className="picker">
      {icon}
      {choices[Number(value)] || choices[0]}
      <ChevronDown size={15} />
      <select
        disabled={disabled}
        aria-label={label}
        value={value || '0'}
        onChange={(e) => change(e.target.value)}
      >
        {choices.map((v, i) => (
          <option key={v} value={i}>
            {v}
          </option>
        ))}
      </select>
    </span>
  )
}
export function Loading({ error, reload }: { error?: string; reload: () => void }) {
  return error ? (
    <div role="alert" className="empty">
      <CircleAlert />
      {error}
      <button type="button" onClick={reload}>
        <RefreshCw />
        다시 시도
      </button>
    </div>
  ) : (
    <div className="empty" role="status">
      <RefreshCw className="spin" />
      불러오는 중
    </div>
  )
}
export function Empty() {
  return (
    <div className="empty" role="status">
      <Inbox />
      표시할 내역이 없습니다.
    </div>
  )
}
export function Metrics({ data, choose }: { data: Listing; choose: (v: number) => void }) {
  return (
    <div className="metrics">
      {[0, 1, 2, 4].map((v, i) => {
        const Icon = [ShoppingBag, Package, Truck, RotateCcw][i]
        const series = data.stats[v],
          low = Math.min(...series),
          span = Math.max(...series) - low || 1
        const pts = series.map((n, x) => [x * 16, 32 - (25 * (n - low)) / span])
        const line = pts
          .map(([x, y], j) => (j ? `C${x - 8} ${pts[j - 1][1]},${x - 8} ${y},${x} ${y}` : `M0 ${y}`))
          .join(' ')
        return (
          <button
            type="button"
            key={v}
            className={`metric s${v}`}
            onClick={() => choose(v)}
            title={`최근 7일 ${states[v]}만 보기`}
          >
            <span className="metricLabel">
              <span>
                <Icon size={17} />
              </span>
              {states[v]}
            </span>
            <strong>
              {number(series.reduce((a, b) => a + b))}
              <small>건</small>
            </strong>
            <svg aria-hidden="true" viewBox="0 0 96 40">
              <defs>
                <linearGradient id={`g${v}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="currentColor" stopOpacity=".26" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity=".01" />
                </linearGradient>
              </defs>
              <path d={`${line}V40 H0 Z`} fill={`url(#g${v})`} />
              <path d={line} stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            </svg>
          </button>
        )
      })}
    </div>
  )
}
export function Other({
  stock,
  open,
  revision,
}: {
  stock: boolean
  open: (id: number) => void
  revision: number
}) {
  const state = useRead<(Item | Log)[]>(stock ? 'stock' : 'history', revision)
  if (!state.data) return <Loading {...state} />
  return (
    <section className="sheet extra">
      <h2>{stock ? '상품별 판매 가능 수량' : '최근 100건'} </h2>
      {state.data.length === 0 && <Empty />}
      {state.data.map((r) =>
        'sku' in r ? (
          <div className="entry" key={r.sku}>
            <Product sku={r.sku} />
            <strong>{number(r.stock)}개</strong>
          </div>
        ) : (
          <button key={r.id} type="button" className="entry" onClick={() => open(r.orderId)}>
            <div>
              <b>
                {r.no} · {r.label}
              </b>
              <small>
                {r.at} · {r.actor}
              </small>
            </div>
            <ChevronRight />
          </button>
        ),
      )}
    </section>
  )
}
export function Timeline({ logs }: { logs: Log[] }) {
  return (
    <div className="timeline">
      {logs.map((row) => (
        <div key={row.id}>
          <b>{row.label}</b>
          <small>
            {row.actor} · {row.at}
          </small>
        </div>
      ))}
    </div>
  )
}
export function Feedback({ ok, message }: { ok: boolean; message: string }) {
  return (
    <div className={ok ? 'success' : 'error'} role={ok ? 'status' : 'alert'}>
      {ok ? <CheckCircle2 /> : <CircleAlert />}
      {message}
    </div>
  )
}
export function Amount({ value }: { value: number }) {
  return <strong className="amount">{money(value)}</strong>
}
export function Memo({
  note,
  text,
  edit,
  disabled,
  save,
}: {
  note: string
  text: string
  edit: (value: string | undefined) => void
  disabled: boolean
  save: (text: string) => void
}) {
  return (
    <div>
      <label htmlFor="memo">운영 메모</label>
      <textarea
        id="memo"
        maxLength={200}
        disabled={disabled}
        placeholder="고객 요청이나 처리 내용을 남겨 주세요."
        value={text}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="row">
        <small>{text.length} / 200</small>
        {text !== note && (
          <button type="button" disabled={disabled} onClick={() => edit(undefined)}>
            되돌리기
          </button>
        )}
        <button type="button" disabled={disabled || text.trim() === note} onClick={() => save(text)}>
          메모 저장
        </button>
      </div>
    </div>
  )
}
