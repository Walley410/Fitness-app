import { useEffect, useState } from 'react'
import { useCloud } from '../cloud'
import { today } from '../dates'
import { useStore, type Row } from '../store'
import { getUnit } from '../ui'

export default function SettingsPage() {
  const [unit, setUnit] = useState(getUnit())
  return (
    <div>
      <h1>Settings</h1>
      <div className="card">
        <h3>Weight unit</h3>
        <div className="seg" style={{ marginBottom: 0 }}>
          {['lb', 'kg'].map((u) => (
            <button key={u} className={unit === u ? 'on' : ''} onClick={() => { localStorage.setItem('unit', u); setUnit(u) }}>{u}</button>
          ))}
        </div>
      </div>
      <Backup />
      <HealthShortcut />
      <DataExport />
      <div className="card small muted">
        <b style={{ color: 'var(--text)' }}>Install on your iPhone:</b> open this page in Safari, tap Share, then Add to Home Screen.
      </div>
    </div>
  )
}

function Backup() {
  const { config, setConfig, client, session, status, error, lastSync, syncNow } = useCloud()
  const [url, setUrl] = useState(config?.url ?? '')
  const [key, setKey] = useState(config?.key ?? '')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')

  if (!config || !client)
    return (
      <div className="card">
        <h3>Cloud backup (Supabase)</h3>
        <p className="muted small">
          Everything is saved on this phone already. Connect a free Supabase project to back it up and use it on more than one device. Setup steps are in the README.
        </p>
        <div className="field"><label>Project URL</label><input placeholder="https://xxxx.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} /></div>
        <div className="field"><label>Publishable (anon) key</label><input value={key} onChange={(e) => setKey(e.target.value)} /></div>
        <button className="btn-primary btn-block" disabled={!url || !key} onClick={() => setConfig({ url: url.trim().replace(/\/$/, ''), key: key.trim() })}>Connect</button>
      </div>
    )

  if (!session)
    return (
      <div className="card">
        <h3>Sign in to back up</h3>
        <div className="field"><label>Email</label><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label>Password</label><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <div className="grid2">
          <button className="btn-primary" onClick={async () => {
            const { error } = await client.auth.signInWithPassword({ email, password })
            setMsg(error ? error.message : '')
          }}>Sign in</button>
          <button onClick={async () => {
            const { data, error } = await client.auth.signUp({ email, password })
            setMsg(error ? error.message : data.session ? '' : 'Account created. Check your email for the confirmation link, then come back and sign in.')
          }}>Create account</button>
        </div>
        {msg && <div className="small mt" style={{ color: 'var(--warn)' }}>{msg}</div>}
        <button className="btn-ghost mt" onClick={() => setConfig(null)}>Change Supabase project</button>
      </div>
    )

  return (
    <div className="card">
      <div className="row between">
        <h3>Cloud backup</h3>
        <span className={`pill-status ${status === 'error' ? 'err' : 'ok'}`}>{status === 'syncing' ? 'Syncing…' : status === 'error' ? 'Error' : 'On'}</span>
      </div>
      <div className="muted small">Signed in as {session.user.email}</div>
      {lastSync && <div className="muted small">Last synced {new Date(lastSync).toLocaleTimeString()}</div>}
      {error && <div className="small" style={{ color: 'var(--danger)' }}>{error}</div>}
      <div className="grid2 mt">
        <button onClick={() => void syncNow()}>Sync now</button>
        <button onClick={() => client.auth.signOut()}>Sign out</button>
      </div>
    </div>
  )
}

