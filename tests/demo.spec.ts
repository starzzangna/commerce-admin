import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const home = () => process.env.COMMERCE_TEST_URL || 'https://starzzangna.github.io/commerce-admin/'
test('브라우저 저장 범위와 환불 후 새로고침, 이력·재고 복원과 초기화', async ({ page: p, browser }) => {
  const network: string[] = []
  p.on('request', (r) => {
    if (
      r.method() !== 'GET' ||
      r.url().includes('/api/') ||
      new URL(r.url()).origin !== new URL(home()).origin
    )
      network.push(r.url())
  })
  await p.goto(home())
  await expect(p.getByText('20,000건', { exact: true })).toBeVisible()
  await p.screenshot({ path: 'test-results/demo.png' })
  await button(p, 'ORD-020000').click()
  await button(p, '취소 · 환불').click()
  await expect(p.getByText(/재고 80 → 81개/)).toBeVisible()
  await button(p, '129,000원 환불 확정').click()
  await expect(p.getByText('2개 / 3개')).toBeVisible()
  await p.reload()
  await expect(p.locator('tbody tr').first()).toContainText('258,000원')
  const separate = await browser.newPage()
  try {
    await separate.goto(home())
    await expect(separate.locator('tbody tr').first()).toContainText('387,000원')
  } finally {
    await separate.close()
  }
  await button(p, '재고 관리').click()
  await expect(p.locator('.entry').first()).toContainText('81개')
  await button(p, '변경 이력').click()
  await expect(p.locator('.entry').first()).toContainText('129,000원 환불')
  await button(p, '데모 초기화').click()
  await button(p, '초기화 확인').click()
  await expect(p.locator('tbody tr').first()).toContainText('387,000원')
  expect(network).toEqual([])
})
test('일괄 처리 후 성공 주문의 버전과 이력 확인, 조회자 권한 적용', async ({ page: p }) => {
  await p.goto(home())
  await p.getByLabel('현재 페이지 처리 가능 주문 전체 선택').check()
  await button(p, '일괄 처리').click()
  await p.getByLabel('두 번째 주문 일시 장애 재현').check()
  await p.getByRole('button', { name: /건 처리 시작/ }).click()
  await button(p, '실패 1건만 재시도').click()
  await expect(p.getByRole('dialog')).toContainText('실패 0건')
  await button(p, '완료').click()
  for (const name of ['ORD-020000', 'ORD-019999']) {
    await button(p, name).click()
    await expect(p.getByRole('dialog')).toContainText('버전 2')
    await expect(p.locator('.timeline>div')).toHaveCount(1)
    await p.keyboard.press('Escape')
  }
  await p.getByLabel('데모 권한').selectOption('2')
  await expect(p.getByText(/조회 전용입니다/)).toBeVisible()
  await expect(button(p, '일괄 처리 데모')).toBeDisabled()
})

test('다른 탭의 초기화 이후 이전 버전으로 저장하지 않음', async ({ page: p, context }) => {
  await p.goto(home())
  await button(p, 'ORD-020000').click()
  await p.getByLabel('운영 메모').fill('이전 탭')
  const other = await context.newPage()
  await other.goto(home())
  await button(other, 'ORD-020000').waitFor()
  await button(other, '데모 초기화').click()
  await Promise.all([other.waitForEvent('load'), button(other, '초기화 확인').click()])
  await button(other, 'ORD-020000').waitFor()
  await button(p, '메모 저장').click()
  await expect(p.getByRole('alert')).toContainText('초기화했습니다')
  await button(other, 'ORD-020000').click()
  await expect(other.getByLabel('운영 메모')).toHaveValue('')
})
