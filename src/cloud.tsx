import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { idb } from './db'
import { useStore, type RemoteRow, type Row } from './store'
import type { Photo } from './types'

export interface CloudConfig {
  url: string
  key: string
}

const CONFIG_KEY = 'supabase-config'

function loadConfig(): CloudConfig | null {
  try {
    const saved = localStorage.getItem(CONFIG_KEY)
    if (saved) return JSON.parse(saved)
  } catch {
    /* ignore */
  }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
  return url && key ? { url, key } : null
}

type Status = 'off' | 'idle' | 'syncing' | 'error'

interface CloudApi {
  config: CloudConfig | null
  setConfig: (c: CloudConfig | null) => void
  client: SupabaseClient | null
  session: Session | null
  status: Status
  error: string | null
  lastSync: number | null
  syncNow: () => Promise<void>
}

const Ctx = createContext<CloudApi | null>(null)

export function CloudProvider({ children }: { children: ReactNode }) {
  const store = useStore()
  const [config, setConfigState] = useState<CloudConfig | null>(loadConfig)
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<Status>('off')
  const [error, setError] = useState<string | null>(null)
  const [lastSync, setLastSync] = useState<number | null>(null)
  const running = useRef(false)
  const again = useRef(false)

  const client = useMemo(() => {
    if (!config) return null
    try {
      return createClient(config.url, config.key, { auth: { persistSession: true, autoRefreshToken: true } })
    } catch {
      return null
    }
  }, [config])

  const setConfig = (c: CloudConfig | null) => {
    if (c) localStorage.setItem(CONFIG_KEY, JSON.stringify(c))
    else localStorage.removeItem(CONFIG_KEY)
    setConfigState(c)
  }

  useEffect(() => {
    setSession(null)
    if (!client) return
    client.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = client.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [client])

  const storeRef = useRef(store)
  storeRef.current = store

  const syncNow = useCallback(async () => {
    if (!client || !session) {
      setStatus('off')
      return
    }
    if (running.current) {
      again.current = true
      return
    }
    running.current = true
    setStatus('syncing')
    try {
      do {
        again.current = false
        await runSync(client, session.user.id, storeRef.current)
      } while (again.current)
      setStatus('idle')
      setError(null)
      setLastSync(Date.now())
    } catch (e) {
      setStatus('error')
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      running.current = false
    }
  }, [client, session])

  // Sync on sign-in, after edits (debounced), when the app comes back to the foreground, and every 5 minutes.
  useEffect(() => {
    if (!session) return
    void syncNow()
    let t: number | undefined
    const unsub = store.subscribe(() => {
      clearTimeout(t)
      t = window.setTimeout(() => void syncNow(), 2500)
    })
    const onVisible = () => document.visibilityState === 'visible' && void syncNow()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    const iv = window.setInterval(() => void syncNow(), 5 * 60 * 1000)
    return () => {
      unsub()
      clearTimeout(t)
      clearInterval(iv)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, syncNow])

  return <Ctx.Provider value={{ config, setConfig, client, session, status, error, lastSync, syncNow }}>{children}</Ctx.Provider>
}

export function useCloud(): CloudApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('CloudProvider missing')
  return v
}

type Store = ReturnType<typeof useStore>

async function runSync(client: SupabaseClient, userId: string, store: Store) {
  // 1. Upload photos that only exist on this phone.
  for (const row of Object.values(store.getRows())) {
    if (row.kind !== 'photo' || row.deleted) continue
    const p = row.data as Photo
    if (p.uploaded) continue
    const blob = await idb.get<Blob>('blobs', p.id)
    if (!blob) continue
    const path = `${userId}/${p.id}.jpg`
    const { error } = await client.storage.from('photos').upload(path, blob, { upsert: true, contentType: 'image/jpeg' })
    if (error) throw new Error(`Photo upload failed: ${error.message}`)
    store.save('photo', { ...p, path, uploaded: true })
  }
  // Remove deleted photos from storage.
  for (const row of Object.values(store.getRows())) {
    if (row.kind === 'photo' && row.deleted && row.dirty && (row.data as Photo).path) {
      await client.storage.from('photos').remove([(row.data as Photo).path!])
    }
  }

  // 2. Pull everything changed on the server since the last pull.
  const metaKey = `lastPulled:${userId}`
  let since = (await idb.get<string>('meta', metaKey)) ?? '1970-01-01T00:00:00Z'
  for (;;) {
    const { data, error } = await client
      .from('records')
      .select('id,kind,data,updated_at,deleted,synced_at')
      .gte('synced_at', since)
      .order('synced_at', { ascending: true })
      .limit(1000)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as (RemoteRow & { synced_at: string })[]
    await store.mergeRemote(rows.map((r) => ({ ...r, updated_at: Number(r.updated_at) })))
    if (!rows.length) break
    const last = rows[rows.length - 1].synced_at
    const progressed = last !== since
    since = last
    await idb.put('meta', since, metaKey)
    if (rows.length < 1000 || !progressed) break
  }

  // 3. Push local changes.
  const dirty: Row[] = Object.values(store.getRows()).filter((r) => r.dirty)
  for (let i = 0; i < dirty.length; i += 500) {
    const chunk = dirty.slice(i, i + 500)
    const { error } = await client.from('records').upsert(
      chunk.map((r) => ({ user_id: userId, id: r.key, kind: r.kind, data: r.data, updated_at: r.updatedAt, deleted: r.deleted })),
      { onConflict: 'user_id,id' },
    )
    if (error) throw new Error(error.message)
    await store.markPushed(chunk.map((r) => ({ key: r.key, updatedAt: r.updatedAt })))
  }
}
