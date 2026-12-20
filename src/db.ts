// Tiny IndexedDB wrapper. Stores: records (all app data), blobs (photo images), meta (flags).
type StoreName = 'records' | 'blobs' | 'meta'

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('fitness-app', 1)
      req.onupgradeneeded = () => {
        const db = req.result
        db.createObjectStore('records', { keyPath: 'key' })
        db.createObjectStore('blobs')
        db.createObjectStore('meta')
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const req = fn(tx.objectStore(store))
    tx.oncomplete = () => resolve(req ? (req.result as T) : (undefined as T))
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export const idb = {
  all<T>(store: StoreName): Promise<T[]> {
    return run<T[]>(store, 'readonly', (s) => s.getAll())
  },
  get<T>(store: StoreName, key: string): Promise<T | undefined> {
    return run<T | undefined>(store, 'readonly', (s) => s.get(key))
  },
  put(store: StoreName, value: unknown, key?: string): Promise<void> {
    return run<void>(store, 'readwrite', (s) => {
      s.put(value, key)
    })
  },
  putMany(store: StoreName, values: unknown[]): Promise<void> {
    return run<void>(store, 'readwrite', (s) => {
      for (const v of values) s.put(v)
    })
  },
  del(store: StoreName, key: string): Promise<void> {
    return run<void>(store, 'readwrite', (s) => {
      s.delete(key)
    })
  },
}
