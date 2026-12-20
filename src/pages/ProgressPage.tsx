import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { idb } from '../db'
import { addDays, fmt, mondayOf, today } from '../dates'
import { uid } from '../program'
import { useList, useStore } from '../store'
import type { Nutrition, Pose } from '../types'
import { getUnit, LineChart, movingAverage, PhotoImg } from '../ui'

type Tab = 'weight' | 'photos' | 'food'

export default function ProgressPage() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'weight'
  return (
    <div>
      <h1>Progress</h1>
      <div className="seg">
        {(['weight', 'photos', 'food'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setParams({ tab: t }, { replace: true })}>
            {t === 'weight' ? 'Body weight' : t === 'photos' ? 'Photos' : 'Food'}
          </button>
        ))}
      </div>
      {tab === 'weight' && <WeightTab />}
      {tab === 'photos' && <PhotosTab />}
      {tab === 'food' && <FoodTab />}
    </div>
  )
}

const RANGES = [
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: '1y', days: 365 },
  { label: 'All', days: 100000 },
]

function WeightTab() {
  const { save, remove } = useStore()
  const weights = [...useList('weight')].sort((a, b) => a.date.localeCompare(b.date))
  const unit = getUnit()
  const t = today()
  const [date, setDate] = useState(t)
  const [w, setW] = useState('')
  const [range, setRange] = useState(90)
  const shown = weights.filter((x) => x.date >= addDays(t, -range))
  const points = shown.map((x) => ({ x: x.date, y: x.weight }))
  const latest = weights.at(-1)
  const change = (days: number) => {
    if (!latest) return null
    const past = [...weights].reverse().find((x) => x.date <= addDays(latest.date, -days))
    return past ? Math.round((latest.weight - past.weight) * 10) / 10 : null
  }
  const sign = (n: number | null) => (n == null ? '–' : `${n > 0 ? '+' : ''}${n}`)

  return (
    <div>
      <div className="card">
        <div className="row">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 150 }} />
          <input className="grow" type="number" inputMode="decimal" placeholder={unit} value={w} onChange={(e) => setW(e.target.value)} />
          <button
            className="btn-primary"
            onClick={() => {
              const n = parseFloat(w)
              if (!n || !date) return
              save('weight', { id: `bw-${date}`, date, weight: n, source: 'manual' })
              setW('')
            }}
          >
            Add
          </button>
        </div>
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="stat"><div className="v">{latest ? latest.weight : '–'}</div><div className="l">Current {unit}</div></div>
        <div className="stat"><div className="v">{sign(change(7))}</div><div className="l">7 days</div></div>
        <div className="stat"><div className="v">{sign(change(30))}</div><div className="l">30 days</div></div>
      </div>
      <div className="card">
        <div className="chips">
          {RANGES.map((r) => (
            <button key={r.label} className={range === r.days ? 'on' : ''} onClick={() => setRange(r.days)}>{r.label}</button>
          ))}
        </div>
        <LineChart points={points} avg={movingAverage(points)} unit={unit} />
        <div className="muted tiny center">Faint line: daily weigh-ins. Bold line: 7-day average.</div>
      </div>
      <div className="card tight">
        {[...weights].reverse().slice(0, 30).map((x) => (
          <div className="list-item" key={x.id}>
            <span className="grow">{fmt(x.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
            <b>{x.weight}</b>
            {x.source === 'apple-health' && <span className="chip">Health</span>}
            <button className="icon-btn" onClick={() => confirm('Delete this entry?') && remove('weight', x.id)}>✕</button>
          </div>
        ))}
        {!weights.length && <div className="empty">No weigh-ins yet.</div>}
      </div>
    </div>
  )
}

async function compress(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = url
    })
    const max = 1400
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale)
    c.height = Math.round(img.naturalHeight * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read photo'))), 'image/jpeg', 0.82))
  } finally {
    URL.revokeObjectURL(url)
  }
}

const POSES: Pose[] = ['front', 'side', 'back']

