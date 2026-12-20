import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { addDays, fmt, fmtLong, today } from '../dates'
import { blockWeek, buildLogFromPlan, estimateMinutes, findLogFor, phaseOf, plannedByDate, uid, weekLabel, type PlannedSession } from '../program'
import { useExerciseMap, useList, useStore } from '../store'
import { getUnit } from '../ui'

export default function TodayPage() {
  const { save } = useStore()
  const nav = useNavigate()
  const blocks = useList('block')
  const logs = useList('log')
  const weights = useList('weight')
  const nutrition = useList('nutrition')
  const t = today()
  const planned = plannedByDate(blocks)
  const todays = planned.get(t) ?? []
  const activeBlock = blocks.find((b) => blockWeek(b, t) != null)
  const week = activeBlock ? blockWeek(activeBlock, t)! : null
  const unit = getUnit()
  const exMap = useExerciseMap()

  const upcoming: PlannedSession[] = []
  for (let i = 1; i <= 7; i++) upcoming.push(...(planned.get(addDays(t, i)) ?? []))

  const start = (s: PlannedSession) => {
    const existing = findLogFor(logs, s)
    if (existing) return nav(`/workout/${existing.id}`)
    const log = buildLogFromPlan(s, logs)
    save('log', log)
    nav(`/workout/${log.id}`)
  }
  const startEmpty = () => {
    const log = { id: uid(), date: t, title: 'Workout', entries: [] }
    save('log', log)
    nav(`/workout/${log.id}`)
  }

  const todayWeight = weights.find((w) => w.date === t)
  const [w, setW] = useState('')
  const saveWeight = () => {
    const n = parseFloat(w)
    if (!n) return
    save('weight', { id: `bw-${t}`, date: t, weight: n, source: 'manual' })
    setW('')
  }
  const food = nutrition.find((n) => n.date === t) ?? nutrition.find((n) => n.date === addDays(t, -1))
  const recent = logs.filter((l) => l.completedAt).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4)

  return (
    <div>
      <div className="row between">
        <div>
          <div className="muted small">{fmtLong(t)}</div>
          <h1 style={{ marginTop: 2 }}>Today</h1>
        </div>
        {activeBlock && week && (
          <span className={`chip ${phaseOf(week) === 'deload' ? 'deload' : 'on'}`}>{weekLabel(week)}</span>
        )}
      </div>

      {!blocks.length && (
        <div className="card">
          <h3>Start your first 9-week block</h3>
          <p className="muted small">Pick a split and the app builds 4 weeks, a deload week, then 4 more weeks with progression.</p>
          <Link className="btn btn-primary btn-block" to="/program/new">
            Generate a block
          </Link>
        </div>
      )}

      {todays.map((s) => {
        const log = findLogFor(logs, s)
        return (
          <div className="card" key={s.day.id + s.week}>
            <div className="row between">
              <h3>{s.day.name}</h3>
              <span className="muted small">{s.block.name}</span>
            </div>
            <div className="muted small">{weekLabel(s.week)} · ~{estimateMinutes(s.day, s.week, exMap)} min{s.day.cardio ? ' + 20 cardio' : ''}{s.day.cooldown ? ' + 10 stretch' : ''}</div>
            {s.day.description && <div className="small" style={{ marginTop: 6 }}>{s.day.description}</div>}
            <button className={`btn-block mt ${log?.completedAt ? '' : 'btn-primary'}`} onClick={() => start(s)}>
              {log?.completedAt ? 'View workout ✓' : log ? 'Continue workout' : 'Start workout'}
            </button>
          </div>
        )
      })}
      {blocks.length > 0 && !todays.length && <div className="card muted">Rest day. Nothing planned today.</div>}
      <button className="btn-block" onClick={startEmpty}>
        + Log a workout that isn't planned
      </button>

      <h2>Body weight</h2>
      <div className="card">
        {todayWeight ? (
          <div className="row between">
            <span>
              Today: <b>{todayWeight.weight} {unit}</b>
            </span>
            <Link to="/progress">See trend</Link>
          </div>
        ) : (
          <div className="row">
            <input className="grow" inputMode="decimal" type="number" placeholder={`Weight (${unit})`} value={w} onChange={(e) => setW(e.target.value)} />
            <button className="btn-primary" onClick={saveWeight}>
              Save
            </button>
          </div>
        )}
      </div>

      <h2>Food</h2>
      <div className="card">
        {food ? (
          <>
            <div className="muted small">{food.date === t ? 'Today' : 'Yesterday'}</div>
            <div className="grid4 mt">
              <div className="stat"><div className="v">{food.calories}</div><div className="l">kcal</div></div>
              <div className="stat"><div className="v">{food.protein}</div><div className="l">Protein</div></div>
              <div className="stat"><div className="v">{food.carbs}</div><div className="l">Carbs</div></div>
              <div className="stat"><div className="v">{food.fat}</div><div className="l">Fat</div></div>
            </div>
          </>
        ) : (
          <div className="muted small">
            No food data yet. Add it under <Link to="/progress?tab=food">Progress → Food</Link> or set up the Apple Health Shortcut in{' '}
            <Link to="/settings">Settings</Link>.
          </div>
        )}
      </div>

      {upcoming.length > 0 && (
        <>
          <h2>Next 7 days</h2>
          <div className="card tight">
            {upcoming.map((s) => (
              <div className="list-item" key={s.date + s.day.id}>
                <span className="muted small" style={{ width: 80 }}>{fmtLong(s.date)}</span>
                <span className="grow">{s.day.name}</span>
                {phaseOf(s.week) === 'deload' && <span className="chip deload">Deload</span>}
              </div>
            ))}
          </div>
        </>
      )}

      {recent.length > 0 && (
        <>
          <h2>Recent workouts</h2>
          <div className="card tight">
            {recent.map((l) => (
              <Link className="list-item" key={l.id} to={`/workout/${l.id}`}>
                <span className="muted small" style={{ width: 60 }}>{fmt(l.date)}</span>
                <span className="grow">{l.title}</span>
                <span className="muted small">{l.entries.length} ex</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
