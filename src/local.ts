let worker: Worker | undefined
let sequence = 0
const pending = new Map<number, { resolve: (value: unknown) => void; reject: () => void }>()
function failed() {
  worker?.terminate()
  worker = undefined
  for (const entry of pending.values()) entry.reject()
  pending.clear()
}
export function localRequest<T>(path: string, body: unknown): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./sqlite.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = failed
    worker.onmessage = ({ data }) => {
      const entry = pending.get(data.id)
      pending.delete(data.id)
      if (data.error) entry?.reject()
      else entry?.resolve(data.value)
    }
  }
  const target = worker
  return new Promise((resolve, reject) => {
    const id = ++sequence
    const timeout = setTimeout(failed, 30000)
    pending.set(id, {
      resolve(value) {
        clearTimeout(timeout)
        resolve(value as T)
      },
      reject() {
        clearTimeout(timeout)
        reject(Error('브라우저 저장소에 접근하지 못했습니다.'))
      },
    })
    target.postMessage({ id, path, body })
  })
}
