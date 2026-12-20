import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { addDays, fmt, mondayOf, today, WEEKDAYS_LONG } from '../dates'
import { BLOCK_WEEKS, blockWeek, newPlanExercise, nextBlockFrom, phaseOf, uid, weekLabel } from '../program'
import { useExerciseMap, useItem, useList, useStore } from '../store'
import type { Block, Exercise, PlanDay, PlanExercise } from '../types'
import { ExerciseSelect } from '../ui'
import { PhaseBar } from './ProgramPage'

export default function BlockEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const { save, remove } = useStore()
  const block = useItem('block', id)
  const exercises = useList('exercise')
  const exMap = useExerciseMap()
  const [openDay, setOpenDay] = useState<string | null>(null)

  if (!block) return <div className="empty">Block not found.</div>

  const update = (fn: (b: Block) => void) => {
    const copy = structuredClone(block)
    fn(copy)
    save('block', copy)
  }
  const updateDay = (dayId: string, fn: (d: PlanDay) => void) => update((b) => fn(b.days.find((d) => d.id === dayId)!))
  const updateEx = (dayId: string, peId: string, fn: (pe: PlanExercise) => void) => updateDay(dayId, (d) => fn(d.exercises.find((e) => e.id === peId)!))
  const current = blockWeek(block, today())

  return (
    <div>
      <button className="btn-ghost" style={{ paddingLeft: 0 }} onClick={() => nav('/program')}>
        ‹ Program
      </button>
      <input value={block.name} onChange={(e) => update((b) => (b.name = e.target.value))} style={{ fontSize: 22, fontWeight: 700, background: 'transparent', border: 'none', padding: '4px 0' }} />
      <div className="field">
        <label>Week 1 starts (Monday)</label>
        <input type="date" value={block.startDate} onChange={(e) => e.target.value && update((b) => (b.startDate = mondayOf(e.target.value)))} />
      </div>
      <PhaseBar current={current} />
      <div className="card tight small">
        {Array.from({ length: BLOCK_WEEKS }, (_, i) => i + 1).map((w) => (
          <div key={w} className="row between" style={{ padding: '3px 0' }}>
            <span className={phaseOf(w) === 'deload' ? '' : 'muted'} style={phaseOf(w) === 'deload' ? { color: 'var(--warn)' } : undefined}>
              {weekLabel(w)}
            </span>
            <span className="muted">{fmt(addDays(block.startDate, (w - 1) * 7))}</span>
          </div>
        ))}
      </div>

      <h2>Training days</h2>
      {[...block.days]
        .sort((a, b) => a.weekday - b.weekday)
        .map((day) => {
          const open = openDay === day.id
          return (
            <div className="card" key={day.id}>
              <button className="btn-block" style={{ background: 'transparent', padding: 0, justifyContent: 'space-between' }} onClick={() => setOpenDay(open ? null : day.id)}>
                <span style={{ textAlign: 'left' }}>
                  <b>{day.name}</b>
                  <div className="muted small">{WEEKDAYS_LONG[day.weekday]} · {day.exercises.length} exercises</div>
                </span>
                <span className="muted">{open ? '▾' : '▸'}</span>
              </button>
              {!open && <div className="muted small mt">{day.exercises.map((e) => exMap.get(e.exerciseId)?.name ?? '?').join(', ')}</div>}
              {open && (
                <div className="mt">
                  <div className="grid2">
                    <div className="field">
                      <label>Name</label>
                      <input value={day.name} onChange={(e) => updateDay(day.id, (d) => (d.name = e.target.value))} />
                    </div>
                    <div className="field">
                      <label>Day</label>
                      <select value={day.weekday} onChange={(e) => updateDay(day.id, (d) => (d.weekday = Number(e.target.value)))}>
                        {WEEKDAYS_LONG.map((w, i) => (
                          <option key={w} value={i}>{w}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {day.exercises.map((pe, idx) => (
                    <div key={pe.id} className="card tight" style={{ background: 'var(--card2)' }}>
                      <div className="row">
                        <div className="grow">
                          <ExerciseSelect exercises={exercises} value={pe.exerciseId} onChange={(v) => updateEx(day.id, pe.id, (x) => (x.exerciseId = v))} />
                        </div>
                        <button className="icon-btn" disabled={idx === 0} onClick={() => updateDay(day.id, (d) => d.exercises.splice(idx - 1, 0, d.exercises.splice(idx, 1)[0]))}>↑</button>
                        <button className="icon-btn" disabled={idx === day.exercises.length - 1} onClick={() => updateDay(day.id, (d) => d.exercises.splice(idx + 1, 0, d.exercises.splice(idx, 1)[0]))}>↓</button>
                        <button className="icon-btn" onClick={() => updateDay(day.id, (d) => d.exercises.splice(idx, 1))}>✕</button>
                      </div>
                      <div className="grid2 mt">
                        <SchemeInput label="Phase 1 (wk 1–4)" sets={pe.p1.sets} reps={pe.p1.reps} onChange={(sets, reps) => updateEx(day.id, pe.id, (x) => (x.p1 = { sets, reps }))} />
                        <SchemeInput label="Phase 2 (wk 6–9)" sets={pe.p2.sets} reps={pe.p2.reps} onChange={(sets, reps) => updateEx(day.id, pe.id, (x) => (x.p2 = { sets, reps }))} />
                      </div>
                      <div className="field mt">
                        <label>Phase 2 exercise</label>
                        <ExerciseSelect exercises={exercises} value={pe.p2ExerciseId ?? ''} placeholder="Same as Phase 1" onChange={(v) => updateEx(day.id, pe.id, (x) => (x.p2ExerciseId = v || undefined))} />
                      </div>
                    </div>
                  ))}
                  <AddExercise exercises={exercises} onAdd={(exId) => updateDay(day.id, (d) => d.exercises.push(newPlanExercise(exMap.get(exId)!)))} />
                  <button className="btn-danger btn-block mt" onClick={() => confirm(`Remove ${day.name}?`) && update((b) => (b.days = b.days.filter((d) => d.id !== day.id)))}>
                    Remove this day
                  </button>
                </div>
              )}
            </div>
          )
        })}
      <button
        className="btn-block"
        onClick={() => {
          const used = new Set(block.days.map((d) => d.weekday))
          const weekday = [0, 1, 2, 3, 4, 5, 6].find((d) => !used.has(d)) ?? 0
          const day: PlanDay = { id: uid(), name: 'New day', weekday, exercises: [] }
          update((b) => b.days.push(day))
          setOpenDay(day.id)
        }}
      >
        + Add a training day
      </button>

      <h2>Block actions</h2>
      <button
        className="btn-block"
        onClick={() => {
          const next = nextBlockFrom(block)
          save('block', next)
          nav(`/program/${next.id}`)
        }}
      >
        Copy into the next 9-week block
      </button>
      <button
        className="btn-danger btn-block mt"
        onClick={() => {
          if (!confirm('Delete this block? Logged workouts stay in your history.')) return
          remove('block', block.id)
          nav('/program')
        }}
      >
        Delete block
      </button>
    </div>
  )
}

function SchemeInput({ label, sets, reps, onChange }: { label: string; sets: number; reps: string; onChange: (sets: number, reps: string) => void }) {
  return (
    <div>
      <label>{label}</label>
      <div className="row">
        <input type="number" inputMode="numeric" value={sets} min={1} onChange={(e) => onChange(Math.max(1, Number(e.target.value) || 1), reps)} style={{ width: 56, textAlign: 'center' }} />
        <span className="muted">×</span>
        <input value={reps} onChange={(e) => onChange(sets, e.target.value)} placeholder="8-10" style={{ textAlign: 'center' }} />
      </div>
    </div>
  )
}

function AddExercise({ exercises, onAdd }: { exercises: Exercise[]; onAdd: (id: string) => void }) {
  const [v, setV] = useState('')
  return (
    <div className="row mt">
      <div className="grow">
        <ExerciseSelect exercises={exercises} value={v} onChange={setV} placeholder="Add an exercise…" />
      </div>
      <button className="btn-primary" disabled={!v} onClick={() => { onAdd(v); setV('') }}>
        Add
      </button>
    </div>
  )
}
