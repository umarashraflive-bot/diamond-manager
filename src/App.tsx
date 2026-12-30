/**
 * App shell: header, bottom navigation, PIN lock screen and the Settings sheet
 * (shop name, rates, theme color, Admin Mode, PIN lock, backup, audit log).
 * Screens are switched by local tab state; there is no router.
 */
import { useEffect, useRef, useState, type JSX } from 'react'
import { useStore, validateBackup, PRE_IMPORT_KEY } from './lib/store'
import { fmt, num, today, THEMES, verifyPin } from './lib/utils'
import { saveTextFile, shareTextFile } from './lib/files'
import { Card, Label, NumInput, TextInput, PrimaryBtn, SoftBtn } from './components/ui'
import { Icon } from './components/icons'
import Home, { Tab } from './screens/Home'
import Sale from './screens/Sale'
import Stock from './screens/Stock'
import Pending from './screens/Pending'
import Customers from './screens/Customers'
import Report from './screens/Report'
import { Customer } from './lib/types'

const NAV: { tab: Tab; icon: JSX.Element; label: string }[] = [
  { tab: 'home', icon: <Icon name="home" size={24} />, label: 'Home' },
  { tab: 'sale', icon: <Icon name="tag" size={24} />, label: 'Sale' },
  { tab: 'stock', icon: <Icon name="box" size={24} />, label: 'Stock' },
  { tab: 'pending', icon: <Icon name="ledger" size={24} />, label: 'Pending' },
  { tab: 'customers', icon: <Icon name="users" size={24} />, label: 'Customers' },
  { tab: 'report', icon: <Icon name="chart" size={24} />, label: 'Report' },
]
const TITLES: Record<Tab, string> = { home: 'Diamond Manager', sale: 'New Sale', stock: 'Stock', pending: 'Pending Udhaar', customers: 'Customers', report: 'Report' }