function PhotosTab() {
  const { save, remove } = useStore()
  const photos = useList('photo')
  const [date, setDate] = useState(today())
  const [pose, setPose] = useState<Pose>('front')
  const [busy, setBusy] = useState(false)
  const [compare, setCompare] = useState<[string, string] | null>(null)
  const [cmpPose, setCmpPose] = useState<Pose>('front')

  const byDate = useMemo(() => {
    const m = new Map<string, typeof photos>()
    for (const p of photos) m.set(p.date, [...(m.get(p.date) ?? []), p])
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [photos])
  const dates = byDate.map(([d]) => d)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const blob = await compress(file)
      const id = uid()
      await idb.put('blobs', blob, id)
      save('photo', { id, date, pose, uploaded: false })
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Could not add photo')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="card">
        <div className="grid2">
          <div className="field">
            <label>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="field">
            <label>Pose</label>
            <select value={pose} onChange={(e) => setPose(e.target.value as Pose)}>
              {POSES.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
            </select>
          </div>
        </div>
        <label className="btn btn-primary btn-block" style={{ color: '#062312', margin: 0 }}>
          {busy ? 'Saving…' : 'Take or choose a photo'}
          <input type="file" accept="image/*" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>

      {dates.length >= 2 && (
        <div className="card">
          <h3>Compare</h3>
          <div className="grid2">
            <select value={compare?.[0] ?? dates[dates.length - 1]} onChange={(e) => setCompare([e.target.value, compare?.[1] ?? dates[0]])}>
              {dates.map((d) => <option key={d} value={d}>{fmt(d, { month: 'short', day: 'numeric', year: 'numeric' })}</option>)}
            </select>
            <select value={compare?.[1] ?? dates[0]} onChange={(e) => setCompare([compare?.[0] ?? dates[dates.length - 1], e.target.value])}>
              {dates.map((d) => <option key={d} value={d}>{fmt(d, { month: 'short', day: 'numeric', year: 'numeric' })}</option>)}
            </select>
          </div>
          <div className="chips mt">
            {POSES.map((p) => <button key={p} className={cmpPose === p ? 'on' : ''} onClick={() => setCmpPose(p)}>{p}</button>)}
          </div>
          <div className="grid2">
            {[compare?.[0] ?? dates[dates.length - 1], compare?.[1] ?? dates[0]].map((d, i) => {
              const p = photos.find((x) => x.date === d && x.pose === cmpPose)
              return (
                <div className="photo" key={i}>
                  {p ? <PhotoImg photo={p} /> : <span>No {cmpPose} photo</span>}
                  <span className="tag">{fmt(d)}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {byDate.map(([d, list]) => (
        <div key={d} style={{ marginBottom: 14 }}>
          <div className="muted small" style={{ marginBottom: 6 }}>{fmt(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
          <div className="photo-grid">
            {list.map((p) => (
              <div className="photo" key={p.id} onClick={() => confirm(`Delete this ${p.pose} photo?`) && (remove('photo', p.id), void idb.del('blobs', p.id))}>
                <PhotoImg photo={p} />
                <span className="tag">{p.pose}{p.uploaded ? '' : ' · not backed up'}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
      {!photos.length && <div className="empty">No progress photos yet. Tap a photo to delete it.</div>}
    </div>
  )
}

function FoodTab() {
  const { save, remove } = useStore()
  const entries = [...useList('nutrition')].sort((a, b) => a.date.localeCompare(b.date))
  const t = today()
  const [form, setForm] = useState<Nutrition>(() => entries.find((e) => e.date === t) ?? { id: `nut-${t}`, date: t, calories: 0, protein: 0, carbs: 0, fat: 0 })
  const [msg, setMsg] = useState('')
  const last30 = entries.filter((e) => e.date >= addDays(t, -30))
  const set = (k: keyof Nutrition, v: string) => setForm({ ...form, [k]: k === 'date' ? v : Number(v) || 0, ...(k === 'date' ? { id: `nut-${v}` } : {}) })

  const weeks: { start: string; avg: Nutrition; n: number }[] = []
  for (let i = 0; i < 4; i++) {
    const start = addDays(mondayOf(t), -7 * i)
    const list = entries.filter((e) => e.date >= start && e.date < addDays(start, 7))
    if (!list.length) continue
    const avg = (k: 'calories' | 'protein' | 'carbs' | 'fat') => Math.round(list.reduce((s, e) => s + e[k], 0) / list.length)
    weeks.push({ start, n: list.length, avg: { id: '', date: start, calories: avg('calories'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat') } })
  }

  const importCsv = async (file: File | undefined) => {
    if (!file) return
    try {
      const days = parseMfpCsv(await file.text())
      for (const d of days) save('nutrition', { ...d, id: `nut-${d.date}`, source: 'myfitnesspal-csv' })
      setMsg(`Imported ${days.length} days from MyFitnessPal.`)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not read that file.')
    }
  }

  return (
    <div>
      <div className="card">
        <h3>Daily totals</h3>
        <div className="field">
          <label>Date</label>
          <input type="date" value={form.date} onChange={(e) => {
            const existing = entries.find((x) => x.date === e.target.value)
            if (existing) setForm(existing)
            else set('date', e.target.value)
          }} />
        </div>
        <div className="grid4">
          {(['calories', 'protein', 'carbs', 'fat'] as const).map((k) => (
            <div key={k}>
              <label>{k === 'calories' ? 'kcal' : k[0].toUpperCase() + k.slice(1) + ' g'}</label>
              <input type="number" inputMode="numeric" value={form[k] || ''} onChange={(e) => set(k, e.target.value)} />
            </div>
          ))}
        </div>
        <button className="btn-primary btn-block mt" onClick={() => { save('nutrition', { ...form, source: form.source ?? 'manual' }); setMsg('Saved.') }}>
          Save day
        </button>
        {msg && <div className="muted small mt">{msg}</div>}
      </div>

      <div className="card">
        <h3>Calories, last 30 days</h3>
        <LineChart points={last30.map((e) => ({ x: e.date, y: e.calories }))} color="var(--blue)" unit="kcal" />
      </div>

      {weeks.length > 0 && (
        <div className="card tight">
          <h3 style={{ marginTop: 6 }}>Weekly averages</h3>
          {weeks.map((w) => (
            <div className="list-item small" key={w.start}>
              <span className="grow">Week of {fmt(w.start)} <span className="muted">({w.n}d)</span></span>
              <span>{w.avg.calories} kcal · P{w.avg.protein} C{w.avg.carbs} F{w.avg.fat}</span>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h3>Import from MyFitnessPal</h3>
        <p className="muted small">
          MyFitnessPal Premium can export your diary: in the MyFitnessPal website go to Reports → Export, then pick the Nutrition file. Upload the CSV here and it adds up each day. For daily automatic updates, use the Apple Health Shortcut in Settings.
        </p>
        <label className="btn btn-block" style={{ margin: 0, color: 'var(--text)' }}>
          Choose CSV file
          <input type="file" accept=".csv,text/csv" hidden onChange={(e) => { void importCsv(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>

      <div className="card tight">
        {[...entries].reverse().slice(0, 30).map((e) => (
          <div className="list-item small" key={e.id} onClick={() => setForm(e)}>
            <span style={{ width: 70 }}>{fmt(e.date)}</span>
            <span className="grow">{e.calories} kcal · P{e.protein} C{e.carbs} F{e.fat}</span>
            <button className="icon-btn" onClick={(ev) => { ev.stopPropagation(); if (confirm('Delete this day?')) remove('nutrition', e.id) }}>✕</button>
          </div>
        ))}
        {!entries.length && <div className="empty">No food data yet.</div>}
      </div>
    </div>
  )
}

// ---------- CSV ----------

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cur); rows.push(row); row = []; cur = ''
    } else cur += c
  }
  if (cur || row.length) { row.push(cur); rows.push(row) }
  return rows.filter((r) => r.some((x) => x.trim()))
}

function toIsoDate(s: string): string | null {
  s = s.trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  return null
}

/** Sums a MyFitnessPal nutrition export (one row per meal) into daily totals. */
export function parseMfpCsv(text: string): Omit<Nutrition, 'id'>[] {
  const rows = parseCsv(text)
  if (rows.length < 2) throw new Error('That file looks empty.')
  const head = rows[0].map((h) => h.toLowerCase())
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h.startsWith(n)))
  const iDate = col('date')
  const iCal = col('calories', 'energy')
  const iP = col('protein')
  const iC = col('carbohydrates', 'carbs')
  const iF = col('fat', 'total fat')
  if (iDate < 0 || iCal < 0) throw new Error('Could not find Date and Calories columns in that file.')
  const days = new Map<string, Omit<Nutrition, 'id'>>()
  const n = (r: string[], i: number) => (i < 0 ? 0 : parseFloat((r[i] ?? '').replace(/,/g, '')) || 0)
  for (const r of rows.slice(1)) {
    const date = toIsoDate(r[iDate] ?? '')
    if (!date) continue
    const d = days.get(date) ?? { date, calories: 0, protein: 0, carbs: 0, fat: 0 }
    d.calories += n(r, iCal)
    d.protein += n(r, iP)
    d.carbs += n(r, iC)
    d.fat += n(r, iF)
    days.set(date, d)
  }
  return [...days.values()].map((d) => ({ ...d, calories: Math.round(d.calories), protein: Math.round(d.protein), carbs: Math.round(d.carbs), fat: Math.round(d.fat) }))
}
