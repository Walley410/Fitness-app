import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import { CloudProvider } from './cloud'
import { StoreProvider, useStore } from './store'
import TodayPage from './pages/TodayPage'
import CalendarPage from './pages/CalendarPage'
import ProgramPage from './pages/ProgramPage'
import GeneratePage from './pages/GeneratePage'
import BlockEditor from './pages/BlockEditor'
import WorkoutPage from './pages/WorkoutPage'
import ProgressPage from './pages/ProgressPage'
import LibraryPage from './pages/LibraryPage'
import SettingsPage from './pages/SettingsPage'
import MorePage from './pages/MorePage'

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)

const TABS = [
  { to: '/', label: 'Today', d: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { to: '/calendar', label: 'Calendar', d: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { to: '/program', label: 'Program', d: 'M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11' },
  { to: '/progress', label: 'Progress', d: 'M4 19l5-6 4 3 7-9M4 4v15h16' },
  { to: '/more', label: 'More', d: 'M5 12h.01M12 12h.01M19 12h.01' },
]

function Shell() {
  const { ready } = useStore()
  if (!ready) return <div className="empty">Loading…</div>
  return (
    <div className="app">
      <main>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/program" element={<ProgramPage />} />
          <Route path="/program/new" element={<GeneratePage />} />
          <Route path="/program/:id" element={<BlockEditor />} />
          <Route path="/workout/:id" element={<WorkoutPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/more" element={<MorePage />} />
        </Routes>
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'}>
            {icon(t.d)}
            {t.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <StoreProvider>
        <CloudProvider>
          <Shell />
        </CloudProvider>
      </StoreProvider>
    </HashRouter>
  )
}
