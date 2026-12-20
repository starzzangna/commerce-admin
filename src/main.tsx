import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef } from 'react'
import {
  Layers,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
  Package,
  ShoppingBag,
  History,
  Home,
  FlaskConical,
  Play,
  CalendarDays,
  RefreshCw,
  Search,
  Download,
  Menu,
  X,
  ListFilter,
  ArrowUpDown,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { Dialog } from '@forma-ui/react'
import {
  states,
  roles,
  sorts,
  channels,
  ranges,
  number,
  size,
  next,
  catalog,
  type Listing,
  type Role,
  type Order,
} from '../shared/model'
import { useRead, useRoute, request } from './api'
import { Metrics, Picker, Loading, Other, Product, Status, Channel, Amount, Feedback } from './ui'
import { Inspector, Batch, Demo } from './operations'
import '@forma-ui/react/styles.css'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './style.css'

const links = ['주문 관리', '취소·환불', '재고 관리', '변경 이력']
const pages = ['orders', 'returns', 'inventory', 'history']
function exportOrders(rows: Order[]) {
  const lines = [
    [
      '주문 번호',
      '주문 일시',
      '주문자',
      '상품명',
      '판매처',
      '잔여 수량',
      '실결제 금액',
      '처리 상태',
      '취소 수량',
    ],
    ...rows.map((o) => [
      o.no,
      o.created,
      o.buyer,
      catalog[o.sku][0],
      channels[o.channel],
      o.qty - o.canceled,
      o.amount,
      states[o.stage],
      o.canceled,
    ]),
  ]
  const url = URL.createObjectURL(
    new Blob([`\uFEFF${lines.map((row) => row.join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = `orders-${rows[0].no}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function App() {
  const { q, update } = useRoute()
  const page = Math.max(0, pages.indexOf(q.get('view') || ''))
  const [rev, bump] = useState(0)
  const [collapsed, shrink] = useState(false)
  const [drawer, show] = useState(false)
  const [resetting, reset] = useState(false)
  const local = import.meta.env.MODE === 'pages'
  const [roleError, setError] = useState('')
  const [switching, setSwitch] = useState(false)
  const [modal, open] = useState<number | 'demo' | Order[] | null>(null)
  const [selected, select] = useState<number[]>([])
  const listQuery = new URLSearchParams(q)
  if (page === 1) listQuery.set('returns', '1')
  else listQuery.delete('returns')
  const state = useRead<Listing>(`orders?${listQuery}`, rev)
  const { data } = state
  const [lastRole, saveRole] = useState<Role>()
  const role = data?.role || lastRole || '조회자'
  const rows = data?.rows || []
  const pickable = rows.filter((o) => next(o.stage) && role !== '조회자')
  const checked = pickable.filter((o) => selected.includes(o.id))
  const checkRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (checkRef.current)
      checkRef.current.indeterminate = checked.length > 0 && checked.length < pickable.length
  }, [checked.length, pickable.length])
  const trigger = useRef<HTMLElement | null>(null)
  const [restoreFocus, restore] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const search = q.toString()
  useEffect(() => {
    document.title = `${links[page]} · Commerce Admin`
    select([])
    window.scrollTo(0, 0)
  }, [page, search])
  useEffect(() => {
    if (data) saveRole(data.role)
  }, [data])
  function change() {
    select([])
    bump((n) => n + 1)
  }
  function inspect(id: number | 'demo' | Order[]) {
    trigger.current = document.activeElement as HTMLElement
    open(id)
  }
  function close() {
    open(null)
    restore(true)
  }
  useEffect(() => {
    if (!restoreFocus || modal !== null || (!data && !state.error)) return
    const before = trigger.current
    const replacement = before?.dataset.order
      ? document.getElementById(`order-${before.dataset.order}`)
      : null
    if (before?.isConnected && !before.matches(':disabled')) before.focus()
    else if (replacement) replacement.focus()
    else heading.current?.focus()
    restore(false)
  }, [restoreFocus, modal, data, state.error])
  const props = { close, changed: change, role }
  async function switchRole(v: string) {
    setSwitch(true)
    try {
      await request('role', { role: roles[Number(v)] })
      saveRole(roles[Number(v)])
      setError('')
      change()
    } catch {
      setError('역할을 확인할 수 없습니다. 새로고침 후 다시 선택하세요.')
      change()
    } finally {
      setSwitch(false)
    }
  }
  const nav = (
    <>
      <div className="brand">
        <img src={`${import.meta.env.BASE_URL}brand.svg`} alt="" />
        Commerce
      </div>
      <nav aria-label="운영 메뉴">
        <span className="group">스토어 운영</span>
        {links.map((name, i) => {
          const Icon = [ShoppingBag, RotateCcw, Package, History][i]
          return (
            <button
              type="button"
              key={name}
              aria-current={page === i ? 'page' : undefined}
              onClick={() => {
                show(false)
                update({ view: pages[i] }, true)
                requestAnimationFrame(() => heading.current?.focus())
              }}
            >
              <Icon />
              {name}
            </button>
          )
        })}
      </nav>
      <div className="sidebarBottom">
        <div className="demoBox">
          <FlaskConical />
          <b>데모 환경</b>
          <p>
            {local
              ? '변경 내용은 이 브라우저에만 저장됩니다. 실제 결제나 배송은 진행되지 않습니다.'
              : '모의 주문 데이터로 운영 흐름을 체험할 수 있습니다.'}
          </p>
        </div>
        <span>
          <Layers />
          Commerce Admin
        </span>
      </div>
    </>
  )
  const last = Math.ceil((data?.total || 0) / size)
  const current = data?.page || 1
  const start = Math.max(1, Math.min(current - 2, last - 4))
  const clear = () => update({ view: pages[page] }, true)
  const filters = ['q', 'range', 'stage', 'channel', 'sort'].some((k) => q.get(k))
  const stage = q.get('stage')
  const disabled = role === '조회자' || switching || !!state.error
  return (
    <div className={`app${collapsed ? ' slim' : ''}`}>
      <a href="#main" className="skip">
        본문으로 이동
      </a>
      <aside>{nav}</aside>
      {local && (
        <Dialog title="데모 초기화" open={resetting} onOpenChange={reset}>
          <p>
            이 브라우저에서 변경한 주문, 메모, 재고와 이력을 초기화합니다. 다른 탭에서 진행 중인 작업은 닫고
            다시 열어 주세요.
          </p>
          <div className="buttons">
            <button type="button" onClick={() => reset(false)}>
              취소
            </button>
            <button
              type="button"
              className="danger"
              onClick={async () => {
                try {
                  await request('reset', {})
                  location.replace(import.meta.env.BASE_URL)
                } catch {
                  reset(false)
                  setError('초기화할 수 없습니다. 브라우저 저장소를 확인하세요.')
                }
              }}
            >
              초기화 확인
            </button>
          </div>
        </Dialog>
      )}
      <Dialog title="메뉴" open={drawer} onOpenChange={show}>
        {nav}
      </Dialog>
      <div className="workspace">
        <header>
          <div className="crumbs">
            <button type="button" className="icon mobile" aria-label="메뉴 열기" onClick={() => show(true)}>
              <Menu />
            </button>
            <button
              type="button"
              className="icon desktop"
              aria-label={collapsed ? '메뉴 펼치기' : '메뉴 접기'}
              onClick={() => shrink(!collapsed)}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </button>
            <Home className="desktop" />
            <ChevronRight className="desktop" />
            {links[page]}
          </div>
          <div className="profile">
            {local ? (
              <button
                type="button"
                className="demoTag"
                title="이 브라우저의 모의 주문을 초기화합니다"
                onClick={() => reset(true)}
              >
                <RotateCcw />
                데모 초기화
              </button>
            ) : (
              <span className="demoTag">
                <i />
                데모
              </span>
            )}
            <span className="avatar">{role[0]}</span>
            <Picker
              label="데모 권한"
              choices={[...roles]}
              value={String(roles.indexOf(role))}
              change={switchRole}
              disabled={switching || !data}
            />
          </div>
        </header>
        <main id="main">
          <div className="title row">
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {links[page]}
              </h1>
              {page === 0 ? (
                <p>최근 7일 주문 현황 {data && <span>· {data.today.replaceAll('-', '.')} 기준</span>}</p>
              ) : (
                <p>
                  {
                    [
                      '',
                      '취소 수량이 있는 주문과 잔여 결제 금액입니다.',
                      '주문 취소 시 판매 가능한 재고가 복원됩니다.',
                      '최근 처리된 주문을 선택해 세부 이력을 확인하세요.',
                    ][page]
                  }
                </p>
              )}
            </div>
            {page === 0 ? (
              <button type="button" className="primary" disabled={disabled} onClick={() => inspect('demo')}>
                <Play size={16} />
                일괄 처리 데모
              </button>
            ) : (
              <button type="button" className="icon" aria-label="새로고침" onClick={change}>
                <RefreshCw />
              </button>
            )}
          </div>
          {roleError && <Feedback ok={false} message={roleError} />}
          {(data || lastRole) && role === '조회자' && (
            <p className="notice">조회 전용입니다. 주문 처리는 상단에서 운영자 또는 관리자로 전환하세요.</p>
          )}
          {page > 1 ? (
            <Other stock={page === 2} revision={rev} open={inspect} />
          ) : (
            <>
              {page === 0 &&
                (data ? (
                  <Metrics data={data} choose={(v) => update({ range: 2, stage: v }, true)} />
                ) : (
                  <div className="metricLoad" />
                ))}
              <section className="sheet" aria-label="주문 목록">
                <div className="actions row">
                  <h2>
                    주문 목록 <span>{data ? number(data.total) : '–'}건</span>
                  </h2>
                  <div className="tools">
                    <button
                      type="button"
                      aria-label="새로고침"
                      title="새로고침"
                      className="icon"
                      onClick={change}
                    >
                      <RefreshCw size={17} />
                    </button>
                    <button
                      type="button"
                      disabled={!rows.length}
                      onClick={() => exportOrders(checked.length ? checked : rows)}
                      title="선택한 주문 또는 현재 페이지를 저장합니다"
                    >
                      <Download />
                      {checked.length ? '선택' : '현재 페이지'} CSV
                    </button>
                  </div>
                </div>
                <div className="filters">
                  <form
                    aria-label="주문 검색"
                    key={q.get('q') || ''}
                    onSubmit={(e) => {
                      e.preventDefault()
                      update({ q: String(new FormData(e.currentTarget).get('q')).trim() })
                    }}
                  >
                    <button type="submit" className="icon" aria-label="검색">
                      <Search />
                    </button>
                    <input
                      type="search"
                      maxLength={60}
                      name="q"
                      aria-label="주문 검색"
                      defaultValue={q.get('q') || ''}
                      placeholder="주문번호, 주문자, 상품명 검색"
                    />
                  </form>
                  <Picker
                    label="주문 상태"
                    choices={['전체 상태', ...states]}
                    icon={<ListFilter />}
                    value={stage ? String(Number(stage) + 1) : '0'}
                    change={(v) => update({ stage: v === '0' ? '' : Number(v) - 1 })}
                  />
                  <Picker
                    label="판매처"
                    choices={['전체 판매처', ...channels]}
                    value={q.get('channel') !== null ? String(Number(q.get('channel')) + 1) : '0'}
                    change={(v) => update({ channel: v === '0' ? '' : Number(v) - 1 })}
                  />
                  <Picker
                    label="주문 기간"
                    icon={<CalendarDays />}
                    choices={ranges}
                    value={q.get('range') || ''}
                    change={(v) => update({ range: v === '0' ? '' : v })}
                  />
                  <Picker
                    label="정렬"
                    choices={sorts}
                    icon={<ArrowUpDown />}
                    value={q.get('sort') || ''}
                    change={(v) => update({ sort: v === '0' ? '' : v })}
                  />
                  {filters && (
                    <button type="button" className="reset" onClick={clear}>
                      <RotateCcw />
                      초기화
                    </button>
                  )}
                </div>
                {checked.length > 0 && (
                  <div className="selection row">
                    <b>{checked.length}건 선택</b>
                    <div className="tools">
                      <button type="button" onClick={() => select([])}>
                        <X />
                        선택 해제
                      </button>
                      <button type="button" className="primary" onClick={() => inspect(checked)}>
                        <Check />
                        일괄 처리
                      </button>
                    </div>
                  </div>
                )}
                {!data ? (
                  <Loading {...state} />
                ) : !rows.length ? (
                  <div className="empty" role="status">
                    검색 조건에 맞는 주문이 없습니다.
                    <button type="button" onClick={clear}>
                      조건 초기화
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="tableWrap">
                      <table>
                        <caption className="sr">주문 목록 · 주문번호를 누르면 상세가 열립니다.</caption>
                        <thead>
                          <tr>
                            <th>
                              <input
                                type="checkbox"
                                ref={checkRef}
                                aria-label="현재 페이지 처리 가능 주문 전체 선택"
                                disabled={!pickable.length}
                                checked={checked.length > 0 && checked.length === pickable.length}
                                onChange={(e) => select(e.target.checked ? pickable.map((o) => o.id) : [])}
                              />
                            </th>
                            {[
                              '주문번호 / 주문일시',
                              '상품 정보',
                              '주문자',
                              '판매처',
                              '실결제 금액',
                              '주문 상태',
                              '상세',
                            ].map((h) => (
                              <th scope="col" key={h}>
                                {h === '상세' ? <span className="sr">{h}</span> : h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((o) => (
                            <tr key={o.id} className={selected.includes(o.id) ? 'chosen' : ''}>
                              <td>
                                <input
                                  type="checkbox"
                                  aria-label={`${o.no} 선택`}
                                  disabled={!pickable.includes(o)}
                                  checked={selected.includes(o.id)}
                                  onChange={(e) =>
                                    select(
                                      e.target.checked
                                        ? [...selected, o.id]
                                        : selected.filter((id) => id !== o.id),
                                    )
                                  }
                                />
                              </td>
                              <td>
                                <button
                                  type="button"
                                  id={`order-${o.id}`}
                                  data-order={o.id}
                                  className="text"
                                  onClick={() => inspect(o.id)}
                                >
                                  {o.no}
                                </button>
                                <small>{o.created.slice(0, 16).replaceAll('-', '.')}</small>
                              </td>
                              <td>
                                <Product
                                  sku={o.sku}
                                  sub={`${catalog[o.sku][1]} · ${o.qty}개${o.canceled ? ` (${o.canceled}개 취소)` : ''}`}
                                />
                              </td>
                              <td>{o.buyer}</td>
                              <td>
                                <Channel id={o.channel} />
                              </td>
                              <td>
                                <Amount value={o.amount} />
                              </td>
                              <td>
                                <Status stage={o.stage} />
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="icon"
                                  data-order={o.id}
                                  aria-label={`${o.no} 상세 보기`}
                                  onClick={() => inspect(o.id)}
                                >
                                  <ChevronRight />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="pagination">
                      <small role="status">
                        총 {number(data.total)}건 중 {number((current - 1) * size + 1)}–
                        {number((current - 1) * size + rows.length)}건
                      </small>
                      <div>
                        <button
                          type="button"
                          aria-label="첫 페이지"
                          disabled={current === 1}
                          onClick={() => update({ page: 1 })}
                        >
                          <ChevronsLeft />
                        </button>
                        <button
                          type="button"
                          aria-label="이전 페이지"
                          disabled={current === 1}
                          onClick={() => update({ page: current - 1 })}
                        >
                          <ChevronLeft />
                        </button>
                        {Array.from({ length: Math.min(last, 5) }, (_, i) => start + i).map((n) => (
                          <button
                            type="button"
                            key={n}
                            aria-current={n === current ? 'page' : undefined}
                            onClick={() => update({ page: n })}
                          >
                            {n}
                          </button>
                        ))}
                        <button
                          type="button"
                          aria-label="다음 페이지"
                          disabled={current === last}
                          onClick={() => update({ page: current + 1 })}
                        >
                          <ChevronRight />
                        </button>
                        <button
                          type="button"
                          aria-label="마지막 페이지"
                          disabled={current === last}
                          onClick={() => update({ page: last })}
                        >
                          <ChevronsRight />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            </>
          )}
        </main>
      </div>
      {modal === 'demo' ? (
        <Demo {...props} />
      ) : typeof modal === 'number' ? (
        <Inspector {...props} id={modal} />
      ) : modal ? (
        <Batch {...props} rows={modal} />
      ) : null}
    </div>
  )
}
createRoot(document.getElementById('root') as HTMLElement).render(<App />)
