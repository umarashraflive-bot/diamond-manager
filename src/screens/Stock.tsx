import { useState } from 'react'
import { useStore, batchRemaining, stockLeft } from '../lib/store'
import { fmt, pkr, today, num, niceDate } from '../lib/utils'
import { Card, Label, NumInput, TextInput, PrimaryBtn, Empty, confirmDelete } from '../components/ui'

export default function Stock() {
  const { db, addPurchase, deletePurchase } = useStore()
  const [date, setDate] = useState(today())
  const [diamonds, setDiamonds] = useState('')
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const dNum = num(diamonds), cNum = num(cost)
  const perLakh = dNum ? Math.round(cNum * 100000 / dNum) : 0
  const purchased = db.purchases.reduce((a, p) => a + p.diamonds, 0)
  const stock = stockLeft(db)
  const batches = [...db.purchases].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)

  const save = () => {
    if (!dNum || !cNum) return
    addPurchase(date, dNum, cNum, note.trim())
    setMsg(`✅ Stock add ho gaya: ${fmt(dNum)} diamonds, ${pkr(cNum)}`)
    setDiamonds(''); setCost(''); setNote('')
    setTimeout(() => setMsg(''), 2500)
  }

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-teal-500 to-emerald-600 rounded-3xl p-5 text-white shadow-md">
        <div className="font-semibold text-teal-50">💎 Total Stock Remaining</div>
        <div className="text-4xl font-extrabold mt-1">{fmt(stock)}</div>
        <div className="flex gap-4 mt-2 text-teal-50 font-medium">
          <span>Khareeda: {fmt(purchased)}</span><span>Becha (FIFO): {fmt(purchased - stock)}</span>
        </div>
      </div>
      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold rounded-2xl p-4">{msg}</div>}

      <Card>
        <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-3">+ Buy Stock (naya batch)</h2>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Diamonds</Label><NumInput value={diamonds} onChange={e => setDiamonds(e.target.value)} placeholder="1000000" /></div>
            <div><Label>Total Cost (Rs)</Label><NumInput value={cost} onChange={e => setCost(e.target.value)} placeholder="47000" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Date</Label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)}
                className="w-full h-14 px-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200" /></div>
            <div><Label>Note (optional)</Label><TextInput value={note} onChange={e => setNote(e.target.value)} placeholder="Seller naam…" /></div>
          </div>
          {perLakh > 0 && <p className="font-semibold text-teal-700 dark:text-teal-300">Cost: {pkr(perLakh)} per lakh · Sale rate {pkr(db.settings.defaultRatePerLakh)} · Margin {pkr(db.settings.defaultRatePerLakh - perLakh)}/lakh</p>}
          <PrimaryBtn onClick={save} disabled={!dNum || !cNum} className="w-full">Stock Save Karo</PrimaryBtn>
        </div>
      </Card>

      <Card>
        <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-2">Purchase Batches ({batches.length})</h2>
        {batches.length === 0 ? <Empty icon="📦" title="Abhi koi stock nahi" sub="Upar se pehla batch add karo." /> :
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
                    <div className={`font-extrabold ${rem > 0 ? 'text-teal-700 dark:text-teal-300' : 'text-slate-400'}`}>{fmt(rem)} bache</div>
                    <button onClick={() => confirmDelete('ye stock batch') && deletePurchase(p.id)} className="text-rose-500 text-sm font-semibold">Delete</button>
                  </div>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-teal-500 rounded-full" style={{ width: pct + '%' }} />
                </div>
              </div>
            )
          })}
      </Card>
    </div>
  )
}
