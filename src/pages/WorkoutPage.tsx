import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fmt } from '../dates'
import { groupLabels, lastPerformance, setsSummary, uid, weekLabel } from '../program'
import { useExerciseMap, useItem, useList, useStore } from '../store'
import type { LoggedSet, WorkoutLog } from '../types'
import { ExerciseSelect, getUnit, VideoButton } from '../ui'

const num = (v: string): number | null => (v === '' ? null : Number(v))

export default function WorkoutPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const { save, remove } = useStore()
  const log = useItem('log', id)
  const logs = useList('log')
  const exercises = useList('exercise')
  const exMap = useExerciseMap()
  const [adding, setAdding] = useState('')
  const unit = getUnit()

  if (!log) return <div className="empty">Workout not found.</div>

  const update = (fn: (l: WorkoutLog) => void) => {
    const copy = structuredClone(log)
    fn(copy)
    save('log', copy)
  }
  const setField = (ei: number, si: number, patch: Partial<LoggedSet>) =>
    update((l) => {
      const set = l.entries[ei].sets[si]
      Object.assign(set, patch)
      // Typing reps or weight into the next set carries the weight forward.
      if (patch.done && set.weight == null && si > 0) set.weight = l.entries[ei].sets[si - 1].weight
    })

  const labels = groupLabels(log.entries.map((e) => ({ id: e.id, exerciseId: e.exerciseId, group: e.group, p1: { sets: 0, reps: '' }, p2: { sets: 0, reps: '' } })), exMap)
  const doneSets = log.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)
  const totalSets = log.entries.reduce((n, e) => n + e.sets.length, 0)

  return (
    <div>
      <button className="btn-ghost" style={{ paddingLeft: 0 }} onClick={() => nav(-1)}>
        ‹ Back
      </button>
      <input value={log.title} onChange={(e) => update((l) => (l.title = e.target.value))} style={{ fontSize: 22, fontWeight: 700, background: 'transparent', border: 'none', padding: '4px 0' }} />
      <div className="row between muted small" style={{ marginBottom: 12 }}>
        <span>
          {log.week ? weekLabel(log.week) + ' · ' : ''}
          {doneSets}/{totalSets} sets done
        </span>
        <input type="date" value={log.date} onChange={(e) => e.target.value && update((l) => (l.date = e.target.value))} style={{ width: 'auto', padding: '4px 8px', fontSize: 14 }} />
      </div>

      {log.description && <p className="small" style={{ marginTop: 0 }}>{log.description}</p>}

      {log.warmup && <StepCard title="Mobility warm-up" plan={log.warmup.plan} done={log.warmup.done} onToggle={() => update((l) => (l.warmup!.done = !l.warmup!.done))} />}

      <RestTimer />

      {log.entries.map((entry, ei) => {
        const ex = exMap.get(entry.exerciseId)
        const last = lastPerformance(logs, entry.exerciseId, { excludeLogId: log.id })
        const topReps = entry.target?.match(/×\s*([\d-–]+)/)?.[1]
        return (
          <div className="card" key={entry.id}>
            {labels.get(entry.id) && (
              <div className="tiny" style={{ color: 'var(--accent)', fontWeight: 600, marginBottom: 2 }}>
                {labels.get(entry.id)!.label} · {labels.get(entry.id)!.kind === 'Core' ? 'Core circuit' : labels.get(entry.id)!.kind}
                {labels.get(entry.id)!.label.endsWith('1') ? ' (go straight to the next move, rest after the round)' : ''}
              </div>
            )}
            <div className="row between">
              <h3 className="grow">{ex?.name ?? 'Unknown exercise'}</h3>
              <button className="icon-btn" onClick={() => confirm('Remove this exercise from the workout?') && update((l) => l.entries.splice(ei, 1))}>✕</button>
            </div>
            <div className="row wrap" style={{ marginBottom: 8 }}>
              {entry.target && <span className="chip">{entry.target}</span>}
              {ex && <VideoButton ex={ex} />}
            </div>
            {last && (
              <div className="muted small" style={{ marginBottom: 8 }}>
                Last time ({fmt(last.log.date)}): {setsSummary(last.entry)}
              </div>
            )}
            {ex?.notes && <div className="muted small" style={{ marginBottom: 8 }}>Notes: {ex.notes}</div>}
            <div className="set-row tiny muted">
              <span className="n">Set</span>
              <span className="center">{unit}</span>
              <span className="center">Reps</span>
              <span />
            </div>
            {entry.sets.map((s, si) => (
              <div className={`set-row ${s.done ? 'done' : ''}`} key={si}>
                <span className="n">{si + 1}</span>
                <input type="number" inputMode="decimal" value={s.weight ?? ''} placeholder="–" onChange={(e) => setField(ei, si, { weight: num(e.target.value) })} />
                <input type="number" inputMode="numeric" value={s.reps ?? ''} placeholder={topReps ?? '–'} onChange={(e) => setField(ei, si, { reps: num(e.target.value) })} />
                <button className={`check ${s.done ? 'on' : ''}`} onClick={() => setField(ei, si, { done: !s.done })}>
                  ✓
                </button>
              </div>
            ))}
            <div className="row">
              <button className="btn-sm" onClick={() => update((l) => { const prev = l.entries[ei].sets.at(-1); l.entries[ei].sets.push({ weight: prev?.weight ?? null, reps: null, done: false }) })}>
                + Set
              </button>
              {entry.sets.length > 0 && (
                <button className="btn-sm" onClick={() => update((l) => l.entries[ei].sets.pop())}>
                  − Set
                </button>
              )}
            </div>
          </div>
        )
      })}

      <div className="row">
        <div className="grow">
          <ExerciseSelect exercises={exercises} value={adding} onChange={setAdding} placeholder="Add an exercise…" />
        </div>
        <button
          disabled={!adding}
          onClick={() => {
            update((l) => l.entries.push({ id: uid(), exerciseId: adding, sets: [0, 1, 2].map(() => ({ weight: null, reps: null, done: false })) }))
            setAdding('')
          }}
        >
          Add
        </button>
      </div>

      {log.cardio && (
        <StepCard title="20-min cardio finisher" plan={log.cardio.plan} done={log.cardio.done} onToggle={() => update((l) => (l.cardio!.done = !l.cardio!.done))} />
      )}
      {log.cooldown && <StepCard title="Cool-down and stretch" plan={log.cooldown.plan} done={log.cooldown.done} onToggle={() => update((l) => (l.cooldown!.done = !l.cooldown!.done))} />}

      <div className="field mt">
        <label>Notes</label>
        <textarea value={log.notes ?? ''} onChange={(e) => update((l) => (l.notes = e.target.value))} placeholder="How did it feel? Anything to change next time?" />
      </div>

      {log.completedAt ? (
        <button className="btn-block" onClick={() => update((l) => (l.completedAt = undefined))}>
          Finished ✓ (tap to reopen)
        </button>
      ) : (
        <button
          className="btn-primary btn-block"
          onClick={() => {
            update((l) => (l.completedAt = Date.now()))
            nav('/')
          }}
        >
          Finish workout
        </button>
      )}
      <button
        className="btn-danger btn-block mt"
        onClick={() => {
          if (!confirm('Delete this workout log?')) return
          remove('log', log.id)
          nav('/')
        }}
      >
        Delete workout
      </button>
    </div>
  )
}

