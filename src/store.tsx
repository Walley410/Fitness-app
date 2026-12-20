import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { idb } from './db'
import { SEED_EXERCISES } from './seed'
import type { Block, BodyWeight, Exercise, Nutrition, Photo, WorkoutLog } from './types'

export interface KindMap {
  exercise: Exercise
  block: Block
  log: WorkoutLog
  weight: BodyWeight
  photo: Photo
  nutrition: Nutrition
}
export type Kind = keyof KindMap

export interface Row {
  key: string
  kind: Kind
  id: string
  data: unknown
  updatedAt: number
  deleted: boolean
  dirty: boolean
}

export interface RemoteRow {
  id: string
  kind: string
  data: unknown
  updated_at: number
  deleted: boolean
}

interface StoreApi {
  ready: boolean
  rows: Record<string, Row>
  getRows: () => Record<string, Row>
  save: <K extends Kind>(kind: K, item: KindMap[K]) => void
  remove: (kind: Kind, id: string) => void
  mergeRemote: (remote: RemoteRow[]) => Promise<void>
  markPushed: (pushed: { key: string; updatedAt: number }[]) => Promise<void>
  replaceAll: (rows: Row[]) => Promise<void>
  subscribe: (fn: () => void) => () => void
}

const Ctx = createContext<StoreApi | null>(null)

export const rowKey = (kind: Kind, id: string) => `${kind}:${id}`

export function StoreProvider({ children }: { children: ReactNode }) {
  const [rows, setRows] = useState<Record<string, Row>>({})
  const [ready, setReady] = useState(false)
  const rowsRef = useRef(rows)
  const listeners = useRef(new Set<() => void>())

  const commit = useCallback((next: Record<string, Row>) => {
    rowsRef.current = next
    setRows(next)
  }, [])
  const notify = () => listeners.current.forEach((fn) => fn())

  useEffect(() => {
    ;(async () => {
      const all = await idb.all<Row>('records')
      const map: Record<string, Row> = {}
      for (const r of all) map[r.key] = r
      // Add any built-in exercises this phone doesn't have yet (new ones ship with app updates).
      // Ones you deleted keep their deleted marker, so they don't come back.
      const seeds: Row[] = []
      for (const ex of SEED_EXERCISES) {
        const key = rowKey('exercise', ex.id)
        // updatedAt 0: built-in defaults never overwrite your edits from another device.
        if (!map[key]) seeds.push((map[key] = { key, kind: 'exercise', id: ex.id, data: ex, updatedAt: 0, deleted: false, dirty: false }))
      }
      if (seeds.length) await idb.putMany('records', seeds)
      commit(map)
      setReady(true)
    })()
  }, [commit])

  const write = useCallback(
    (row: Row) => {
      commit({ ...rowsRef.current, [row.key]: row })
      void idb.put('records', row)
      notify()
    },
    [commit],
  )

  const api = useMemo<StoreApi>(
    () => ({
      ready,
      rows,
      getRows: () => rowsRef.current,
      save: (kind, item) => {
        const id = (item as { id: string }).id
        write({ key: rowKey(kind, id), kind, id, data: item, updatedAt: Date.now(), deleted: false, dirty: true })
      },
      remove: (kind, id) => {
        const key = rowKey(kind, id)
        const prev = rowsRef.current[key]
        if (!prev) return
        write({ ...prev, deleted: true, updatedAt: Date.now(), dirty: true })
      },
      mergeRemote: async (remote) => {
        const next = { ...rowsRef.current }
        const changed: Row[] = []
        for (const r of remote) {
          const local = next[r.id]
          if (local && local.updatedAt > r.updated_at) continue
          if (local && local.updatedAt === r.updated_at && local.deleted === r.deleted && !local.dirty) continue
          const row: Row = { key: r.id, kind: r.kind as Kind, id: r.id.slice(r.kind.length + 1), data: r.data, updatedAt: r.updated_at, deleted: r.deleted, dirty: false }
          next[r.id] = row
          changed.push(row)
        }
        if (changed.length) {
          commit(next)
          await idb.putMany('records', changed)
        }
      },
      markPushed: async (pushed) => {
        const next = { ...rowsRef.current }
        const changed: Row[] = []
        for (const p of pushed) {
          const row = next[p.key]
          if (row && row.dirty && row.updatedAt === p.updatedAt) {
            next[p.key] = { ...row, dirty: false }
            changed.push(next[p.key])
          }
        }
        if (changed.length) {
          commit(next)
          await idb.putMany('records', changed)
        }
      },
      replaceAll: async (incoming) => {
        const next = { ...rowsRef.current }
        for (const r of incoming) {
          const local = next[r.key]
          if (!local || local.updatedAt <= r.updatedAt) next[r.key] = { ...r, dirty: true }
        }
        commit(next)
        await idb.putMany('records', Object.values(next))
        notify()
      },
      subscribe: (fn) => {
        listeners.current.add(fn)
        return () => listeners.current.delete(fn)
      },
    }),
    [ready, rows, write, commit],
  )

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function useStore(): StoreApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('StoreProvider missing')
  return v
}

export function useList<K extends Kind>(kind: K): KindMap[K][] {
  const { rows } = useStore()
  return useMemo(
    () =>
      Object.values(rows)
        .filter((r) => r.kind === kind && !r.deleted)
        .map((r) => r.data as KindMap[K]),
    [rows, kind],
  )
}

export function useItem<K extends Kind>(kind: K, id: string | undefined): KindMap[K] | undefined {
  const { rows } = useStore()
  if (!id) return undefined
  const r = rows[rowKey(kind, id)]
  return r && !r.deleted ? (r.data as KindMap[K]) : undefined
}

export function useExerciseMap(): Map<string, Exercise> {
  const list = useList('exercise')
  return useMemo(() => new Map(list.map((e) => [e.id, e])), [list])
}
