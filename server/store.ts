import { DatabaseSync } from 'node:sqlite'
import { bindStore } from '../shared/store.ts'
export function openStore(path = ':memory:', count = 20000) {
  return bindStore(new DatabaseSync(path), count)
}
export type Store = ReturnType<typeof openStore>
