import { useEffect, useState } from 'react'
import type { Command, Outcome } from '../shared/model'
export async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  if (import.meta.env.MODE === 'pages') {
    const { localRequest } = await import('./local')
    signal?.throwIfAborted()
    return localRequest<T>(path, body)
  }
  const timeout = AbortSignal.timeout(10000)
  const res = await fetch(`/api/${path}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  return data
}
export function useRead<T>(path: string, revision = 0) {
  const [nonce, setNonce] = useState(0)
  const [state, set] = useState<{ key: string; data?: T; error?: string }>({ key: '' })
  const key = `${path}#${revision}#${nonce}`
  useEffect(() => {
    const ctrl = new AbortController()
    request<T>(path, undefined, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) set({ key, data })
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          set({
            key,
            error:
              import.meta.env.MODE === 'pages'
                ? '데모를 열 수 없습니다. 페이지를 새로고침하고 브라우저 저장소 사용이 허용됐는지 확인하세요.'
                : '데이터를 불러오지 못했습니다.',
          })
      })
    return () => ctrl.abort()
  }, [path, key])
  return { ...(state.key === key ? state : {}), reload: () => setNonce((n) => n + 1) }
}
export async function commit(commands: Command[], failIndex?: number) {
  try {
    return await request<Outcome[]>('commands', { commands, failIndex })
  } catch {
    return commands.map(
      ({ id }): Outcome => ({
        id,
        code: 'retry',
        message: '응답을 확인할 수 없습니다. 같은 요청으로 다시 확인하세요.',
      }),
    )
  }
}
export function useRoute() {
  const [search, set] = useState(location.search)
  useEffect(() => {
    const pop = () => set(location.search)
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  const q = new URLSearchParams(search)
  function update(params: Record<string, string | number>, reset = false) {
    const url = new URL(location.href)
    if (reset) url.search = ''
    url.searchParams.delete('page')
    for (const [k, v] of Object.entries(params))
      if (v === '') url.searchParams.delete(k)
      else url.searchParams.set(k, String(v))
    history.pushState(null, '', url)
    set(url.search)
  }
  return { q, update }
}
