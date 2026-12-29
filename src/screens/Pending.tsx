/**
 * Pending Udhaar screen: customers who still owe money, overdue first, then
 * largest amount. Shows the Chamet ID(s), udhaar date, amount already paid,
 * last payment and due-date badge. Payments apply to the oldest unpaid sale
 * first; a WhatsApp reminder can be sent from here.
 */
import { useState } from 'react'
import { useStore, customerPending, primaryChametId } from '../lib/store'
import { fmt, pkr, today, num, niceDate, waLink, daysUntil } from '../lib/utils'
import { Card, Label, NumInput, PrimaryBtn, Empty } from '../components/ui'
import { Icon, type IconName } from '../components/icons'

export default function Pending() {
  const { db, recordPayment } = useStore()
  const [openId, setOpenId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [msg, setMsg] = useState('')
  const [msgErr, setMsgErr] = useState(false)

  const rows = db.customers.map(c => {
    const unpaid = db.sales.filter(s => s.customerId === c.id && s.amountPkr > s.paidPkr)
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    const dueDates = unpaid.map(s => s.dueDate).filter((d): d is string => !!d).sort()
    const saleIds = [...new Set(unpaid.map(s => (s.chametId || '').trim()).filter(Boolean))]
    return {
      c, due: customerPending(db, c.id), unpaid,
      ids: saleIds.length ? saleIds : (primaryChametId(c) ? [primaryChametId(c)] : []),
      oldestDate: unpaid[0]?.date,
      dueDate: dueDates[0],
      paidSoFar: unpaid.reduce((t, s) => t + s.paidPkr, 0),
    }
  }).filter(r => r.due > 0)
    // Overdue customers first, then the largest udhaar.
    .sort((a, b) => {
      const ao = a.dueDate && daysUntil(a.dueDate) < 0 ? 0 : 1
      const bo = b.dueDate && daysUntil(b.dueDate) < 0 ? 0 : 1
      return ao - bo || b.due - a.due
    })
  const total = rows.reduce((a, r) => a + r.due, 0)

  const pay = (cid: string, due: number) => {
    const amt = num(amount)
    const fail = (m: string) => { setMsg(m); setMsgErr(true); setTimeout(() => setMsg(''), 4000) }
    if (!(amt > 0)) return fail('Amount likho — khali ya 0 par payment save nahi hogi.')
    if (amt > due) return fail(`Udhaar sirf ${pkr(due)} hai, is se zyada amount save nahi hoga. Full wala button dabao.`)
    const applied = recordPayment(cid, amt, today())
    if (applied <= 0) return fail('Payment save nahi hui, dobara try karo.')
    setMsg(`${pkr(applied)} mil gaye, udhaar update ho gaya.`); setMsgErr(false)
    setAmount(''); setOpenId(null)
    setTimeout(() => setMsg(''), 2500)
  }

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-rose-500 to-orange-500 rounded-3xl p-5 text-white shadow-md">
        <div className="font-semibold text-rose-50 flex items-center gap-1.5"><Icon name="ledger" size={18} />Total Pending (Udhaar)</div>
        <div className="text-4xl font-extrabold mt-1">{pkr(total)}</div>
        <div className="text-rose-50 mt-1">{rows.length} customers ke paise baqi hain</div>
      </div>
      {msg && <div className={`border font-semibold rounded-2xl p-4 ${msgErr ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-900/30 dark:border-rose-800 dark:text-rose-200' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>{msg}</div>}

      {rows.length === 0 ? <Card><Empty icon={<Icon name="checkCircle" size={48} />} title="Saara udhaar clear!" sub="Kisi customer ke paise baqi nahi." /></Card> :
        rows.map(({ c, due, unpaid, ids, oldestDate, dueDate, paidSoFar }) => {
          const history = db.payments.filter(p => p.customerId === c.id).sort((a, b) => b.createdAt - a.createdAt)
          const lastPayment = history[0]
          const open = openId === c.id
          const dueIn = dueDate ? daysUntil(dueDate) : null
          const dueBadge = dueIn === null ? null
            : dueIn < 0 ? { icon: 'alertCircle' as IconName, text: `Overdue · ${-dueIn} din late (wapsi ${niceDate(dueDate!)})`, cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' }
            : dueIn === 0 ? { icon: 'clock' as IconName, text: `Aaj wapsi ki date hai (${niceDate(dueDate!)})`, cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' }
            : dueIn === 1 ? { icon: 'clock' as IconName, text: `Kal wapsi ki date hai (${niceDate(dueDate!)})`, cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' }
            : { icon: 'calendar' as IconName, text: `Wapsi: ${niceDate(dueDate!)} (${dueIn} din baqi)`, cls: 'bg-accent-50 text-accent-700 dark:bg-slate-700 dark:text-accent-300' }
          const waMsg = `Assalam o Alaikum ${c.name} bhai, diamonds ke ${pkr(due)} baqi hain.` +
            (ids.length ? ` (Chamet ID: ${ids.join(', ')})` : '') +
            (dueDate ? (dueIn !== null && dueIn < 0
              ? ` Wapsi ki date ${niceDate(dueDate)} thi, woh guzar gayi hai.`
              : ` Aap ne ${niceDate(dueDate)} tak wapas karne ka kaha tha.`) : '') +
            ' Jab easy ho bhej dein. Shukriya!'
          return (
            <Card key={c.id}>
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 shrink-0 rounded-full bg-rose-100 dark:bg-slate-700 flex items-center justify-center font-extrabold text-rose-600">{c.name.slice(0, 1).toUpperCase()}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-lg text-slate-800 dark:text-slate-100 truncate">{c.name}</div>
                  {ids.length > 0 && <div className="text-sm text-slate-600 dark:text-slate-300"><span className="font-semibold text-slate-400">Chamet ID:</span> {ids.join(' · ')}</div>}
                  {c.phone && <div className="text-xs text-slate-400 truncate flex items-center gap-1"><Icon name="phone" size={12} />{c.phone}</div>}
                </div>
                <div className="text-right shrink-0">
                  <div className="font-extrabold text-rose-600 text-xl">{pkr(due)}</div>
                  <div className="text-xs font-semibold text-slate-400">udhaar baqi</div>
                </div>
              </div>
              <div className="mt-3 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                {oldestDate && <div className="flex items-center gap-1.5"><Icon name="receipt" size={15} className="text-slate-400" />Udhaar {niceDate(oldestDate)} ki sale se hai{unpaid.length > 1 ? ` (${unpaid.length} sales ka baqi hai)` : ''}</div>}
                {paidSoFar > 0 && <div className="flex items-center gap-1.5"><Icon name="banknote" size={15} className="text-emerald-600" />In baqi sales par ab tak {pkr(paidSoFar)} pay ho chuka hai</div>}
                {lastPayment && <div className="flex items-center gap-1.5"><Icon name="check" size={15} className="text-emerald-600" />Aakhri payment (saari sales mila kar): {niceDate(lastPayment.date)} ko {pkr(lastPayment.amountPkr)}</div>}
              </div>
              {dueBadge && <div className={`mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold ${dueBadge.cls}`}><Icon name={dueBadge.icon} size={15} />{dueBadge.text}</div>}
              <div className="flex gap-2 mt-3">
                <button onClick={() => { setOpenId(open ? null : c.id); setAmount(String(due)) }}
                  className="flex-1 h-12 rounded-2xl bg-accent-600 text-white font-bold flex items-center justify-center gap-2"><Icon name="banknote" size={19} />Payment Mili</button>
                {c.phone && (
                  <a href={waLink(c.phone, waMsg)}
                    target="_blank" rel="noreferrer"
                    className="h-12 px-4 rounded-2xl bg-emerald-50 dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1.5"><Icon name="whatsapp" size={19} />WhatsApp</a>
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
