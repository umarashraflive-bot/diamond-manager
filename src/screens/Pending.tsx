import { useState } from 'react'
import { useStore, customerPending } from '../lib/store'
import { fmt, pkr, today, num, niceDate, waLink } from '../lib/utils'
import { Card, Label, NumInput, PrimaryBtn, Empty } from '../components/ui'

export default function Pending() {
  const { db, recordPayment } = useStore()
  const [openId, setOpenId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [msg, setMsg] = useState('')

  const rows = db.customers.map(c => ({ c, due: customerPending(db, c.id) }))
    .filter(r => r.due > 0).sort((a, b) => b.due - a.due)
  const total = rows.reduce((a, r) => a + r.due, 0)

  const pay = (cid: string, due: number) => {
    const amt = Math.min(num(amount) || due, due)
    if (!amt) return
    recordPayment(cid, amt, today())
    setMsg(`✅ ${pkr(amt)} mil gaye, udhaar update ho gaya.`)
    setAmount(''); setOpenId(null)
    setTimeout(() => setMsg(''), 2500)
  }

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-rose-500 to-orange-500 rounded-3xl p-5 text-white shadow-md">
        <div className="font-semibold text-rose-50">📒 Total Pending (Udhaar)</div>
        <div className="text-4xl font-extrabold mt-1">{pkr(total)}</div>
        <div className="text-rose-50 mt-1">{rows.length} customers ke paise baqi hain</div>
      </div>
      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold rounded-2xl p-4">{msg}</div>}

      {rows.length === 0 ? <Card><Empty icon="🎉" title="Saara udhaar clear!" sub="Kisi customer ke paise baqi nahi." /></Card> :
        rows.map(({ c, due }) => {
          const history = db.payments.filter(p => p.customerId === c.id).sort((a, b) => b.createdAt - a.createdAt)
          const open = openId === c.id
          return (
            <Card key={c.id}>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-slate-700 flex items-center justify-center font-extrabold text-rose-600">{c.name.slice(0, 1).toUpperCase()}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-slate-800 dark:text-slate-100 truncate">{c.name}</div>
                  <div className="text-sm text-slate-500 truncate">{c.chametId} {c.phone}</div>
                </div>
                <div className="font-extrabold text-rose-600 text-lg">{pkr(due)}</div>
              </div>
              <div className="flex gap-2 mt-3">
                <button onClick={() => { setOpenId(open ? null : c.id); setAmount(String(due)) }}
                  className="flex-1 h-12 rounded-2xl bg-teal-600 text-white font-bold">💵 Payment Mili</button>
                {c.phone && (
                  <a href={waLink(c.phone, `Assalam o Alaikum ${c.name} bhai, diamonds ke ${pkr(due)} baqi hain. Jab easy ho bhej dein. Shukriya!`)}
                    target="_blank" rel="noreferrer"
                    className="h-12 px-4 rounded-2xl bg-emerald-50 dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 font-bold flex items-center">WhatsApp</a>
                )}
              </div>
              {open && (
                <div className="mt-4 bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 space-y-3">
                  <div><Label>Kitne mile? (Rs) — purani sale se pehle katega</Label>
                    <NumInput value={amount} onChange={e => setAmount(e.target.value)} /></div>
                  <div className="flex gap-2">
                    <button onClick={() => setAmount(String(due))} className="h-11 px-4 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200">Full {pkr(due)}</button>
                    <button onClick={() => setAmount(String(Math.round(due / 2)))} className="h-11 px-4 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200">Half</button>
                  </div>
                  <PrimaryBtn onClick={() => pay(c.id, due)} className="w-full">Save Payment</PrimaryBtn>
                  {history.length > 0 && (
                    <div>
                      <div className="font-bold text-slate-700 dark:text-slate-200 mb-1">Payment History</div>
                      {history.map(p => (
                        <div key={p.id} className="flex justify-between py-1.5 text-slate-600 dark:text-slate-300">
                          <span>{niceDate(p.date)}</span><span className="font-bold text-emerald-600">+{pkr(p.amountPkr)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          )
        })}
      <p className="text-center text-slate-400 text-sm">Total udhaar: {fmt(total)} PKR</p>
    </div>
  )
}
