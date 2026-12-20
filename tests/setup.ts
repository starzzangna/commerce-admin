import { api } from '../server/http.ts'
import { openStore } from '../server/store.ts'
export default async function setup() {
  const store = openStore()
  const server = api(store)
  await new Promise<void>((done, fail) => {
    server.once('error', fail)
    server.listen(0, '127.0.0.1', done)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('테스트 서버 주소를 확인하세요.')
  process.env.COMMERCE_TEST_URL = `http://127.0.0.1:${address.port}`
  return async () => {
    await new Promise<void>((done) => server.close(() => done()))
    store.db.close()
  }
}
