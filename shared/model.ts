export const catalog = [
  ['노이즈 캔슬링 헤드폰', '미드나잇 블랙', 129000],
  ['클래식 캔버스 토트백', '내추럴', 48500],
  ['머쉬룸 테이블 램프', '오렌지', 79000],
  ['데일리 러닝 스니커즈', '크림 · 250', 89000],
  ['스테인리스 텀블러', '세이지 · 500ml', 32000],
  ['미니 블루투스 스피커', '차콜', 59000],
  ['울 블렌드 니트', '오트밀 · M', 68000],
  ['코튼 볼캡', '네이비', 29000],
  ['레트로 디지털 카메라', '실버', 219000],
] as const
export const channels = ['자사몰', '스마트스토어', '쿠팡', '카카오']
export const states = ['결제 완료', '상품 준비', '배송 중', '배송 완료', '취소 완료']
export const roles = ['관리자', '운영자', '조회자'] as const
export type Role = (typeof roles)[number]
export const sorts = ['최신순', '오래된 순', '결제 금액 높은 순', '결제 금액 낮은 순']
export const ranges = ['전체 기간', '오늘', '최근 7일', '최근 30일']
export type Order = {
  id: number
  no: string
  created: string
  buyer: string
  sku: number
  qty: number
  canceled: number
  channel: number
  stage: number
  version: number
  note: string
  amount: number
}
export type Item = { sku: number; stock: number }
export type Log = {
  id: number
  orderId: number
  no: string
  actor: string
  at: string
  label: string
  amount: number
}
export type Detail = { order: Order; logs: Log[]; stock: number }
export type Listing = {
  rows: Order[]
  counts: number[]
  total: number
  page: number
  stats: number[][]
  today: string
  role: Role
}
export const size = 10
export type Command = { id: number; version: number; key: string } & (
  | { kind: 'note'; text: string }
  | { kind: 'cancel'; qty: number; reason: string }
  | { kind: 'advance' }
)
export type Outcome = {
  id: number
  code: 'ok' | 'conflict' | 'denied' | 'invalid' | 'retry'
  message: string
}
export const reasons = ['고객 요청', '상품 품절', '중복 주문', '배송 지연']
export const money = (n: number) => `${n.toLocaleString('ko-KR')}원`
export const number = (n: number) => n.toLocaleString('ko-KR')
export const orderNo = (id: number) => `ORD-${String(id).padStart(6, '0')}`
export const next = (stage: number) => ['상품 준비', '배송 시작', '배송 완료'][stage]
