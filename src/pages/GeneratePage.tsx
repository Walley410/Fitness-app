import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addDays, fmt, mondayOf, today, WEEKDAYS } from '../dates'
import { estimateMinutes, formatSummary, generateBlock, SPLITS } from '../program'
import { useExerciseMap, useStore } from '../store'

export default function GeneratePage() {
  const { save } = useStore()
  const nav = useNavigate()
  const exercises = useExerciseMap()
  const t = today()
  const thisMonday = mondayOf(t)
  const [splitId, setSplitId] = useState('ul4')
  const [start, setStart] = useState(thisMonday === t ? t : addDays(thisMonday, 7))
  const [name, setName] = useState(`Block starting ${fmt(start)}`)
  const [vary, setVary] = useState(true)
  const split = SPLITS.find((s) => s.id === splitId)!

  const create = () => {
    const block = generateBlock(split, mondayOf(start), name.trim() || 'Training block', exercises, vary)
    save('block', block)
    nav(`/program/${block.id}`, { replace: true })
  }

  return (
    <div>
      <h1>New 9-week block</h1>
      <h2>Split</h2>
      {SPLITS.map((s) => (
        <button key={s.id} className="card btn-block" style={{ textAlign: 'left', display: 'block', borderColor: s.id === splitId ? 'var(--accent)' : undefined }} onClick={() => setSplitId(s.id)}>
          <h3>{s.name}</h3>
          <div className="muted small">{s.description}</div>
        </button>
      ))}

      <h2>Details</h2>
      <div className="field">
        <label>Start week (snaps to that Monday)</label>
        <input type="date" value={start} onChange={(e) => { setStart(e.target.value); setName(`Block starting ${fmt(mondayOf(e.target.value))}`) }} />
      </div>
      <div className="field">
        <label>Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <label className="row" style={{ color: 'var(--text)', fontSize: 15 }}>
        <input type="checkbox" checked={vary} onChange={(e) => setVary(e.target.checked)} style={{ width: 20 }} />
        Swap in exercise variations for Phase 2
      </label>

      <h2>Preview</h2>
      <div className="card small">
        <div>Weeks 1–4: Phase 1. Big lifts 8-10 reps, accessories 10-12.</div>
        <div>Week 5: Deload. Half the sets at about 60% of your Phase 1 weights.</div>
        <div>Weeks 6–9: Phase 2. Heavier: big lifts 5-7 reps, accessories 8-10, with exercise swaps.</div>
        <div className="muted mt">Every day: 5-min mobility warm-up, lifting with a mix of straight sets, supersets, circuits and contrast pairs, 5–10 min of core, all in an hour or less. Then a 20-min cardio finisher (different each day) and a 10-min stretch on top. Effort builds each week from 3 reps in reserve to 0–1. You can change all of it after creating it.</div>
      </div>
      {generateBlock(split, start, name, exercises, vary).days.map((d) => (
        <div className="card tight" key={d.name}>
          <div className="row between"><b>{d.name}</b><span className="muted small">{WEEKDAYS[d.weekday]} · ~{estimateMinutes(d, 1, exercises)} min + cardio</span></div>
          <div className="small" style={{ margin: '4px 0' }}>{d.description}</div>
          <div className="muted tiny">{formatSummary(d, 1, exercises)}</div>
        </div>
      ))}
      <button className="btn-primary btn-block" onClick={create}>
        Create block
      </button>
    </div>
  )
}
