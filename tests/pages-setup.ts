import { preview } from 'vite'
export default async function setup() {
  const server = await preview({ mode: 'pages', preview: { host: '127.0.0.1', port: 0 } })
  const address = server.httpServer.address()
  if (!address || typeof address === 'string') throw Error('미리보기 서버 시작 실패')
  process.env.COMMERCE_TEST_URL = `http://127.0.0.1:${address.port}/commerce-admin/`
  return async () => {
    await server.close()
  }
}
