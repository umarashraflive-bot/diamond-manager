/**
 * Stock screen: buy diamond batches (date, diamonds, total cost). When a
 * default stock rate is set, cost auto-fills from the diamonds entered until
 * the user edits cost by hand. Each batch shows its FIFO remaining balance.
 */
import { useState } from 'react'
import { useStore, batchRemaining, stockLeft } from '../lib/store'
import { fmt, pkr, today, num, niceDate, isValidDate, isFutureDate } from '../lib/utils'
import { Card, Label, NumInput, TextInput, PrimaryBtn, Empty, confirmDelete } from '../components/ui'
import { Icon } from '../components/icons'

export default function Stock() {
  const { db, addPurchase, deletePurchase, admin } = useStore()
  const [date, setDate] = useState(today())
  const [diamonds, setDiamonds] = useState('')
  const [cost, setCost] = useState('')
  // Once the user edits cost by hand, auto-calc stops; otherwise fill from the default stock rate.
  const [costTouched, setCostTouched] = useState(false)
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const stockRate = db.settings.defaultStockRatePerLakh || 0
  const onDiamonds = (v: string) => {
    setDiamonds(v)
    if (!costTouched && stockRate > 0) {
      const d = num(v)
      setCost(d ? String(Math.round(d * stockRate / 100000)) : '')
    }
  }
  const dNum = num(diamonds), cNum = num(cost)
  const perLakh = dNum ? Math.round(cNum * 100000 / dNum) : 0
  const purchased = db.purchases.reduce((a, p) => a + p.diamonds, 0)
  const stock = stockLeft(db)
  const batches = [...db.purchases].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)

  const save = () => {
    if (!Number.isInteger(dNum) || dNum <= 0) { setErr('Diamonds poora number aur 0 se zyada hona chahiye.'); return }
    if (!(cNum > 0)) { setErr('Total cost 0 se zyada hona chahiye.'); return }
    if (!isValidDate(date)) { setErr('Date lazmi hai.'); return }
    if (isFutureDate(date)) { setErr('Stock ki date aaj se aage ki hai, date theek karo.'); return }
    setErr('')
    addPurchase(date, dNum, cNum, note.trim())
    setMsg(`Stock add ho gaya: ${fmt(dNum)} diamonds, ${pkr(cNum)}`)
    setDiamonds(''); setCost(''); setCostTouched(false); setNote('')
    setTimeout(() => setMsg(''), 2500)
  }

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-accent-500 to-accent-700 rounded-3xl p-5 text-white shadow-md">
        <div className="font-semibold text-accent-50 flex items-center gap-1.5"><span style={{ fontSize: 18, lineHeight: 1 }} aria-hidden="true">💎</span>Total Stock Remaining</div>
        <div className="text-4xl font-extrabold mt-1">{fmt(stock)}</div>
        <div className="flex gap-4 mt-2 text-accent-50 font-medium">
          <span>Khareeda: {fmt(purchased)}</span><span>Becha (FIFO): {fmt(purchased - stock)}</span>
        </div>
      </div>
      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold rounded-2xl p-4">{msg}</div>}

      <Card>
        <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-3">+ Buy Stock (naya batch)</h2>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Diamonds</Label><NumInput value={diamonds} onChange={e => onDiamonds(e.target.value)} placeholder="1000000" /></div>
            <div><Label>Total Cost (Rs)</Label><NumInput value={cost} onChange={e => {
                const v = e.target.value
                if (!v.trim()) { // cost khali karte hi auto-calc wapas on
                  setCostTouched(false)
                  setCost(stockRate > 0 && dNum ? String(Math.round(dNum * stockRate / 100000)) : '')
                } else { setCost(v); setCostTouched(true) }
              }} placeholder="47000" /></div>
          </div>
          {stockRate > 0 && !costTouched && <p className="text-sm text-slate-500 flex items-center gap-1.5"><Icon name="money" size={15} className="text-accent-600 dark:text-accent-300" />Cost default stock rate {pkr(stockRate)}/lakh se khud bharega, chaho to badal lo.</p>}
          {stockRate > 0 && costTouched && (
            <button onClick={() => { setCostTouched(false); setCost(dNum ? String(Math.round(dNum * stockRate / 100000)) : '') }}
              className="text-sm font-bold text-accent-700 dark:text-accent-300 inline-flex items-center gap-1.5">
              <Icon name="repeat" size={14} />Auto rate lagao ({pkr(stockRate)}/lakh)
            </button>
          )}
          {err && <p className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5"><Icon name="alertCircle" size={16} />{err}</p>}
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Date</Label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)}
                className="w-full h-14 px-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200" /></div>
            <div><Label>Note (optional)</Label><TextInput value={note} onChange={e => setNote(e.target.value)} placeholder="Seller naam…" /></div>
          </div>
          {perLakh > 0 && <p className="font-semibold text-accent-700 dark:text-accent-300">Cost: {pkr(perLakh)} per lakh · Sale rate {pkr(db.settings.defaultRatePerLakh)} · Margin {pkr(db.settings.defaultRatePerLakh - perLakh)}/lakh</p>}
          <PrimaryBtn onClick={save} className="w-full">Stock Save Karo</PrimaryBtn>
        </div>
      </Card>

      <Card>
        <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-2">Purchase Batches ({batches.length})</h2>
        {batches.length === 0 ? <Empty icon={<Icon name="box" size={48} />} title="Abhi koi stock nahi" sub="Upar se pehla batch add karo." /> :
          batches.map(p => {
            const rem = batchRemaining(db, p)
            const pct = p.diamonds ? Math.max(0, Math.min(100, rem / p.diamonds * 100)) : 0
            return (
              <div key={p.id} className="py-3 border-b border-slate-100 dark:border-slate-700 last:border-0">
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{fmt(p.diamonds)} diamonds · {pkr(p.costPkr)}</div>
                    <div className="text-sm text-slate-500">{niceDate(p.date)} · {pkr(Math.round(p.costPkr * 100000 / p.diamonds))}/lakh{p.note ? ` · ${p.note}` : ''}</div>
                  </div>
                  <div className="text-right">
                    <div className={`font-extrabold ${rem > 0 ? 'text-accent-700 dark:text-accent-300' : 'text-slate-400'}`}>{fmt(rem)} bache</div>
                    {admin && <button onClick={() => confirmDelete('ye stock batch') && deletePurchase(p.id)} className="text-rose-500 text-sm font-semibold inline-flex items-center gap-1"><Icon name="trash" size={13} />Delete</button>}
                  </div>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-accent-500 rounded-full" style={{ width: pct + '%' }} />
                </div>
              </div>
            )
          })}
      </Card>
    </div>
  )
}
