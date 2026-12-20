import { Link } from 'react-router-dom'
import { fmt, today } from '../dates'
import { BLOCK_WEEKS, blockEnd, blockWeek, DELOAD_WEEK } from '../program'
import { useList } from '../store'

export function PhaseBar({ current }: { current?: number | null }) {
  return (
    <div className="phase-bar">
      {Array.from({ length: BLOCK_WEEKS }, (_, i) => {
        const w = i + 1
        const cls = w === DELOAD_WEEK ? 'dl' : w > DELOAD_WEEK ? 'p2' : ''
        return <div key={w} className={`${cls} ${current === w ? 'cur' : ''}`} title={`Week ${w}`} />
      })}
    </div>
  )
}

export default function ProgramPage() {
  const blocks = [...useList('block')].sort((a, b) => b.startDate.localeCompare(a.startDate))
  const t = today()
  return (
    <div>
      <h1>Program</h1>
      <Link className="btn btn-primary btn-block" to="/program/new">
        + Generate a 9-week block
      </Link>
      <p className="muted small">Each block is 4 weeks (Phase 1), a deload week, then 4 weeks (Phase 2). Tap a block to edit days, exercises, sets and reps.</p>
      {blocks.map((b) => {
        const w = blockWeek(b, t)
        const status = w ? `Week ${w} of 9` : b.startDate > t ? 'Upcoming' : 'Finished'
        return (
          <Link key={b.id} to={`/program/${b.id}`} className="card" style={{ display: 'block', color: 'inherit' }}>
            <div className="row between">
              <h3>{b.name}</h3>
              <span className={`chip ${w ? 'on' : ''}`}>{status}</span>
            </div>
            <div className="muted small">
              {fmt(b.startDate)} – {fmt(blockEnd(b), { month: 'short', day: 'numeric', year: 'numeric' })} · {b.days.length} days a week
            </div>
            <PhaseBar current={w} />
            <div className="muted tiny">{b.days.map((d) => d.name).join(' · ')}</div>
          </Link>
        )
      })}
      {!blocks.length && <div className="empty">No blocks yet.</div>}
    </div>
  )
}
