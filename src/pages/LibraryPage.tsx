import { useState } from 'react'
import { fmt } from '../dates'
import { estimate1RM, setsSummary, uid } from '../program'
import { MUSCLES } from '../seed'
import { useList, useStore } from '../store'
import type { Exercise } from '../types'
import { embedUrl, Sheet, youtubeSearch } from '../ui'

export default function LibraryPage() {
  const exercises = useList('exercise')
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState('')
  const [editing, setEditing] = useState<Exercise | null>(null)
  const filtered = exercises
    .filter((e) => (!muscle || e.muscle === muscle) && e.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))
  const used = MUSCLES.filter((m) => exercises.some((e) => e.muscle === m))

  return (
    <div>
      <div className="row between">
        <h1>Exercises</h1>
        <button className="btn-primary btn-sm" onClick={() => setEditing({ id: uid(), name: '', muscle: muscle || 'Chest', kind: 'compound' })}>
          + New
        </button>
      </div>
      <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      <div className="chips">
        <button className={!muscle ? 'on' : ''} onClick={() => setMuscle('')}>All</button>
        {used.map((m) => (
          <button key={m} className={muscle === m ? 'on' : ''} onClick={() => setMuscle(m)}>{m}</button>
        ))}
      </div>
      <div className="card tight">
        {filtered.map((e) => (
          <div className="list-item" key={e.id} onClick={() => setEditing(e)}>
            <div className="grow">
              <div>{e.name}</div>
              <div className="muted tiny">{e.muscle} · {e.kind}</div>
            </div>
            {e.videoUrl ? <span className="chip on">▶ video</span> : <span className="chip">no video</span>}
          </div>
        ))}
        {!filtered.length && <div className="empty">No exercises match.</div>}
      </div>
      {editing && <ExerciseSheet exercise={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ExerciseSheet({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const { save, remove } = useStore()
  const logs = useList('log')
  const [ex, setEx] = useState(exercise)
  const history = logs
    .flatMap((l) => l.entries.filter((e) => e.exerciseId === ex.id && e.sets.some((s) => s.weight != null && s.reps)).map((entry) => ({ log: l, entry })))
    .sort((a, b) => b.log.date.localeCompare(a.log.date))
  const best = history
    .flatMap((h) => h.entry.sets)
    .filter((s) => s.weight != null && s.reps)
    .reduce((m, s) => Math.max(m, estimate1RM(s.weight!, s.reps!)), 0)

  const commit = () => {
    if (!ex.name.trim()) return onClose()
    save('exercise', { ...ex, name: ex.name.trim(), videoUrl: ex.videoUrl?.trim() || undefined })
    onClose()
  }

  return (
    <Sheet title={exercise.name || 'New exercise'} onClose={commit}>
      <div className="field">
        <label>Name</label>
        <input value={ex.name} onChange={(e) => setEx({ ...ex, name: e.target.value })} />
      </div>
      <div className="grid2">
        <div className="field">
          <label>Muscle group</label>
          <select value={ex.muscle} onChange={(e) => setEx({ ...ex, muscle: e.target.value })}>
            {MUSCLES.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Type</label>
          <select value={ex.kind} onChange={(e) => setEx({ ...ex, kind: e.target.value as Exercise['kind'] })}>
            <option value="compound">Compound</option>
            <option value="accessory">Accessory</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label>Instructional video link (YouTube, Instagram, Vimeo, anything)</label>
        <input type="url" inputMode="url" placeholder="https://…" value={ex.videoUrl ?? ''} onChange={(e) => setEx({ ...ex, videoUrl: e.target.value })} />
      </div>
      {embedUrl(ex.videoUrl) ? (
        <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: 12, overflow: 'hidden', background: '#000', marginBottom: 10 }}>
          <iframe src={embedUrl(ex.videoUrl)!} title={ex.name} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
        </div>
      ) : (
        <div className="row" style={{ marginBottom: 10 }}>
          <a className="chip" href={ex.videoUrl || youtubeSearch(ex.name || 'exercise')} target="_blank" rel="noreferrer">▶ {ex.videoUrl ? 'Open link' : 'Search YouTube'}</a>
        </div>
      )}
      <div className="field">
        <label>Coaching cues / notes</label>
        <textarea value={ex.notes ?? ''} onChange={(e) => setEx({ ...ex, notes: e.target.value })} placeholder="Shown while you log this exercise" />
      </div>
      <button className="btn-primary btn-block" onClick={commit}>Save</button>

      {history.length > 0 && (
        <>
          <h2>History</h2>
          {best > 0 && <div className="muted small" style={{ marginBottom: 6 }}>Best estimated 1-rep max: <b style={{ color: 'var(--text)' }}>{best}</b></div>}
          <div className="card tight">
            {history.slice(0, 8).map((h) => (
              <div className="list-item small" key={h.entry.id}>
                <span style={{ width: 60 }} className="muted">{fmt(h.log.date)}</span>
                <span className="grow">{setsSummary(h.entry)}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <button className="btn-danger btn-block mt" onClick={() => { if (confirm(`Delete ${ex.name}? Past logs keep their numbers.`)) { remove('exercise', ex.id); onClose() } }}>
        Delete exercise
      </button>
    </Sheet>
  )
}
