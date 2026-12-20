import { Link } from 'react-router-dom'
import { useCloud } from '../cloud'

export default function MorePage() {
  const { session, status } = useCloud()
  return (
    <div>
      <h1>More</h1>
      <div className="card tight">
        <Link className="list-item" to="/library">
          <span className="grow">Exercise library and videos</span>
          <span className="muted">›</span>
        </Link>
        <Link className="list-item" to="/progress?tab=food">
          <span className="grow">Food and MyFitnessPal</span>
          <span className="muted">›</span>
        </Link>
        <Link className="list-item" to="/settings">
          <span className="grow">Settings, backup and Apple Health</span>
          <span className={`pill-status ${session ? (status === 'error' ? 'err' : 'ok') : ''}`}>{session ? (status === 'error' ? 'Sync error' : 'Backed up') : 'Not backed up'}</span>
        </Link>
      </div>
    </div>
  )
}
