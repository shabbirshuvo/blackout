// Remembers the opened account on this device, so that it also works without a connection. The key in it cannot be read out.
import type { Account } from './account.ts'

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((done) => {
    try {
      const open = indexedDB.open('blackout', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('account')
      // Storage can be switched off. Then the user signs in again next time.
      open.onerror = () => done(null)
      open.onsuccess = () => {
        const db = open.result, change = db.transaction('account', mode), request = work(change.objectStore('account'))
        change.oncomplete = () => { db.close(); done(request.result) }
        change.onerror = change.onabort = () => { db.close(); done(null) }
      }
    } catch { done(null) }
  })
}
export type Kept = Pick<Account, 'username' | 'role' | 'vault' | 'key'>
export const keep = ({ username, role, vault, key }: Kept) => run('readwrite', (s) => s.put({ username, role, vault, key }, 'now'))
export const kept = () => run<Kept | undefined>('readonly', (s) => s.get('now'))
export const forget = () => run('readwrite', (s) => s.delete('now'))