function HealthShortcut() {
  const { client, session, config } = useCloud()
  const [token, setToken] = useState<string | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!client || !session) return
    client.from('import_tokens').select('token').limit(1).then(({ data, error }) => {
      if (error) setErr(error.message)
      else setToken(data?.[0]?.token ?? null)
    })
  }, [client, session])

  if (!client || !session || !config)
    return (
      <div className="card">
        <h3>Apple Health and MyFitnessPal</h3>
        <p className="muted small">Turn on cloud backup first. Then an iPhone Shortcut can send your MyFitnessPal calories, macros and scale weight from Apple Health to this app every night.</p>
      </div>
    )

  const create = async () => {
    const t = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('')
    const { error } = await client.from('import_tokens').insert({ token: t, user_id: session.user.id })
    if (error) setErr(error.message)
    else setToken(t)
  }
  const endpoint = `${config.url}/rest/v1/rpc/import_health`
  const copy = (s: string) => navigator.clipboard?.writeText(s)

  return (
    <div className="card">
      <h3>Apple Health and MyFitnessPal</h3>
      <p className="muted small">
        In the MyFitnessPal app, turn on Apple Health under Settings → Sharing &amp; Privacy → Apple Health, so it writes your food totals to Health. Then build this Shortcut once.
      </p>
      {err && <div className="small" style={{ color: 'var(--danger)' }}>{err}</div>}
      {!token ? (
        <button className="btn-primary btn-block" onClick={create}>Create my import key</button>
      ) : (
        <>
          <Copyable label="URL" value={endpoint} onCopy={copy} />
          <Copyable label="apikey header" value={config.key} onCopy={copy} />
          <Copyable label="p_token" value={token} onCopy={copy} />
          <ol className="steps small">
            <li>Open Shortcuts, tap +, name it <b>Send to Fitness App</b>.</li>
            <li>Add <b>Find Health Samples</b>: Type is Dietary Energy, Start Date is Today. Add <b>Calculate Statistics</b> → Sum. Add <b>Set Variable</b> named Calories.</li>
            <li>Repeat step 2 for Protein, Carbohydrates and Total Fat (variables Protein, Carbs, Fat).</li>
            <li>Add <b>Find Health Samples</b>: Type is Weight, Sort by Start Date, Latest First, Limit 1. Set Variable named Weight.</li>
            <li>Add <b>Format Date</b>: Current Date, Custom format <span className="code">yyyy-MM-dd</span>. Set Variable named Day.</li>
            <li>
              Add <b>Get Contents of URL</b> with the URL above. Method POST. Headers: <span className="code">apikey</span> = the key above, <span className="code">Content-Type</span> = <span className="code">application/json</span>. Request Body JSON, all Text fields: <span className="code">p_token</span> (the key above), <span className="code">p_date</span> = Day, <span className="code">p_calories</span> = Calories, <span className="code">p_protein</span> = Protein, <span className="code">p_carbs</span> = Carbs, <span className="code">p_fat</span> = Fat, <span className="code">p_weight</span> = Weight.
            </li>
            <li>Run it once. It should show <span className="code">"ok"</span>. Then go to Automation → New → Time of Day, 10:00 PM daily, Run Immediately, and pick this Shortcut.</li>
          </ol>
        </>
      )}
    </div>
  )
}

function Copyable({ label, value, onCopy }: { label: string; value: string; onCopy: (s: string) => void }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="row">
        <div className="code grow">{value}</div>
        <button className="btn-sm" onClick={() => onCopy(value)}>Copy</button>
      </div>
    </div>
  )
}

function DataExport() {
  const { getRows, replaceAll } = useStore()
  const [msg, setMsg] = useState('')
  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), rows: Object.values(getRows()) }, null, 1)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `fitness-backup-${today()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const importJson = async (file: File | undefined) => {
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as { rows: Row[] }
      if (!Array.isArray(parsed.rows)) throw new Error('Not a backup file')
      await replaceAll(parsed.rows)
      setMsg(`Restored ${parsed.rows.length} records.`)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not read file')
    }
  }
  return (
    <div className="card">
      <h3>Backup file</h3>
      <p className="muted small">Download everything except photos as a file, or restore from one.</p>
      <div className="grid2">
        <button onClick={exportJson}>Download backup</button>
        <label className="btn" style={{ margin: 0, color: 'var(--text)', fontSize: 16 }}>
          Restore
          <input type="file" accept="application/json,.json" hidden onChange={(e) => { void importJson(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>
      {msg && <div className="muted small mt">{msg}</div>}
    </div>
  )
}
