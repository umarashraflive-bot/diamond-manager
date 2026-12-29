import { useRef, useState } from 'react'
import { useStore } from './lib/store'
import { fmt, num, download, today } from './lib/utils'
import { Card, Label, NumInput, PrimaryBtn, SoftBtn } from './components/ui'
import Home, { Tab } from './screens/Home'
import Sale from './screens/Sale'
import Stock from './screens/Stock'
import Pending from './screens/Pending'
import Customers from './screens/Customers'
import Report from './screens/Report'
import { Customer, DB } from './lib/types'

const NAV: { tab: Tab; icon: string; label: string }[] = [
  { tab: 'home', icon: '🏠', label: 'Home' },
  { tab: 'sale', icon: '🏷️', label: 'Sale' },
  { tab: 'stock', icon: '📦', label: 'Stock' },
  { tab: 'pending', icon: '📒', label: 'Pending' },
  { tab: 'customers', icon: '👥', label: 'Customers' },
  { tab: 'report', icon: '📊', label: 'Report' },
]
const TITLES: Record<Tab, string> = { home: 'Diamond Manager', sale: 'New Sale', stock: 'Stock', pending: 'Pending Udhaar', customers: 'Customers', report: 'Report' }

export default function App() {
  const { db, setSettings, importDB } = useStore()
  const [tab, setTab] = useState<Tab>('home')
  const [saleCustomer, setSaleCustomer] = useState<Customer | null>(null)
  const [saleKey, setSaleKey] = useState(0)
  const [showSettings, setShowSettings] = useState(false)
  const [unlocked, setUnlocked] = useState(!db.settings.pin)
  const [pinTry, setPinTry] = useState('')
  const [rate, setRate] = useState(String(db.settings.defaultRatePerLakh))
  const [newPin, setNewPin] = useState('')
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-teal-600 flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-6 w-full max-w-sm text-center shadow-xl">
          <div className="text-6xl mb-2">💎</div>
          <h1 className="text-2xl font-extrabold text-slate-800">Diamond Manager</h1>
          <p className="text-slate-500 mt-1 mb-5">Apna PIN likho</p>
          <input type="password" inputMode="numeric" value={pinTry} onChange={e => setPinTry(e.target.value)}
            className="w-full h-16 text-center text-3xl font-extrabold tracking-[0.5em] rounded-2xl bg-slate-50 border-2 border-slate-200 outline-none focus:border-teal-500" placeholder="••••" />
          <PrimaryBtn className="w-full mt-4" onClick={() => { if (pinTry === db.settings.pin) setUnlocked(true); else setMsg('PIN ghalat hai') }}>Unlock</PrimaryBtn>
          {msg && <p className="text-rose-600 font-semibold mt-3">{msg}</p>}
        </div>
      </div>
    )
  }

  const goSale = (c: Customer) => { setSaleCustomer(c); setSaleKey(k => k + 1); setTab('sale') }

  const exportBackup = () => download(`diamond-manager-backup-${today()}.json`, JSON.stringify(db, null, 2), 'application/json')
  const importBackup = (f: File) => {
    f.text().then(t => {
      try { importDB(JSON.parse(t) as DB); setMsg('✅ Backup restore ho gaya.') }
      catch { setMsg('❌ File theek nahi hai.') }
    })
  }

  return (
    <div className="min-h-screen bg-[#f4f7f5] dark:bg-slate-900 text-slate-800 dark:text-slate-100">
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-100 dark:border-slate-800">
        <div className="max-w-xl mx-auto px-4 h-16 flex items-center gap-2">
          <span className="text-2xl">💎</span>
          <h1 className="font-extrabold text-xl flex-1">{TITLES[tab]}</h1>
          <button onClick={() => setSettings({ dark: !db.settings.dark })} className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 text-lg" aria-label="Dark mode">{db.settings.dark ? '☀️' : '🌙'}</button>
          <button onClick={() => { setRate(String(db.settings.defaultRatePerLakh)); setShowSettings(true) }} className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 text-lg" aria-label="Settings">⚙️</button>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-4 pb-28">
        {tab === 'home' && <Home go={setTab} />}
        {tab === 'sale' && <Sale key={saleKey} presetCustomer={saleCustomer} onDone={() => setTab('home')} />}
        {tab === 'stock' && <Stock />}
        {tab === 'pending' && <Pending />}
        {tab === 'customers' && <Customers onSale={goSale} />}
        {tab === 'report' && <Report />}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-20 bg-white dark:bg-slate-800 border-t border-slate-100 dark:border-slate-700" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="max-w-xl mx-auto grid grid-cols-6">
          {NAV.map(n => (
            <button key={n.tab} onClick={() => { if (n.tab === 'sale') { setSaleCustomer(null); setSaleKey(k => k + 1) } setTab(n.tab) }}
              className={`py-2.5 flex flex-col items-center gap-0.5 ${tab === n.tab ? 'text-teal-600 dark:text-teal-300' : 'text-slate-400'}`}>
              <span className={`text-xl leading-none px-3 py-1 rounded-full ${tab === n.tab ? 'bg-teal-50 dark:bg-slate-700' : ''}`}>{n.icon}</span>
              <span className="text-[11px] font-bold">{n.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {showSettings && (
        <div className="fixed inset-0 z-30 bg-black/40 flex items-end sm:items-center justify-center" onClick={() => setShowSettings(false)}>
          <div className="bg-[#f4f7f5] dark:bg-slate-900 w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-4 space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-xl">⚙️ Settings</h2>
              <button onClick={() => setShowSettings(false)} className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 font-bold">✕</button>
            </div>
            {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold rounded-2xl p-3">{msg}</div>}
            <Card>
              <Label>Default Sale Rate (Rs per 1 lakh diamonds)</Label>
              <div className="flex gap-2">
                <NumInput value={rate} onChange={e => setRate(e.target.value)} className="flex-1" />
                <PrimaryBtn onClick={() => { setSettings({ defaultRatePerLakh: num(rate) || 5000 }); setMsg('✅ Rate save ho gaya: Rs ' + fmt(num(rate)) + '/lakh') }}>Save</PrimaryBtn>
              </div>
              <p className="text-sm text-slate-500 mt-2">Har new sale mein ye rate pehle se bhara aayega. Ek sale par rate badalna default ko nahi badalta.</p>
            </Card>
            <Card>
              <Label>PIN Lock {db.settings.pin ? '(on hai)' : '(off hai)'}</Label>
              <div className="flex gap-2">
                <NumInput value={newPin} onChange={e => setNewPin(e.target.value)} placeholder="4 digit PIN" className="flex-1" />
                <PrimaryBtn onClick={() => { setSettings({ pin: newPin.trim() }); setNewPin(''); setMsg(newPin.trim() ? '✅ PIN lag gaya.' : 'PIN off ho gaya.') }}>{db.settings.pin ? 'Change' : 'Lagao'}</PrimaryBtn>
              </div>
              {db.settings.pin && <button onClick={() => { setSettings({ pin: '' }); setMsg('PIN off ho gaya.') }} className="text-rose-600 font-bold mt-2">PIN band karo</button>}
            </Card>
            <Card>
              <h3 className="font-extrabold mb-1">Backup</h3>
              <p className="text-sm text-slate-500 mb-3">Data is phone/browser mein save hai. Backup file bana kar WhatsApp/email par apne paas rakh lo. Doosre phone par yehi file import karne se record aa jayega.</p>
              <div className="flex gap-2">
                <SoftBtn onClick={exportBackup} className="flex-1 !h-12">⬇ Backup Download</SoftBtn>
                <SoftBtn onClick={() => fileRef.current?.click()} className="flex-1 !h-12">⬆ Backup Import</SoftBtn>
                <input ref={fileRef} type="file" accept="application/json" className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) importBackup(f); e.target.value = '' }} />
              </div>
            </Card>
            <Card>
              <h3 className="font-extrabold mb-2">Audit Log (recent changes)</h3>
              {db.audit.length === 0 ? <p className="text-slate-500">Abhi kuch nahi.</p> :
                db.audit.slice(0, 30).map(a => (
                  <div key={a.id} className="flex gap-3 py-2 border-b border-slate-100 dark:border-slate-700 last:border-0">
                    <div className="flex-1 min-w-0"><div className="font-bold text-slate-700 dark:text-slate-200">{a.action}</div>
                      <div className="text-sm text-slate-500 truncate">{a.detail}</div></div>
                    <div className="text-xs text-slate-400 whitespace-nowrap">{new Date(a.ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                ))}
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
