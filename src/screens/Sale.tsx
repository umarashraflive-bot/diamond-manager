/**
 * New Sale screen, the main screen of the app: pick or create a customer,
 * choose which of their Chamet IDs gets the recharge (a new ID typed here is
 * saved to the customer record on save), package chips or custom diamonds,
 * rate/amount auto-calculation, Full/Partial/Udhaar payment status and an
 * optional due date for udhaar. After saving, the receipt card preview opens.
 */
import { useMemo, useState } from 'react'
import { useStore, stockLeft, customerTag, customerSales, customerPending, customerIds, primaryChametId, chametIdOwner } from '../lib/store'
import { fmt, pkr, today, num, addDays, PACKAGES, cleanChametId, isValidChametId, isValidPhone, isValidDate, isFutureDate } from '../lib/utils'
import { Card, Label, NumInput, TextInput, SearchInput, PhoneInput, PrimaryBtn, SoftBtn, TagBadge } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import ReceiptCard from '../components/ReceiptCard'
import { ReceiptData } from '../lib/receipt'
import { Customer } from '../lib/types'

type PayStatus = 'full' | 'partial' | 'unpaid'

export default function Sale({ presetCustomer, onDone }: { presetCustomer?: Customer | null; onDone: () => void }) {
  const { db, addCustomer, addSale } = useStore()
  const [customer, setCustomer] = useState<Customer | null>(presetCustomer || null)
  // Which Chamet ID this sale recharges. Selecting a customer fills in their default ID.
  const [saleChametId, setSaleChametId] = useState(presetCustomer ? primaryChametId(presetCustomer) : '')
  const [query, setQuery] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [nc, setNc] = useState({ name: '', chametId: '', phone: '' })
  const [date, setDate] = useState(today())
  const [diamonds, setDiamonds] = useState('')
  const [rate, setRate] = useState(String(db.settings.defaultRatePerLakh))
  const [amount, setAmount] = useState('')
  const [pay, setPay] = useState<PayStatus>('full')
  const [received, setReceived] = useState('')
  const [dueDate, setDueDate] = useState(addDays(today(), 7))
  const [saved, setSaved] = useState('')
  const [err, setErr] = useState('')
  // Receipt card preview shown after a sale is saved (to send the customer).
  const [receipt, setReceipt] = useState<ReceiptData | null>(null)

  const stock = stockLeft(db)
  const allResults = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return db.customers
    return db.customers.filter(c => c.name.toLowerCase().includes(q) || customerIds(c).some(id => id.includes(q)) || c.phone.includes(q))
  }, [query, db.customers])
  const results = allResults.slice(0, 20)

  const dNum = num(diamonds), rNum = num(rate), aNum = num(amount)
  const lastSale = customer ? customerSales(db, customer.id)[0] : undefined
  const pending = customer ? customerPending(db, customer.id) : 0
  // Fresh customer record (so a newly saved ID shows up here too).
  const liveCustomer = customer ? db.customers.find(c => c.id === customer.id) || customer : null
  const savedIds = liveCustomer ? customerIds(liveCustomer) : []
  const typedId = cleanChametId(saleChametId)
  const isSavedId = !!typedId && savedIds.includes(typedId)
  const isNewId = !!typedId && !isSavedId
  const pickCustomer = (c: Customer | null) => {
    setCustomer(c)
    setSaleChametId(c ? primaryChametId(c) : '')
  }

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
    // Also select the previous sale's ID (default if that sale had none).
    setSaleChametId(lastSale.chametId || (liveCustomer ? primaryChametId(liveCustomer) : ''))
    // And its payment status, so a repeat udhaar sale stays udhaar.
    if (lastSale.paidPkr >= lastSale.amountPkr) { setPay('full'); setReceived('') }
    else if (lastSale.paidPkr <= 0) { setPay('unpaid'); setReceived(''); setDueDate(addDays(today(), 7)) }
    else { setPay('partial'); setReceived(String(Math.round(lastSale.paidPkr))); setDueDate(addDays(today(), 7)) }
  }
  const createCustomer = () => {
    if (!nc.name.trim()) return
    const id = cleanChametId(nc.chametId)
    if (!isValidChametId(nc.chametId)) { setErr('Chamet ID sirf digits mein honi chahiye (4-15 digit).'); return }
    if (!isValidPhone(nc.phone)) { setErr('Phone number theek nahi lag raha, dobara check karo.'); return }
    const owner = chametIdOwner(db, id)
    if (owner && !window.confirm(`Ye Chamet ID (${id}) pehle se ${owner.name} ke record mein hai.\n\nPhir bhi naya customer banaoon?`)) return
    setErr('')
    const c = addCustomer(nc.name.trim(), id, nc.phone.trim())
    pickCustomer(c); setShowNew(false); setNc({ name: '', chametId: '', phone: '' })
  }
  const save = () => {
    if (!customer) return
    const fail = (m: string) => setErr(m)
    if (!Number.isInteger(dNum) || dNum <= 0) return fail('Diamonds poora number aur 0 se zyada hona chahiye.')
    if (!(aNum > 0)) return fail('Amount 0 se zyada hona chahiye.')
    if (!(rNum > 0)) return fail('Rate 0 se zyada hona chahiye.')
    if (!isValidDate(date)) return fail('Sale ki date lazmi hai.')
    if (isFutureDate(date)) return fail('Sale ki date aaj se aage ki hai, date theek karo.')
    if (!isValidChametId(saleChametId)) return fail('Chamet ID sirf digits mein honi chahiye (4-15 digit).')
    if (pay === 'partial') {
      const r = num(received)
      if (!(r > 0)) return fail('Partial mein received amount likho, ya Udhaar choose karo.')
      if (r >= aNum) return fail('Received amount poora hai, Full Paid choose karo.')
    }
    if (pay !== 'full' && dueDate && (!isValidDate(dueDate) || dueDate < date))
      return fail('Wapsi ki date sale ki date se pehle nahi ho sakti.')
    const owner = chametIdOwner(db, typedId, customer.id)
    if (owner && !window.confirm(`Ye Chamet ID (${typedId}) ${owner.name} ke record mein bhi hai.\n\nRecharge isi ID par karoon?`)) return
    setErr('')
    const paid = pay === 'full' ? aNum : pay === 'unpaid' ? 0 : num(received)
    const sale = addSale(customer.id, date, dNum, rNum || Math.round(aNum * 100000 / dNum), aNum, paid, pay === 'full' ? undefined : dueDate || undefined, typedId || undefined)
    setSaved(`Sale save ho gayi: ${fmt(dNum)} diamonds, ${pkr(aNum)} — ${customer.name}${typedId ? ` (ID ${typedId})` : ''}${isNewId ? ' · Nayi Chamet ID customer ke record mein save ho gayi.' : ''}`)
    // The receipt card carries the Chamet ID that was actually recharged.
    setReceipt({
      saleId: sale.id,
      shopName: db.settings.shopName,
      customerName: customer.name,
      chametId: sale.chametId || typedId,
      diamonds: sale.diamonds, amountPkr: sale.amountPkr, paidPkr: sale.paidPkr,
      date: sale.date, dueDate: sale.dueDate,
    })
    setDiamonds(''); setAmount(''); setReceived(''); setPay('full'); setDueDate(addDays(today(), 7))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-accent-50 dark:bg-slate-800 border border-accent-100 dark:border-slate-700 rounded-2xl px-4 py-3">
        <span className="font-bold text-accent-800 dark:text-accent-300 flex items-center gap-1.5"><span style={{ fontSize: 17, lineHeight: 1 }} aria-hidden="true">💎</span>Available: {fmt(stock)}</span>
        <span className="text-sm font-semibold text-slate-500">Default: {pkr(db.settings.defaultRatePerLakh)}/Lakh</span>
      </div>
      {saved && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold rounded-2xl p-4">{saved}</div>}
      {err && <div className="bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-semibold rounded-2xl p-4 flex gap-2"><Icon name="alertCircle" size={20} className="shrink-0 mt-0.5" />{err}</div>}

      <Card>
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100">1. Customer</h2>
          <button onClick={() => setShowNew(!showNew)} className="text-accent-700 dark:text-accent-300 font-bold">+ New Customer</button>
        </div>
        {customer ? (
          <div className="bg-accent-50 dark:bg-slate-700/60 rounded-2xl p-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-lg text-slate-800 dark:text-slate-100">{customer.name}</span>
              <TagBadge tag={customerTag(db, customer.id)} />
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {savedIds.length > 0 && <>Chamet ID: {savedIds[0]}{savedIds.length > 1 ? ` (+${savedIds.length - 1} aur)` : ''} </>}{customer.phone && <>· {customer.phone}</>}
              {pending > 0 && <span className="text-rose-600 font-bold"> · Udhaar {pkr(pending)}</span>}
            </div>
            <div className="mt-3">
              <Label>Recharge kis Chamet ID par hoga?</Label>
              <NumInput value={saleChametId} onChange={e => setSaleChametId(e.target.value)} placeholder="Chamet ID likho / paste karo" aria-label="Chamet ID" className="w-full" />
              {savedIds.length > 0 && (
                <div className="flex gap-2 mt-2.5 flex-wrap" aria-label="Saved Chamet IDs">
                  {savedIds.map((id, i) => {
                    const active = typedId === id
                    return (
                      <button key={id} type="button" onClick={() => setSaleChametId(id)} aria-pressed={active}
                        className={`h-10 px-3.5 rounded-full font-bold text-sm inline-flex items-center gap-1.5 border-2 ${active ? 'bg-accent-600 border-accent-600 text-white' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
                        {active && <Icon name="check" size={14} />}{id}{i === 0 && <span className={`text-xs font-semibold ${active ? 'text-accent-50' : 'text-slate-400'}`}>Default</span>}
                      </button>
                    )
                  })}
                  <button type="button" onClick={() => setSaleChametId('')}
                    className={`h-10 px-3.5 rounded-full font-bold text-sm border-2 border-dashed ${isNewId ? 'bg-amber-50 dark:bg-slate-800 border-amber-400 text-amber-700 dark:text-amber-400' : 'bg-transparent border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400'}`}>
                    + Nayi ID
                  </button>
                </div>
              )}
              {isSavedId && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5 flex items-center gap-1"><Icon name="check" size={14} />Ye {customer.name} ki saved ID hai.</p>}
              {isNewId && <p className="text-sm font-semibold text-amber-700 dark:text-amber-400 mt-1.5">Nayi ID hai — sale save hote hi {customer.name} ke record mein add ho jayegi.</p>}
              {!typedId && savedIds.length === 0 && <p className="text-sm text-slate-500 mt-1.5">Is customer ki koi ID save nahi. ID likho ge to sale ke saath save ho jayegi.</p>}
            </div>
            <div className="flex gap-2 mt-3">
              {lastSale && <SoftBtn onClick={repeatLast} className="flex-1"><Icon name="repeat" size={16} />Repeat last order ({fmt(lastSale.diamonds)})</SoftBtn>}
              <SoftBtn onClick={() => pickCustomer(null)}>Change</SoftBtn>
            </div>
          </div>
        ) : (
          <>
            <SearchInput placeholder="Naam, Chamet ID ya phone likho…" value={query} onChange={e => setQuery(e.target.value)} />
            <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-700">
              {results.map(c => (
                <button key={c.id} onClick={() => pickCustomer(c)} className="w-full flex items-center gap-3 py-3 text-left">
                  <div className="w-11 h-11 rounded-full bg-accent-100 dark:bg-slate-700 flex items-center justify-center font-extrabold text-accent-700 dark:text-accent-300">{c.name.slice(0, 1).toUpperCase()}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">{c.name} <TagBadge tag={customerTag(db, c.id)} /></div>
                    <div className="text-sm text-slate-500 truncate">{customerIds(c).join(' · ')} {c.phone}</div>
                  </div>
                  {customerPending(db, c.id) > 0 && <span className="text-rose-600 font-bold text-sm">{pkr(customerPending(db, c.id))}</span>}
                </button>
              ))}
              {results.length === 0 && <p className="py-3 text-slate-500">Koi customer nahi mila. Upar “New Customer” se bana lo.</p>}
              {allResults.length > results.length && <p className="py-2 text-sm text-slate-400">Aur {allResults.length - results.length} customers hain — naam ya ID likh kar dhoondo.</p>}
            </div>
          </>
        )}
        {showNew && (
          <div className="mt-4 space-y-3 bg-slate-50 dark:bg-slate-900 rounded-2xl p-4">
            <div><Label>Naam *</Label><TextInput value={nc.name} onChange={e => setNc({ ...nc, name: e.target.value })} placeholder="Customer ka naam" /></div>
            <div><Label>Chamet ID</Label><NumInput value={nc.chametId} onChange={e => setNc({ ...nc, chametId: e.target.value })} placeholder="e.g. 12345678" /></div>
            <div><Label>Phone (WhatsApp)</Label><PhoneInput value={nc.phone} onChange={v => setNc({ ...nc, phone: v })} /></div>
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
                className={`py-3 rounded-2xl border-2 font-bold ${active ? 'bg-accent-600 border-accent-600 text-white' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                {p.label}<div className={`text-xs font-semibold ${active ? 'text-accent-50' : 'text-slate-400'}`}>{pkr(amt)}</div>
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
          {dNum > stock && <p className="text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-1.5"><Icon name="warning" size={16} />Stock sirf {fmt(stock)} hai, sale is se zyada hai.</p>}
        </div>
      </Card>

      <Card>
        <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-3">3. Payment</h2>
        <div className="grid grid-cols-3 gap-2">
          {([['full', 'checkCircle', 'Full Paid'], ['partial', 'half', 'Partial'], ['unpaid', 'ledger', 'Udhaar']] as [PayStatus, IconName, string][]).map(([v, icon, label]) => (
            <button key={v} onClick={() => setPay(v)}
              className={`h-14 rounded-2xl border-2 font-bold flex items-center justify-center gap-1.5 ${pay === v ? 'bg-accent-600 border-accent-600 text-white' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}><Icon name={icon} size={17} />{label}</button>
          ))}
        </div>
        {pay === 'partial' && (
          <div className="mt-3"><Label>Kitne mile? (Rs)</Label>
            <NumInput value={received} onChange={e => setReceived(e.target.value)} placeholder="0" />
            {aNum > 0 && <p className="mt-1 text-rose-600 font-semibold">Baqi udhaar: {pkr(Math.max(0, aNum - Math.max(0, num(received))))}</p>}
          </div>
        )}
        {pay !== 'full' && (
          <div className="mt-4 bg-rose-50 dark:bg-slate-900 border border-rose-100 dark:border-slate-700 rounded-2xl p-4">
            <Label><span className="inline-flex items-center gap-1.5"><Icon name="calendar" size={15} className="text-rose-500" />Wapsi ki date (customer kab wapas karega?)</span></Label>
            <div className="flex gap-2">
              <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)}
                className="flex-1 min-w-0 h-14 px-4 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-lg font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-accent-500" />
              {dueDate && <SoftBtn onClick={() => setDueDate('')} className="!h-14 shrink-0">Date nahi</SoftBtn>}
            </div>
            <div className="flex gap-2 mt-3 flex-wrap">
              {([['Kal', 1], ['3 din', 3], ['1 hafta', 7], ['15 din', 15], ['1 mahina', 30]] as [string, number][]).map(([label, n]) => (
                <button key={label} onClick={() => setDueDate(addDays(date || today(), n))}
                  className={`h-10 px-3.5 rounded-full font-bold text-sm ${dueDate === addDays(date || today(), n) ? 'bg-accent-600 text-white' : 'bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>{label}</button>
              ))}
            </div>
            <p className="text-sm text-slate-500 mt-2">Ye date Pending mein dikhegi, guzar jaye to laal Overdue nishan lagega aur WhatsApp reminder mein bhi zikr hoga.</p>
          </div>
        )}
        <PrimaryBtn onClick={save} disabled={!customer} className="w-full mt-4">
          Save Sale {aNum ? `· ${pkr(aNum)}` : ''}
        </PrimaryBtn>
        {!customer && <p className="text-center text-slate-500 mt-2 text-sm">Pehle customer choose karo</p>}
      </Card>
      {receipt && (
        <ReceiptCard data={receipt}
          onClose={() => setReceipt(null)}
          onDone={() => { setReceipt(null); setSaved(''); onDone() }} />
      )}
    </div>
  )
}