function RestTimer() {
  const [end, setEnd] = useState<number | null>(null)
  const [, tick] = useState(0)
  const ref = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!end) return
    ref.current = window.setInterval(() => {
      tick((n) => n + 1)
      if (Date.now() >= end) {
        setEnd(null)
        navigator.vibrate?.(300)
      }
    }, 500)
    return () => clearInterval(ref.current)
  }, [end])
  const left = end ? Math.max(0, Math.ceil((end - Date.now()) / 1000)) : 0
  return (
    <div className="card tight row between">
      <span className="muted small">Rest timer</span>
      {end ? (
        <div className="row">
          <b style={{ fontVariantNumeric: 'tabular-nums' }}>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </b>
          <button className="btn-sm" onClick={() => setEnd(null)}>Stop</button>
        </div>
      ) : (
        <div className="row">
          {[60, 90, 120, 180].map((s) => (
            <button key={s} className="btn-sm" onClick={() => setEnd(Date.now() + s * 1000)}>
              {s < 120 ? `${s}s` : `${s / 60}m`}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function StepCard({ title, plan, done, onToggle }: { title: string; plan: string; done: boolean; onToggle: () => void }) {
  return (
    <div className="card" style={done ? { borderColor: 'var(--accent-dim)' } : undefined}>
      <div className="row between">
        <h3 style={{ margin: 0 }}>{title}</h3>
        <button className={`check ${done ? 'on' : ''}`} onClick={onToggle}>✓</button>
      </div>
      <div className="small muted" style={{ marginTop: 6 }}>{plan.replace(/^(Mobility warm-up|Cool-down and stretch) \((5|10) min\): /, '')}</div>
    </div>
  )
}
