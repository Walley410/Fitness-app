import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { addDays, fmtLong, iso, mondayOf, parseIso, today, WEEKDAYS } from '../dates'
import { blockWeek, buildLogFromPlan, findLogFor, phaseOf, plannedByDate, uid, weekLabel, type PlannedSession } from '../program'
import { useList, useStore } from '../store'

export default function CalendarPage() {
  const { save } = useStore()
  const nav = useNavigate()
  const blocks = useList('block')
  const logs = useList('log')
  const t = today()
  const [month, setMonth] = useState(() => t.slice(0, 8) + '01')
  const [sel, setSel] = useState(t)
  const planned = useMemo(() => plannedByDate(blocks), [blocks])
  const logsByDate = useMemo(() => {
    const m = new Map<string, typeof logs>()
    for (const l of logs) m.set(l.date, [...(m.get(l.date) ?? []), l])
    return m
  }, [logs])

  const first = mondayOf(month)
  const m = parseIso(month).getMonth()
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i))
  const shift = (n: number) => {
    const d = parseIso(month)
    d.setMonth(d.getMonth() + n)
    setMonth(iso(d))
  }
  const isDeload = (date: string) => blocks.some((b) => blockWeek(b, date) != null && phaseOf(blockWeek(b, date)!) === 'deload')

  const start = (s: PlannedSession) => {
    const existing = findLogFor(logs, s)
    if (existing) return nav(`/workout/${existing.id}`)
    const log = buildLogFromPlan(s, logs)
    save('log', log)
    nav(`/workout/${log.id}`)
  }
  const selPlanned = planned.get(sel) ?? []
  const selLogs = (logsByDate.get(sel) ?? []).filter((l) => !selPlanned.some((s) => findLogFor(logs, s)?.id === l.id))
  const selBlock = blocks.find((b) => blockWeek(b, sel) != null)

  return (
    <div>
      <div className="row between">
        <h1>{parseIso(month).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h1>
        <div className="row">
          <button className="btn-sm" onClick={() => shift(-1)}>‹</button>
          <button className="btn-sm" onClick={() => { setMonth(t.slice(0, 8) + '01'); setSel(t) }}>Today</button>
          <button className="btn-sm" onClick={() => shift(1)}>›</button>
        </div>
      </div>
      <div className="cal">
        {WEEKDAYS.map((d) => (
          <div className="hd" key={d}>{d}</div>
        ))}
        {days.map((d) => {
          const p = planned.get(d) ?? []
          const l = logsByDate.get(d) ?? []
          const done = l.filter((x) => x.completedAt).length
          const todo = Math.max(0, p.length - done)
          return (
            <button
              key={d}
              className={`d ${parseIso(d).getMonth() !== m ? 'out' : ''} ${d === t ? 'today' : ''} ${d === sel ? 'sel' : ''} ${isDeload(d) && d !== sel ? 'deload' : ''}`}
              onClick={() => setSel(d)}
            >
              {parseIso(d).getDate()}
              <span className="dots">
                {Array.from({ length: done }, (_, i) => <span key={'d' + i} className="dot done" />)}
                {Array.from({ length: todo }, (_, i) => <span key={'p' + i} className="dot plan" />)}
              </span>
            </button>
          )
        })}
      </div>
      <div className="row small muted mt" style={{ gap: 14 }}>
        <span className="row"><span className="dot plan" /> Planned</span>
        <span className="row"><span className="dot done" /> Done</span>
        <span className="row"><span className="chip deload">Deload week</span></span>
      </div>

      <h2>{fmtLong(sel)}</h2>
      {selBlock && <div className="muted small" style={{ marginTop: -6, marginBottom: 10 }}>{selBlock.name} · {weekLabel(blockWeek(selBlock, sel)!)}</div>}
      {selPlanned.map((s) => {
        const log = findLogFor(logs, s)
        return (
          <div className="card" key={s.day.id}>
            <div className="row between">
              <h3>{s.day.name}</h3>
              {log?.completedAt && <span className="chip on">Done</span>}
            </div>
            <div className="muted small">{s.day.exercises.length} exercises</div>
            <button className="btn-block mt" onClick={() => start(s)}>
              {log?.completedAt ? 'View' : log ? 'Continue' : 'Start / log'}
            </button>
          </div>
        )
      })}
      {selLogs.map((l) => (
        <Link key={l.id} className="card" style={{ display: 'block', color: 'inherit' }} to={`/workout/${l.id}`}>
          <h3>{l.title}</h3>
          <div className="muted small">{l.entries.length} exercises {l.completedAt ? '· done' : ''}</div>
        </Link>
      ))}
      {!selPlanned.length && !selLogs.length && <div className="card muted small">Nothing on this day.</div>}
      <button
        className="btn-block"
        onClick={() => {
          const log = { id: uid(), date: sel, title: 'Workout', entries: [] }
          save('log', log)
          nav(`/workout/${log.id}`)
        }}
      >
        + Log a workout on this day
      </button>
    </div>
  )
}
