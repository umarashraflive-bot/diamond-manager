import { useMemo, useState } from 'react'
import { useStore, stockLeft, customerTag, customerSales, customerPending } from '../lib/store'
import { fmt, pkr, today, num, PACKAGES } from '../lib/utils'
import { Card, Label, NumInput, TextInput, PrimaryBtn, SoftBtn, TagBadge } from '../components/ui'
import { Customer } from '../lib/types'

type PayStatus = 'full' | 'partial' | 'unpaid'

export default function Sale({ presetCustomer, onDone }: { presetCustomer?: Customer | null; onDone: () => void }) {
  const { db, addCustomer, addSale } = useStore()
  const [customer, setCustomer] = useState<Customer | null>(presetCustomer || null)
  const [query, setQuery] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [nc, setNc] = useState({ name: '', chametId: '', phone: '' })
  const [date, setDate] = useState(today())
  const [diamonds, setDiamonds] = useState('')
  const [rate, setRate] = useState(String(db.settings.defaultRatePerLakh))
  const [amount, setAmount] = useState('')
  const [pay, setPay] = useState<PayStatus>('full')
  const [received, setReceived] = useState('')
  const [saved, setSaved] = useState('')

  const stock = stockLeft(db)
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return db.customers.slice(0, 6)
    return db.customers.filter(c => c.name.toLowerCase().includes(q) || c.chametId.includes(q) || c.phone.includes(q)).slice(0, 8)
  }, [query, db.customers])

  const dNum = num(diamonds), rNum = num(rate), aNum = num(amount)
  const lastSale = customer ? customerSales(db, customer.id)[0] : undefined
  const pending = customer ? customerPending(db, customer.id) : 0

  const setFromDiamonds = (d: string, r: string = rate) => {
    setDiamonds(d)
    const dv = num(d), rv = num(r)
    setAmount(dv && rv ? String(Math.round(dv * rv / 100000)) : '')
  }
  const setFromRate = (r: string) => {
    setRate(r)
    const rv = num(r)
    if (dNum && rv) setAmount(String(Math.round(dNum * rv / 100000)))
  }
  const setFromAmount = (a: string) => {
    setAmount(a)
    const av = num(a)
    if (dNum && av) setRate(String(Math.round(av * 100000 / dNum)))
  }
  const repeatLast = () => {
    if (!lastSale) return
    setDiamonds(String(lastSale.diamonds))
    setRate(String(lastSale.ratePerLakh))
    setAmount(String(lastSale.amountPkr))
  }
  const createCustomer = () => {
    if (!nc.name.trim()) return
    const c = addCustomer(nc.name.trim(), nc.chametId.trim(), nc.phone.trim())
    setCustomer(c); setShowNew(false); setNc({ name: '', chametId: '', phone: '' })
  }
  const save = () => {
    if (!customer || !dNum || !aNum) return
    const paid = pay === 'full' ? aNum : pay === 'unpaid' ? 0 : Math.min(num(received), aNum)
    addSale(customer.id, date, dNum, rNum || Math.round(aNum * 100000 / dNum), aNum, paid)
    setSaved(`✅ Sale save ho gayi: ${fmt(dNum)} diamonds, ${pkr(aNum)} — ${customer.name}`)
    setDiamonds(''); setAmount(''); setReceived(''); setPay('full')
    setTimeout(() => { setSaved(''); onDone() }, 1400)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-teal-50 dark:bg-slate-800 border border-teal-100 dark:border-slate-700 rounded-2xl px-4 py-3">
        <span className="font-bold text-teal-800 dark:text-teal-300">💎 Available: {fmt(stock)}</span>
        <span className="text-sm font-semibold text-slate-500">Default: {pkr(db.settings.defaultRatePerLakh)}/Lakh</span>
      </div>
      {saved && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold rounded-2xl p-4">{saved}</div>}

      <Card>
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100">1. Customer</h2>
          <button onClick={() => setShowNew(!showNew)} className="text-teal-700 dark:text-teal-300 font-bold">+ New Customer</button>
        </div>
        {customer ? (
          <div className="bg-teal-50 dark:bg-slate-700/60 rounded-2xl p-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-lg text-slate-800 dark:text-slate-100">{customer.name}</span>
              <TagBadge tag={customerTag(db, customer.id)} />
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {customer.chametId && <>Chamet ID: {customer.chametId} </>}{customer.phone && <>· {customer.phone}</>}
              {pending > 0 && <span className="text-rose-600 font-bold"> · Udhaar {pkr(pending)}</span>}
            </div>
            <div className="flex gap-2 mt-3">
              {lastSale && <SoftBtn onClick={repeatLast} className="flex-1">↻ Repeat last order ({fmt(lastSale.diamonds)})</SoftBtn>}
              <SoftBtn onClick={() => setCustomer(null)}>Change</SoftBtn>
            </div>
          </div>
        ) : (
          <>
            <TextInput placeholder="🔍 Naam, Chamet ID ya phone likho…" value={query} onChange={e => setQuery(e.target.value)} />
            <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-700">
              {results.map(c => (
                <button key={c.id} onClick={() => setCustomer(c)} className="w-full flex items-center gap-3 py-3 text-left">
                  <div className="w-11 h-11 rounded-full bg-teal-100 dark:bg-slate-700 flex items-center justify-center font-extrabold text-teal-700 dark:text-teal-300">{c.name.slice(0, 1).toUpperCase()}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">{c.name} <TagBadge tag={customerTag(db, c.id)} /></div>
                    <div className="text-sm text-slate-500 truncate">{c.chametId} {c.phone}</div>
                  </div>
                  {customerPending(db, c.id) > 0 && <span className="text-rose-600 font-bold text-sm">{pkr(customerPending(db, c.id))}</span>}
                </button>
              ))}
              {results.length === 0 && <p className="py-3 text-slate-500">Koi customer nahi mila. Upar “New Customer” se bana lo.</p>}
            </div>
          </>
        )}
        {showNew && (
          <div className="mt-4 space-y-3 bg-slate-50 dark:bg-slate-900 rounded-2xl p-4">
            <div><Label>Naam *</Label><TextInput value={nc.name} onChange={e => setNc({ ...nc, name: e.target.value })} placeholder="Customer ka naam" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Chamet ID</Label><NumInput value={nc.chametId} onChange={e => setNc({ ...nc, chametId: e.target.value })} placeholder="14400527" /></div>
              <div><Label>Phone</Label><NumInput value={nc.phone} onChange={e => setNc({ ...nc, phone: e.target.value })} placeholder="03xx…" /></div>
            </div>
            <PrimaryBtn onClick={createCustomer} disabled={!nc.name.trim()} className="w-full">Customer Banao</PrimaryBtn>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100">2. Package & Price</h2>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            className="h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200" />
        </div>
        <div className="grid grid-cols-3 gap-2 mb-4">
          {PACKAGES.map(p => {
            const amt = Math.round(p.diamonds * (rNum || db.settings.defaultRatePerLakh) / 100000)
            const active = dNum === p.diamonds
            return (
              <button key={p.label} onClick={() => setFromDiamonds(String(p.diamonds))}
                className={`py-3 rounded-2xl border-2 font-bold ${active ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                {p.label}<div className={`text-xs font-semibold ${active ? 'text-teal-50' : 'text-slate-400'}`}>{pkr(amt)}</div>
              </button>
            )
          })}
        </div>
        <div className="space-y-3">
          <div><Label>Diamonds</Label><NumInput value={diamonds} onChange={e => setFromDiamonds(e.target.value)} placeholder="e.g. 54000" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Rate / Lakh (Rs)</Label><NumInput value={rate} onChange={e => setFromRate(e.target.value)} /></div>
            <div><Label>Amount (Rs)</Label><NumInput value={amount} onChange={e => setFromAmount(e.target.value)} placeholder="0" /></div>
          </div>
          {dNum > stock && <p className="text-amber-700 dark:text-amber-400 font-semibold">⚠️ Stock sirf {fmt(stock)} hai, sale is se zyada hai.</p>}
        </div>
      </Card>

      <Card>
        <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-3">3. Payment</h2>
        <div className="grid grid-cols-3 gap-2">
          {([['full', '✅ Full Paid'], ['partial', '◐ Partial'], ['unpaid', '📒 Udhaar']] as [PayStatus, string][]).map(([v, label]) => (
            <button key={v} onClick={() => setPay(v)}
              className={`h-14 rounded-2xl border-2 font-bold ${pay === v ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>{label}</button>
          ))}
        </div>
        {pay === 'partial' && (
          <div className="mt-3"><Label>Kitne mile? (Rs)</Label>
            <NumInput value={received} onChange={e => setReceived(e.target.value)} placeholder="0" />
            {aNum > 0 && <p className="mt-1 text-rose-600 font-semibold">Baqi udhaar: {pkr(Math.max(0, aNum - num(received)))}</p>}
          </div>
        )}
        <PrimaryBtn onClick={save} disabled={!customer || !dNum || !aNum} className="w-full mt-4">
          Save Sale {aNum ? `· ${pkr(aNum)}` : ''}
        </PrimaryBtn>
        {!customer && <p className="text-center text-slate-500 mt-2 text-sm">Pehle customer choose karo</p>}
      </Card>
    </div>
  )
}
