import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { addDays, fmt, mondayOf, today, WEEKDAYS_LONG } from '../dates'
import { BLOCK_WEEKS, blockToIcs, blockWeek, CARDIO, estimateMinutes, formatSummary, groupLabels, newPlanExercise, nextBlockFrom, phaseOf, uid, weekLabel } from '../program'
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
          const labels = groupLabels(day.exercises, exMap)
          return (
            <div className="card" key={day.id}>
              <button className="btn-block" style={{ background: 'transparent', padding: 0, justifyContent: 'space-between' }} onClick={() => setOpenDay(open ? null : day.id)}>
                <span style={{ textAlign: 'left' }}>
                  <b>{day.name}</b>
                  <div className="muted small">{WEEKDAYS_LONG[day.weekday]} · ~{estimateMinutes(day, 1, exMap)} min{day.cardio ? ' + 20 min cardio' : ''}</div>
                </span>
                <span className="muted">{open ? '▾' : '▸'}</span>
              </button>
              {!open && (
                <div className="mt">
                  {day.description && <div className="small">{day.description}</div>}
                  <div className="muted tiny" style={{ marginTop: 4 }}>{formatSummary(day, 1, exMap)}</div>
                </div>
              )}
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
                  <div className="field">
                    <label>Description</label>
                    <textarea value={day.description ?? ''} onChange={(e) => updateDay(day.id, (d) => (d.description = e.target.value))} placeholder="What this workout is about" />
                  </div>
                  <div className="field">
                    <label>Mobility warm-up (5 min, counted in the hour)</label>
                    <textarea value={day.warmup ?? ''} onChange={(e) => updateDay(day.id, (d) => (d.warmup = e.target.value || undefined))} />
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
                      <div className="row mt small">
                        <span className="muted">Group</span>
                        <select value={pe.group ?? ''} onChange={(e) => updateEx(day.id, pe.id, (x) => (x.group = e.target.value || undefined))} style={{ width: 'auto', padding: '6px 10px' }}>
                          <option value="">Straight sets</option>
                          {['A', 'B', 'C', 'D', 'E'].map((g) => <option key={g} value={g}>Group {g}</option>)}
                        </select>
                        {labels.get(pe.id) && <span className="chip on">{labels.get(pe.id)!.label} · {labels.get(pe.id)!.kind}</span>}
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
                  <div className="muted tiny mt">Give exercises the same group letter to do them back to back: 2 = superset, 3+ = circuit, heavy lift + jump/throw = contrast pair.</div>
                  <div className="field mt">
                    <div className="row between">
                      <label>20-min cardio finisher (extra, not in the hour)</label>
                      <button className="btn-ghost btn-sm" onClick={() => updateDay(day.id, (d) => (d.cardio = CARDIO[(CARDIO.indexOf(d.cardio ?? '') + 1) % CARDIO.length]))}>Shuffle</button>
                    </div>
                    <textarea value={day.cardio ?? ''} onChange={(e) => updateDay(day.id, (d) => (d.cardio = e.target.value || undefined))} placeholder="Leave empty for no cardio" />
                  </div>
                  <div className="field">
                    <label>10-min cool-down and stretch (extra)</label>
                    <textarea value={day.cooldown ?? ''} onChange={(e) => updateDay(day.id, (d) => (d.cooldown = e.target.value || undefined))} />
                  </div>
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

      <CalendarExport block={block} />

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

function CalendarExport({ block }: { block: Block }) {
  const exMap = useExerciseMap()
  const [start, setStart] = useState(localStorage.getItem('cal-start') || '06:00')
  const [end, setEnd] = useState(localStorage.getItem('cal-end') || '08:30')
  const [alert, setAlert] = useState(Number(localStorage.getItem('cal-alert') ?? 0))
  const download = () => {
    localStorage.setItem('cal-start', start)
    localStorage.setItem('cal-end', end)
    localStorage.setItem('cal-alert', String(alert))
    const appUrl = location.href.split('#')[0] + '#/'
    const ics = blockToIcs(block, exMap, { start, end, alertMinutes: alert, appUrl })
    const blob = new Blob([ics], { type: 'text/calendar' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${block.name.replace(/[^a-z0-9]+/gi, '-')}.ics`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  return (
    <>
      <h2>Add to my calendar</h2>
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>Puts every workout in this block on your iPhone calendar, with a reminder that links back to the app.</p>
        <div className="grid3">
          <div><label>Start</label><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div><label>End</label><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          <div>
            <label>Reminder</label>
            <select value={alert} onChange={(e) => setAlert(Number(e.target.value))}>
              <option value={0}>At start</option>
              <option value={15}>15 min before</option>
              <option value={30}>30 min before</option>
              <option value={60}>1 hour before</option>
            </select>
          </div>
        </div>
        <button className="btn-primary btn-block mt" onClick={download}>Add {block.days.length * BLOCK_WEEKS} workouts to Calendar</button>
        <div className="muted tiny mt">On iPhone, tap Add All when the calendar sheet opens. If you change the plan later, delete the old events and add them again.</div>
      </div>
    </>
  )
}
