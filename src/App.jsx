import { useRef, useState } from 'react'
import usePersist from './usePersist.js'
import Scanner from './Scanner.jsx'
import { buildFile, download, share, fmtDate, fmtTime } from './exporters.js'

const TABS = [
  ['scan', '📷', 'Scan'],
  ['list', '📋', 'List'],
  ['export', '📤', 'Export'],
  ['settings', '⚙️', 'Setting'],
]

export default function App() {
  const [tab, setTab] = useState('scan')
  const [fileName, setFileName] = usePersist('kottra.fileName', '')
  const [items, setItems] = usePersist('kottra.items', [])
  const [settings, setSettings] = usePersist('kottra.settings', { noQuantity: false })
  const [toast, setToast] = useState(null)
  const last = useRef({ code: '', at: 0 })
  const itemsRef = useRef(items)
  itemsRef.current = items
  const toastTimer = useRef()

  const notify = (msg, type = 'ok') => {
    setToast({ msg, type })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2200)
  }

  const handleCode = (code, format) => {
    const now = Date.now()
    if (last.current.code === code && now - last.current.at < 2500) return // ignore camera repeats
    last.current = { code, at: now }
    const list = itemsRef.current
    const existing = list.find((i) => i.code === code)
    if (existing && settings.noQuantity) {
      navigator.vibrate?.([120, 60, 120])
      notify(`Product Already: ${code}`, 'warn')
      return
    }
    navigator.vibrate?.(60)
    if (existing) {
      setItems(list.map((i) => (i.code === code ? { ...i, qty: i.qty + 1, time: new Date().toISOString() } : i)))
      notify(`${code}  ×${existing.qty + 1}`)
    } else {
      setItems([{ id: crypto.randomUUID(), code, format, qty: 1, time: new Date().toISOString() }, ...list])
      notify(`Scanned: ${code}`)
    }
  }

  const ready = fileName.trim().length > 0

  return (
    <div className="app">
      <header>
        <h1>KOTTRA</h1>
        <span className="pill">{items.length} items</span>
      </header>

      <main>
        {tab === 'scan' && (
          <section>
            <label className="field">
              <span>File name</span>
              <input value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="e.g. Stock-Dec-2026" />
            </label>
            {ready ? (
              <Scanner onCode={handleCode} />
            ) : (
              <div className="card hint">Enter a file name before scanning.</div>
            )}
          </section>
        )}

        {tab === 'list' && (
          <section>
            <div className="row">
              <h2>{fileName || 'Barcode list'}</h2>
              {items.length > 0 && (
                <button className="ghost danger" onClick={() => confirm('Clear all scanned barcodes?') && setItems([])}>
                  Clear all
                </button>
              )}
            </div>
            {items.length === 0 && <div className="card hint">No barcodes scanned yet.</div>}
            <ul className="list">
              {items.map((it) => (
                <li key={it.id} className="card">
                  <div>
                    <strong>{it.code}</strong>
                    <small>{fmtDate(it.time)} · {fmtTime(it.time)}</small>
                  </div>
                  <div className="right">
                    {!settings.noQuantity && <span className="qty">×{it.qty}</span>}
                    <button className="ghost danger" onClick={() => setItems(items.filter((x) => x.id !== it.id))}>✕</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === 'export' && (
          <ExportTab fileName={fileName} items={items} noQty={settings.noQuantity} notify={notify} />
        )}

        {tab === 'settings' && (
          <section>
            <h2>Setting</h2>
            <label className="card switch">
              <div>
                <strong>Don't use Quantity</strong>
                <small>Scanning the same barcode again shows “Product Already” instead of adding quantity.</small>
              </div>
              <input
                type="checkbox"
                checked={settings.noQuantity}
                onChange={(e) => setSettings({ ...settings, noQuantity: e.target.checked })}
              />
            </label>
          </section>
        )}
      </main>

      {toast && <div className={`toast ${toast.type}`}>{toast.msg}</div>}

      <nav>
        {TABS.map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            <span>{icon}</span>
            {label}
          </button>
        ))}
      </nav>
    </div>
  )
}

function ExportTab({ fileName, items, noQty, notify }) {
  const [busy, setBusy] = useState(false)
  const disabled = busy || items.length === 0

  const run = async (format, mode) => {
    setBusy(true)
    try {
      const { blob, filename, mime } = await buildFile(format, fileName || 'kottra', items, noQty)
      if (mode === 'share') {
        const ok = await share(blob, filename, mime, fileName || 'KOTTRA')
        if (!ok) {
          download(blob, filename)
          notify('Share not supported here — file downloaded instead', 'warn')
        }
      } else {
        download(blob, filename)
        notify(`Saved ${filename}`)
      }
    } catch (e) {
      notify(`Export failed: ${e.message}`, 'warn')
    }
    setBusy(false)
  }

  return (
    <section>
      <h2>Export File</h2>
      {items.length === 0 && <div className="card hint">Nothing to export yet.</div>}
      {[['xlsx', 'Excel (.xlsx)'], ['docx', 'Word (.docx)'], ['pdf', 'PDF (.pdf)']].map(([f, label]) => (
        <div key={f} className="card row">
          <strong>{label}</strong>
          <div className="right">
            <button disabled={disabled} onClick={() => run(f, 'download')}>Download</button>
            <button disabled={disabled} className="accent" onClick={() => run(f, 'share')}>Share</button>
          </div>
        </div>
      ))}
      <p className="note">Share opens your phone's share sheet — pick Telegram or any other app.</p>
    </section>
  )
}