export default function App() {
  const { db, setSettings, importDB, admin, adminLeftSec, unlockAdmin, lockAdmin, dataWarning, saveError,
    syncEmail, syncStatus, lastSyncAt, syncError, signUpSync, signInSync, signOutSync, syncNow } = useStore()
  const [tab, setTab] = useState<Tab>('home')
  const [saleCustomer, setSaleCustomer] = useState<Customer | null>(null)
  const [saleKey, setSaleKey] = useState(0)
  const [showSettings, setShowSettings] = useState(false)
  const [unlocked, setUnlocked] = useState(!db.settings.pin)
  const [pinTry, setPinTry] = useState('')
  const [shopName, setShopName] = useState(db.settings.shopName || 'Diamond Manager')
  const [rate, setRate] = useState(String(db.settings.defaultRatePerLakh))
  const [stockRate, setStockRate] = useState(String(db.settings.defaultStockRatePerLakh ?? 4700))
  const [newPin, setNewPin] = useState('')
  const [adminPin, setAdminPin] = useState('')
  const [adminErr, setAdminErr] = useState('')
  const [showRates, setShowRates] = useState(false)
  const [showThemes, setShowThemes] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgErr, setMsgErr] = useState(false)
  const [backupBusy, setBackupBusy] = useState('')
  // Backup result shown as a popup + inside the Backup card: the Settings
  // message box sits at the very top of the sheet, far from the Backup card
  // at the bottom, so save results there were easy to miss entirely.
  const [backupMsg, setBackupMsg] = useState('')
  const [backupMsgErr, setBackupMsgErr] = useState(false)
  const [backupPopup, setBackupPopup] = useState(false)
  const [syncEmailInput, setSyncEmailInput] = useState('')
  const [syncPassword, setSyncPassword] = useState('')
  const [showSyncPassword, setShowSyncPassword] = useState(false)
  const [syncBusy, setSyncBusy] = useState('')
  const [syncMsg, setSyncMsg] = useState('')
  const [syncMsgErr, setSyncMsgErr] = useState(false)
  const showBackupMsg = (text: string, err = false) => { setBackupMsg(text); setBackupMsgErr(err); setBackupPopup(true) }
  // Wrong-PIN guard: 3 wrong tries lock PIN entry for 30 seconds.
  const [pinFails, setPinFails] = useState(0)
  const [pinLockUntil, setPinLockUntil] = useState(0)
  const [pinNow, setPinNow] = useState(() => Date.now())
  const fileRef = useRef<HTMLInputElement>(null)
  const showMsg = (text: string, err = false) => { setMsg(text); setMsgErr(err) }
  const pinLockedSec = Math.max(0, Math.ceil((pinLockUntil - pinNow) / 1000))
  useEffect(() => {
    if (pinLockUntil <= Date.now()) return
    const t = setInterval(() => setPinNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [pinLockUntil])
  const notePinFail = () => {
    const fails = pinFails + 1
    if (fails >= 3) { setPinFails(0); setPinNow(Date.now()); setPinLockUntil(Date.now() + 30000) }
    else setPinFails(fails)
  }
  // App background mein 1 minute se zyada rahe to wapas aanay par PIN dobara
  // maango (share sheet / file picker ke chotay chakkar par lock nahi hota).
  useEffect(() => {
    let hiddenAt = 0
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > 60000 && db.settings.pin) {
        setUnlocked(false); lockAdmin(); setPinTry('')
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [db.settings.pin, lockAdmin])

  // In the APK (Capacitor) the status bar overlaps the app header, so keep at
  // least 28px top space on native; on web only the safe-area inset applies.
  const isNative = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  const safeTop = isNative ? 'max(env(safe-area-inset-top, 0px), 28px)' : 'env(safe-area-inset-top, 0px)'
  const safeBottom = isNative ? 'max(env(safe-area-inset-bottom, 0px), 12px)' : 'env(safe-area-inset-bottom, 0px)'

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-accent-600 flex items-center justify-center p-6" style={{ paddingTop: `calc(${safeTop} + 24px)` }}>
        <div className="bg-white rounded-3xl p-6 w-full max-w-sm text-center shadow-xl">
          <div className="mb-2 flex justify-center text-accent-600"><span style={{ fontSize: 56, lineHeight: 1 }} aria-hidden="true">💎</span></div>
          <h1 className="text-2xl font-extrabold text-slate-800">Diamond Manager</h1>
          <p className="text-slate-500 mt-1 mb-5">Apna PIN likho</p>
          <input type="password" inputMode="numeric" value={pinTry} disabled={pinLockedSec > 0}
            onChange={e => setPinTry(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') (e.currentTarget.nextElementSibling as HTMLButtonElement)?.click() }}
            className="w-full h-16 text-center text-3xl font-extrabold tracking-[0.5em] rounded-2xl bg-slate-50 border-2 border-slate-200 outline-none focus:border-accent-500 disabled:opacity-50" placeholder="••••" />
          <PrimaryBtn className="w-full mt-4" disabled={pinLockedSec > 0} onClick={() => {
            if (verifyPin(db.settings.pin, pinTry)) { setPinFails(0); setPinTry(''); showMsg(''); setUnlocked(true) }
            else { notePinFail(); setPinTry(''); showMsg('PIN ghalat hai', true) }
          }}>{pinLockedSec > 0 ? `Thora wait karo (${pinLockedSec}s)` : 'Unlock'}</PrimaryBtn>
          {pinLockedSec > 0
            ? <p className="text-rose-600 font-semibold mt-3">3 dafa PIN ghalat hua, {pinLockedSec} second wait karo.</p>
            : msg && <p className="text-rose-600 font-semibold mt-3">{msg}</p>}
        </div>
      </div>
    )
  }

  const goSale = (c: Customer) => { setSaleCustomer(c); setSaleKey(k => k + 1); setTab('sale') }

  // Backup file mein PIN kabhi nahi jata; import par maujooda PIN hi rehta hai.
  const backupFile = () => ({
    name: `diamond-manager-backup-${today()}.json`,
    text: JSON.stringify({ ...db, settings: { ...db.settings, pin: '' } }, null, 2),
  })
  const exportBackup = async () => {
    const f = backupFile()
    setBackupBusy('save')
    setBackupMsg('Backup save ho raha hai…'); setBackupMsgErr(false)
    try { showBackupMsg(await saveTextFile(f.name, f.text, 'application/json')) }
    catch (e) { showBackupMsg(e instanceof Error ? e.message : 'Backup save nahi hua.', true) }
    finally { setBackupBusy('') }
  }
  const shareBackup = async () => {
    const f = backupFile()
    setBackupBusy('share')
    try { showBackupMsg(await shareTextFile(f.name, f.text, 'application/json', 'Diamond Manager Backup')) }
    catch (e) { showBackupMsg(e instanceof Error ? e.message : 'Backup share nahi hua.', true) }
    finally { setBackupBusy('') }
  }
  const importBackup = (f: File) => {
    f.text().then(async t => {
      let parsed: unknown
      try { parsed = JSON.parse(t) } catch { showMsg('File theek nahi hai, ye Diamond Manager backup nahi lagti.', true); return }
      const check = validateBackup(parsed)
      if (!check.ok || !check.db || !check.counts) { showMsg(check.error || 'Backup file theek nahi hai.', true); return }
      const c = check.counts
      const sure = window.confirm(
        `Backup import karne se maujooda record is file se badal jayega.\n\n` +
        `File mein hai: ${c.customers} customers, ${c.sales} sales, ${c.purchases} stock batches, ${c.payments} payments.\n` +
        `Abhi app mein hai: ${db.customers.length} customers, ${db.sales.length} sales.\n\n` +
        `Import se pehle maujooda record ka auto-backup save kar diya jayega. Aage barhoon?`)
      if (!sure) { showMsg('Import band kar diya, record wesay ka wesa hai.'); return }
      // Auto-backup of the current record before replacing it: local copy
      // always, plus a file the user can keep (best effort).
      try { localStorage.setItem(PRE_IMPORT_KEY, backupFile().text) } catch { /* ignore */ }
      try { await saveTextFile(`diamond-manager-auto-backup-before-import-${today()}.json`, backupFile().text, 'application/json') } catch { /* local copy still saved */ }
      if (importDB(check.db)) showMsg(`Backup restore ho gaya: ${c.customers} customers, ${c.sales} sales. Purana record auto-backup mein mehfooz hai.`)
      else showMsg('Import nahi hua, maujooda record mehfooz hai.', true)
    }).catch(() => showMsg('File parhi nahi gayi, dobara try karo.', true))
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100">
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-100 dark:border-slate-800" style={{ paddingTop: safeTop }}>
        <div className="max-w-xl mx-auto px-4 h-16 flex items-center gap-2">
          <span className="text-accent-600 dark:text-accent-300"><span style={{ fontSize: 26, lineHeight: 1 }} aria-hidden="true">💎</span></span>
          <h1 className="font-extrabold text-xl flex-1 min-w-0 truncate">{TITLES[tab]}</h1>
          {syncEmail && (
            <span className={`shrink-0 inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-xs font-extrabold ${syncStatus === 'error'
              ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'}`}
              title={syncStatus === 'error' ? syncError : 'Cloud sync on hai'}>
              <Icon name="cloud" size={14} />{syncStatus === 'syncing' ? 'Sync…' : syncStatus === 'error' ? 'Sync ruka' : 'Synced'}
            </span>
          )}
          {admin && (
            <span className="shrink-0 inline-flex items-center gap-1 h-8 px-2.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-extrabold"
              title="Admin Mode on hai, Delete/Edit khulay hain">
              <Icon name="shield" size={14} />Admin {Math.floor(adminLeftSec / 60)}:{String(adminLeftSec % 60).padStart(2, '0')}
            </span>
          )}
          <button onClick={() => setSettings({ dark: !db.settings.dark })} className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-amber-500" aria-label="Dark mode"><Icon name={db.settings.dark ? 'sun' : 'moon'} size={21} /></button>
          <button onClick={() => { setShopName(db.settings.shopName || 'Diamond Manager'); setRate(String(db.settings.defaultRatePerLakh)); setStockRate(db.settings.defaultStockRatePerLakh ? String(db.settings.defaultStockRatePerLakh) : ''); setShowRates(false); setShowThemes(false); setAdminPin(''); setAdminErr(''); showMsg(''); setShowSettings(true) }} className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-300" aria-label="Settings"><Icon name="gear" size={21} /></button>
        </div>
      </header>

      {(dataWarning || saveError) && (
        <div className="max-w-xl mx-auto px-4 pt-4">
          <div className="bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-semibold rounded-2xl p-4 flex gap-2">
            <Icon name="warning" size={20} className="shrink-0 mt-0.5" /><span>{saveError || dataWarning}</span>
          </div>
        </div>
      )}
      <main className="max-w-xl mx-auto px-4 pt-4 pb-28">
        {tab === 'home' && <Home go={setTab} />}
        {tab === 'sale' && <Sale key={saleKey} presetCustomer={saleCustomer} onDone={() => setTab('home')} />}
        {tab === 'stock' && <Stock />}
        {tab === 'pending' && <Pending />}
        {tab === 'customers' && <Customers onSale={goSale} />}
        {tab === 'report' && <Report />}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-20 bg-white dark:bg-slate-800 border-t border-slate-100 dark:border-slate-700" style={{ paddingBottom: safeBottom }}>
        <div className="max-w-xl mx-auto grid grid-cols-6">
          {NAV.map(n => (
            <button key={n.tab} onClick={() => { if (n.tab === 'sale') { setSaleCustomer(null); setSaleKey(k => k + 1) } setTab(n.tab) }}
              aria-label={n.label} aria-current={tab === n.tab ? 'page' : undefined}
              className={`py-2 flex flex-col items-center gap-1 transition-colors ${tab === n.tab ? 'text-accent-600 dark:text-accent-300' : 'text-slate-400 dark:text-slate-500'}`}>
              <span className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors ${tab === n.tab ? 'bg-accent-100/80 dark:bg-accent-800/40' : ''}`}>{n.icon}</span>
              <span className={`text-[11px] leading-none ${tab === n.tab ? 'font-extrabold' : 'font-semibold'}`}>{n.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {showSettings && (
        <div className="fixed inset-0 z-30 bg-black/40 flex items-end sm:items-center justify-center" onClick={() => setShowSettings(false)}>
          <div className="bg-slate-50 dark:bg-slate-900 w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-4 space-y-4" style={{ paddingBottom: `calc(${safeBottom} + 16px)` }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-xl flex items-center gap-2"><Icon name="gear" size={22} className="text-slate-400" />Settings</h2>
              <button onClick={() => setShowSettings(false)} aria-label="Band karo" className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 flex items-center justify-center text-slate-500"><Icon name="x" size={18} /></button>
            </div>
            {msg && <div className={`border font-semibold rounded-2xl p-3 ${msgErr ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-900/30 dark:border-rose-800 dark:text-rose-200' : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-200'}`}>{msg}</div>}
            <Card>
              <Label>Shop Name (receipt card par print hoga)</Label>
              <div className="flex gap-2">
                <TextInput value={shopName} onChange={e => setShopName(e.target.value)} placeholder="Diamond Manager" className="flex-1" />
                <PrimaryBtn onClick={() => { const name = shopName.trim() || 'Diamond Manager'; setShopName(name); setSettings({ shopName: name }); showMsg('Shop name save ho gaya: ' + name + ' — receipt card par yehi name print hoga.') }}>Save</PrimaryBtn>
              </div>
              <p className="text-sm text-slate-500 mt-2">Recharge receipt card ke top par aur neeche Shukriya ke saath yehi name aayega. Khali chhor kar Save karo to wapas "Diamond Manager" ho jayega.</p>
            </Card>
            <Card>
              <button onClick={() => setShowRates(v => !v)} aria-expanded={showRates}
                className="w-full flex items-center gap-3 py-1 text-left">
                <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2"><Icon name="money" size={20} className="text-accent-600 dark:text-accent-300" />Rates</span>
                <span className="text-sm font-bold text-slate-500 dark:text-slate-400 flex-1 text-right">
                  Sale Rs {fmt(db.settings.defaultRatePerLakh)} · Stock {db.settings.defaultStockRatePerLakh ? 'Rs ' + fmt(db.settings.defaultStockRatePerLakh) : '—'} /Lakh
                </span>
                <Icon name="chevronDown" size={18} className={`text-slate-400 transition-transform duration-300 ${showRates ? 'rotate-180' : ''}`} />
              </button>
              <div className={`grid transition-all duration-300 ease-in-out ${showRates ? 'grid-rows-[1fr] opacity-100 mt-3' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden">
                  <Label>Default Sale Rate (Rs per 1 lakh diamonds)</Label>
                  <div className="flex gap-2">
                    <NumInput value={rate} onChange={e => setRate(e.target.value)} className="flex-1" />
                    <PrimaryBtn onClick={() => { const r = num(rate); if (!(r > 0)) { showMsg('Sale rate 0 se zyada hona chahiye.', true); return } setSettings({ defaultRatePerLakh: r }); showMsg('Sale rate save ho gaya: Rs ' + fmt(r) + '/lakh') }}>Save</PrimaryBtn>
                  </div>
                  <p className="text-sm text-slate-500 mt-2">Har new sale mein ye rate pehle se bhara aayega. Ek sale par rate badalna default ko nahi badalta.</p>
                  <div className="mt-4">
                    <Label>Default Stock Rate (Rs per 1 lakh diamonds)</Label>
                    <div className="flex gap-2">
                      <NumInput value={stockRate} onChange={e => setStockRate(e.target.value)} placeholder="4700" className="flex-1" />
                      <PrimaryBtn onClick={() => { const r = num(stockRate); if (r < 0) { showMsg('Stock rate negative nahi ho sakta.', true); return } setSettings({ defaultStockRatePerLakh: r }); showMsg(r ? 'Stock rate save ho gaya: Rs ' + fmt(r) + '/lakh' : 'Stock rate band ho gaya, cost khud likhna hoga.') }}>Save</PrimaryBtn>
                    </div>
                    <p className="text-sm text-slate-500 mt-2">Stock khareedte waqt diamonds likhte hi total cost is rate se khud bhar jayega. Us purchase par cost badal sakte ho, default nahi badlega. Khali chhor kar Save karo to ye band ho jayega.</p>
                  </div>
                </div>
              </div>
            </Card>
            <Card>
              {(() => {
                const current = THEMES.find(t => t.id === (db.settings.theme || 'teal')) || THEMES[0]
                return (
                  <button onClick={() => setShowThemes(v => !v)} aria-expanded={showThemes}
                    className="w-full flex items-center gap-3 py-1 text-left">
                    <span className="font-bold text-slate-700 dark:text-slate-200 flex-1 flex items-center gap-2"><Icon name="palette" size={20} className="text-accent-600 dark:text-accent-300" />Theme Color</span>
                    <span className="w-6 h-6 rounded-full shadow-sm shrink-0" style={{ background: `linear-gradient(135deg, ${current.swatch}, ${current.swatch}cc)` }} />
                    <span className="text-sm font-bold text-slate-500 dark:text-slate-400">{current.name}</span>
                    <Icon name="chevronDown" size={18} className={`text-slate-400 transition-transform duration-300 ${showThemes ? 'rotate-180' : ''}`} />
                  </button>
                )
              })()}
              <div className={`grid transition-all duration-300 ease-in-out ${showThemes ? 'grid-rows-[1fr] opacity-100 mt-3' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden">
                  <div className="grid grid-cols-4 gap-x-2 gap-y-3">
                    {THEMES.map(t => {
                      const active = (db.settings.theme || 'teal') === t.id
                      return (
                        <button key={t.id} onClick={() => setSettings({ theme: t.id })}
                          className="flex flex-col items-center gap-1.5 py-1 min-w-0" aria-label={t.name + ' theme'}>
                          <span className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-white text-base font-extrabold shadow-sm ${active ? 'ring-2 ring-offset-2 ring-slate-400 dark:ring-slate-500 dark:ring-offset-slate-800 scale-105' : ''}`}
                            style={{ background: `linear-gradient(135deg, ${t.swatch}, ${t.swatch}cc)` }}>{active ? <Icon name="check" size={16} /> : ''}</span>
                          <span className={`text-xs font-bold ${active ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400'}`}>{t.name}</span>
                        </button>
                      )
                    })}
                  </div>
                  <p className="text-sm text-slate-500 mt-2">Jo color select karo, poori app ka rang waisa ho jayega — dark aur light dono mode mein. Upar wala moon/sun button pehle ki tarah day/night badalta rahega.</p>
                </div>
              </div>
            </Card>
            <Card>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold flex items-center gap-2 flex-1"><Icon name="shield" size={20} className={admin ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'} />Admin Mode</h3>
                <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full ${admin ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'}`}>
                  {admin ? `ON · baqi ${Math.floor(adminLeftSec / 60)}:${String(adminLeftSec % 60).padStart(2, '0')}` : 'OFF'}
                </span>
              </div>
              <p className="text-sm text-slate-500 mt-2">
                Delete/Edit button sirf Admin Mode on honay par dikhte hain, taake galti se ya kisi aur ke haath se record na bigde.
                Roz ka kaam (sale, stock, payment lena) bina Admin Mode ke chalta hai.
                {admin ? ' 5 minute poore honay par ye khud band ho jayega.' : ' PIN likh kar 5 minute ke liye on karo.'}
              </p>
              {admin ? (
                <button onClick={() => { lockAdmin(); setAdminPin(''); setAdminErr(''); showMsg('Admin Mode band ho gaya, Delete/Edit chhup gaye.') }}
                  className="w-full h-12 mt-3 rounded-2xl bg-rose-600 active:bg-rose-700 text-white font-bold inline-flex items-center justify-center gap-2">
                  <Icon name="lock" size={17} />Admin Mode Band Karo
                </button>
              ) : (
                <>
                  {!db.settings.pin && <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mt-3">Pehle 4 digit PIN banao — yehi PIN Lock wala PIN hoga, alag yaad nahi rakhna parega.</p>}
                  <div className="flex gap-2 mt-3">
                    <input type="password" inputMode="numeric" autoComplete="off" value={adminPin}
                      onChange={e => { setAdminPin(e.target.value); setAdminErr('') }}
                      onKeyDown={e => { if (e.key === 'Enter') (e.currentTarget.nextElementSibling as HTMLButtonElement)?.click() }}
                      placeholder={db.settings.pin ? 'PIN likho' : 'Naya 4 digit PIN'} aria-label="Admin PIN"
                      className="flex-1 min-w-0 h-14 px-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 text-lg font-bold tracking-[0.3em] text-slate-800 dark:text-slate-100 outline-none focus:border-accent-500" />
                    <PrimaryBtn disabled={pinLockedSec > 0} onClick={() => {
                      if (!db.settings.pin && !/^\d{4}$/.test(adminPin.trim())) { setAdminErr('PIN 4 digit ka hona chahiye.'); return }
                      if (unlockAdmin(adminPin)) { setPinFails(0); setAdminPin(''); setAdminErr(''); showMsg('Admin Mode on ho gaya, Delete/Edit 5 minute ke liye khul gaye.') }
                      else { notePinFail(); setAdminErr(pinFails >= 2 ? 'PIN ghalat hai. 30 second wait karo.' : 'PIN ghalat hai, Admin Mode on nahi hua.') }
                    }}>{pinLockedSec > 0 ? `Wait karo (${pinLockedSec}s)` : db.settings.pin ? 'On Karo' : 'PIN Lagao aur On Karo'}</PrimaryBtn>
                  </div>
                  {adminErr && <p className="text-rose-600 dark:text-rose-400 font-semibold mt-2 flex items-center gap-1.5"><Icon name="alertCircle" size={16} />{adminErr}</p>}
                </>
              )}
            </Card>
            <Card>
              <Label><span className="inline-flex items-center gap-1.5"><Icon name="lock" size={15} className="text-slate-400" />PIN Lock {db.settings.pin ? '(on hai)' : '(off hai)'}</span></Label>
              {db.settings.pin && !admin ? (
                <p className="text-sm text-slate-500">PIN badalna ya band karna Admin Mode on kar ke hoga, taake koi aur PIN hata kar record na bigaad sake.</p>
              ) : (
                <>
                  <div className="flex gap-2">
                    <NumInput type="password" autoComplete="off" value={newPin} onChange={e => setNewPin(e.target.value)} placeholder="4 digit PIN" className="flex-1" />
                    <PrimaryBtn onClick={() => {
                      const p = newPin.trim()
                      if (!/^\d{4}$/.test(p)) { showMsg('PIN 4 digit ka hona chahiye.', true); return }
                      setSettings({ pin: p }); setNewPin(''); showMsg('PIN lag gaya.')
                    }}>{db.settings.pin ? 'Change' : 'Lagao'}</PrimaryBtn>
                  </div>
                  {db.settings.pin && <button onClick={() => { setSettings({ pin: '' }); lockAdmin(); showMsg('PIN off ho gaya, Admin Mode bhi band ho gaya.') }} className="text-rose-600 font-bold mt-2">PIN band karo</button>}
                </>
              )}
            </Card>
            <Card>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold flex items-center gap-2 flex-1"><Icon name="cloud" size={20} className={syncEmail ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'} />Cloud Sync</h3>
                <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full ${syncEmail
                  ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'}`}>
                  {syncEmail ? (syncStatus === 'syncing' ? 'SYNC HO RAHA' : syncStatus === 'error' ? 'SYNC RUKA HAI' : 'ON · SYNCED') : 'OFF'}
                </span>
              </div>
              {syncEmail ? (
                <>
                  <p className="text-sm text-slate-500 mt-2">
                    <span className="font-bold text-slate-700 dark:text-slate-200">{syncEmail}</span> se login hai.
                    Record cloud par save hota hai — app uninstall kar ke dobara install karo, login karo, record khud wapas aa jayega.
                    {lastSyncAt > 0 && <> Aakhri sync: {new Date(lastSyncAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}.</>}
                  </p>
                  {syncError && <p className="text-rose-600 dark:text-rose-400 font-semibold mt-2 flex items-center gap-1.5"><Icon name="alertCircle" size={16} />{syncError}</p>}
                  <div className="flex gap-2 mt-3">
                    <SoftBtn disabled={!!syncBusy} className="flex-1 !h-12" onClick={async () => {
                      setSyncBusy('now')
                      const r = await syncNow()
                      setSyncMsg(r.message); setSyncMsgErr(!r.ok); setSyncBusy('')
                    }}><Icon name="repeat" size={17} />{syncBusy === 'now' ? 'Sync ho raha…' : 'Abhi Sync Karo'}</SoftBtn>
                    <SoftBtn disabled={!!syncBusy} className="flex-1 !h-12" onClick={async () => {
                      setSyncBusy('out'); await signOutSync()
                      setSyncMsg('Logout ho gaya. Record is phone mein wesay hi hai, cloud par bhi mehfooz hai.'); setSyncMsgErr(false); setSyncBusy('')
                    }}>Logout</SoftBtn>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-slate-500 mt-2">
                    Login karne se record cloud par save honay lagega. App uninstall ho jaye ya phone badal lo,
                    login karte hi record khud wapas aa jayega. Pehli dafa login par is phone wala record cloud par jayega, udega nahi.
                  </p>
                  <div className="space-y-2 mt-3">
                    <TextInput type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={syncEmailInput}
                      onChange={e => setSyncEmailInput(e.target.value)} placeholder="Email" aria-label="Cloud sync email" className="w-full" />
                    <div className="flex gap-2">
                      <TextInput type={showSyncPassword ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={syncPassword}
                        onChange={e => setSyncPassword(e.target.value)} placeholder="Password (kam se kam 6 harf)" aria-label="Cloud sync password" className="flex-1" />
                      <SoftBtn className="!h-12 shrink-0" onClick={() => setShowSyncPassword(v => !v)}>{showSyncPassword ? 'Chhupao' : 'Dikhao'}</SoftBtn>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <PrimaryBtn disabled={!!syncBusy} className="flex-1 !h-12" onClick={async () => {
                      if (!syncEmailInput.trim() || syncPassword.length < 6) { setSyncMsg('Email aur kam se kam 6 harf ka password likho.'); setSyncMsgErr(true); return }
                      setSyncBusy('in')
                      const r = await signInSync(syncEmailInput, syncPassword)
                      setSyncMsg(r.message); setSyncMsgErr(!r.ok); if (r.ok) setSyncPassword(''); setSyncBusy('')
                    }}>{syncBusy === 'in' ? 'Login ho raha…' : 'Login'}</PrimaryBtn>
                    <SoftBtn disabled={!!syncBusy} className="flex-1 !h-12" onClick={async () => {
                      if (!syncEmailInput.trim() || syncPassword.length < 6) { setSyncMsg('Email aur kam se kam 6 harf ka password likho.'); setSyncMsgErr(true); return }
                      setSyncBusy('up')
                      const r = await signUpSync(syncEmailInput, syncPassword)
                      setSyncMsg(r.message); setSyncMsgErr(!r.ok); if (r.ok) setSyncPassword(''); setSyncBusy('')
                    }}>{syncBusy === 'up' ? 'Account ban raha…' : 'Naya Account Banao'}</SoftBtn>
                  </div>
                </>
              )}
              {syncMsg && <div className={`mt-3 border font-semibold rounded-2xl p-3 ${syncMsgErr ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-900/30 dark:border-rose-800 dark:text-rose-200' : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-200'}`}>{syncMsg}</div>}
            </Card>
            <Card>
              <h3 className="font-extrabold mb-1 flex items-center gap-2"><Icon name="archive" size={19} className="text-slate-400" />Backup</h3>
              <p className="text-sm text-slate-500 mb-3">Data is phone/browser mein save hai. Backup file bana kar WhatsApp/email par apne paas rakh lo. Doosre phone par yehi file import karne se record aa jayega.</p>
              <div className="flex gap-2">
                <SoftBtn onClick={exportBackup} disabled={!!backupBusy} className="flex-1 !h-12"><Icon name="download" size={17} />{backupBusy === 'save' ? 'Save ho raha…' : 'Backup Save Karo'}</SoftBtn>
                <SoftBtn onClick={shareBackup} disabled={!!backupBusy} className="flex-1 !h-12"><Icon name="share" size={17} />{backupBusy === 'share' ? 'Share ho raha…' : 'Backup Share Karo'}</SoftBtn>
              </div>
              {backupMsg && <div className={`mt-3 border font-semibold rounded-2xl p-3 whitespace-pre-line ${backupMsgErr ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-900/30 dark:border-rose-800 dark:text-rose-200' : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-200'}`}>{backupMsg}</div>}
              <div className="flex gap-2 mt-2">
                {admin
                  ? <SoftBtn onClick={() => fileRef.current?.click()} className="flex-1 !h-12"><Icon name="upload" size={17} />Backup Import</SoftBtn>
                  : <div className="flex-1 h-12 px-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-semibold text-sm flex items-center justify-center gap-1.5 text-center"><Icon name="lock" size={15} />Import ke liye Admin Mode on karo</div>}
                <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) importBackup(f); e.target.value = '' }} />
              </div>
            </Card>
            <Card>
              <h3 className="font-extrabold mb-2 flex items-center gap-2"><Icon name="ledger" size={19} className="text-slate-400" />Audit Log (recent changes)</h3>
              {db.audit.length === 0 ? <p className="text-slate-500">Abhi kuch nahi.</p> :
                db.audit.slice(0, 100).map(a => (
                  <div key={a.id} className="flex gap-3 py-2 border-b border-slate-100 dark:border-slate-700 last:border-0">
                    <div className="flex-1 min-w-0"><div className="font-bold text-slate-700 dark:text-slate-200">{a.action}</div>
                      <div className="text-sm text-slate-500 truncate">{a.detail}</div></div>
                    <div className="text-xs text-slate-400 whitespace-nowrap">{new Date(a.ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                ))}
              {db.audit.length > 100 && <p className="text-xs text-slate-400 mt-2">Aakhri 100 tabdeeliyan dikhai hain, kul {db.audit.length} record mein hain (purani se purani 500 tak rakhi jati hain).</p>}
            </Card>
          </div>
        </div>
      )}

      {backupPopup && backupMsg && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-6" onClick={() => setBackupPopup(false)}>
          <div className="bg-white dark:bg-slate-800 w-full max-w-sm rounded-3xl p-6 text-center shadow-xl" onClick={e => e.stopPropagation()}>
            <div className={`mx-auto mb-3 w-14 h-14 rounded-full flex items-center justify-center ${backupMsgErr ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300' : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300'}`}>
              <Icon name={backupMsgErr ? 'alertCircle' : 'check'} size={28} />
            </div>
            <h3 className="font-extrabold text-lg text-slate-800 dark:text-slate-100">{backupMsgErr ? 'Backup nahi hua' : 'Backup ho gaya'}</h3>
            <p className="text-slate-600 dark:text-slate-300 font-semibold mt-2 whitespace-pre-line break-words">{backupMsg}</p>
            <PrimaryBtn className="w-full mt-5" onClick={() => setBackupPopup(false)}>Theek hai</PrimaryBtn>
          </div>
        </div>
      )}
    </div>
  )
}
