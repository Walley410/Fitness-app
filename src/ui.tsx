import { useEffect, useState, type ReactNode } from 'react'
import { useCloud } from './cloud'
import { useStore } from './store'
import { idb } from './db'
import { fmt } from './dates'
import type { Exercise, Photo } from './types'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button className="btn-ghost" onClick={onClose}>
            Done
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function videoLink(ex: Exercise): { href: string; label: string } {
  if (ex.videoUrl) return { href: ex.videoUrl, label: 'Watch video' }
  return { href: youtubeSearch(ex.name), label: 'Find video' }
}

export const youtubeSearch = (name: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(name + ' form tutorial')}`

/** Turns a YouTube or Vimeo link into an embeddable player URL, else null. */
export function embedUrl(url: string | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url.trim())
    const host = u.hostname.replace(/^www\.|^m\./, '')
    let id: string | null = null
    if (host === 'youtu.be') id = u.pathname.slice(1)
    else if (host.endsWith('youtube.com')) id = u.searchParams.get('v') ?? u.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] ?? null
    if (id) {
      const t = u.searchParams.get('t') ?? u.searchParams.get('start')
      const start = t ? `&start=${parseInt(t, 10) || 0}` : ''
      return `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0${start}`
    }
    if (host === 'vimeo.com') {
      const vid = u.pathname.match(/\/(\d+)/)?.[1]
      if (vid) return `https://player.vimeo.com/video/${vid}?playsinline=1`
    }
  } catch {
    /* not a URL */
  }
  return null
}

export function VideoButton({ ex }: { ex: Exercise }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className={`chip ${ex.videoUrl ? 'on' : ''}`} style={{ border: 'none', cursor: 'pointer' }} onClick={() => setOpen(true)}>
        ▶ {ex.videoUrl ? 'Watch video' : 'Add video'}
      </button>
      {open && <VideoSheet ex={ex} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Plays the exercise's demo inside the app, or lets you attach one. */
export function VideoSheet({ ex, onClose }: { ex: Exercise; onClose: () => void }) {
  const { save } = useStore()
  const [link, setLink] = useState('')
  const embed = embedUrl(ex.videoUrl)
  return (
    <Sheet title={ex.name} onClose={onClose}>
      {embed ? (
        <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: 12, overflow: 'hidden', background: '#000' }}>
          <iframe
            src={embed}
            title={ex.name}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
          />
        </div>
      ) : ex.videoUrl ? (
        <a className="btn btn-primary btn-block" href={ex.videoUrl} target="_blank" rel="noreferrer">
          Open video
        </a>
      ) : (
        <p className="muted small" style={{ marginTop: 0 }}>No demo video yet. Paste a link from YouTube, Instagram, Vimeo or your own library and it plays here from now on.</p>
      )}
      {ex.notes && <p className="small">{ex.notes}</p>}
      <div className="field mt">
        <label>{ex.videoUrl ? 'Replace video link' : 'Video link'}</label>
        <div className="row">
          <input className="grow" type="url" inputMode="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
          <button
            className="btn-primary"
            disabled={!link.trim()}
            onClick={() => {
              save('exercise', { ...ex, videoUrl: link.trim() })
              setLink('')
            }}
          >
            Save
          </button>
        </div>
      </div>
      <a className="btn btn-block" href={youtubeSearch(ex.name)} target="_blank" rel="noreferrer">
        Search YouTube for a demo
      </a>
      <div className="muted tiny mt">Tip: on YouTube tap Share, then Copy link, and paste it above.</div>
    </Sheet>
  )
}

export function ExerciseSelect({ exercises, value, onChange, placeholder }: { exercises: Exercise[]; value: string; onChange: (id: string) => void; placeholder?: string }) {
  const groups = new Map<string, Exercise[]>()
  for (const e of [...exercises].sort((a, b) => a.name.localeCompare(b.name))) {
    const arr = groups.get(e.muscle) ?? []
    arr.push(e)
    groups.set(e.muscle, arr)
  }
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {[...groups.entries()].map(([m, list]) => (
        <optgroup key={m} label={m}>
          {list.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}

/** Shows a progress photo from the phone, or downloads it from the backup. */
export function PhotoImg({ photo }: { photo: Photo }) {
  const { client } = useCloud()
  const [url, setUrl] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false
    ;(async () => {
      let blob = await idb.get<Blob>('blobs', photo.id)
      if (!blob && photo.path && client) {
        const { data } = await client.storage.from('photos').download(photo.path)
        if (data) {
          blob = data
          await idb.put('blobs', data, photo.id)
        }
      }
      if (cancelled) return
      if (blob) {
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      } else setMissing(true)
    })()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [photo.id, photo.path, client])
  if (url) return <img src={url} alt={`${photo.pose} ${fmt(photo.date)}`} />
  return <span>{missing ? 'Not on this phone' : '…'}</span>
}

export function LineChart({
  points,
  avg,
  height = 160,
  color = 'var(--accent)',
  unit = '',
}: {
  points: { x: string; y: number }[]
  avg?: { x: string; y: number }[]
  height?: number
  color?: string
  unit?: string
}) {
  if (points.length < 2) return <div className="empty small">Add at least two entries to see a chart.</div>
  const W = 340
  const H = height
  const pad = { l: 34, r: 8, t: 10, b: 20 }
  const xs = points.map((p) => new Date(p.x).getTime())
  const ys = [...points, ...(avg ?? [])].map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  let minY = Math.min(...ys)
  let maxY = Math.max(...ys)
  if (minY === maxY) {
    minY -= 1
    maxY += 1
  }
  const span = maxY - minY
  minY -= span * 0.08
  maxY += span * 0.08
  const sx = (x: string) => pad.l + ((new Date(x).getTime() - minX) / Math.max(1, maxX - minX)) * (W - pad.l - pad.r)
  const sy = (y: number) => pad.t + (1 - (y - minY) / (maxY - minY)) * (H - pad.t - pad.b)
  const path = (pts: { x: string; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')
  const ticks = [maxY, (maxY + minY) / 2, minY]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" strokeWidth="1" />
          <text x={pad.l - 4} y={sy(t) + 4} textAnchor="end" fontSize="10" fill="var(--muted)">
            {Math.round(t)}
          </text>
        </g>
      ))}
      <text x={pad.l} y={H - 4} fontSize="10" fill="var(--muted)">
        {fmt(points[0].x)}
      </text>
      <text x={W - pad.r} y={H - 4} fontSize="10" fill="var(--muted)" textAnchor="end">
        {fmt(points[points.length - 1].x)}
      </text>
      <path d={path(points)} fill="none" stroke={color} strokeWidth={avg ? 1 : 2} strokeOpacity={avg ? 0.45 : 1} />
      {!avg && points.map((p) => <circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r="2.5" fill={color} />)}
      {avg && <path d={path(avg)} fill="none" stroke={color} strokeWidth="2.5" />}
      <title>{`${points[points.length - 1].y} ${unit}`}</title>
    </svg>
  )
}

export function movingAverage(points: { x: string; y: number }[], days = 7) {
  return points.map((p, i) => {
    const t = new Date(p.x).getTime()
    const win = points.slice(0, i + 1).filter((q) => t - new Date(q.x).getTime() < days * 86400000)
    return { x: p.x, y: Math.round((win.reduce((s, q) => s + q.y, 0) / win.length) * 10) / 10 }
  })
}

export function getUnit(): string {
  return localStorage.getItem('unit') || 'lb'
}
