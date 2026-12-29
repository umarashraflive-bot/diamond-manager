/**
 * Customers screen: searchable list with tags, plus a customer detail view
 * (totals, Chamet IDs card, sale history with receipt cards, payment history).
 * Edit/Delete actions, sale edit and payment delete only appear in Admin Mode.
 */
import { useMemo, useState } from 'react'
import { useStore, customerTag, customerSales, customerPending, customerIds, primaryChametId, chametIdOwner } from '../lib/store'
import { fmt, pkr, niceDate, waLink, num, cleanChametId, isValidChametId, isValidPhone, isValidDate, isFutureDate } from '../lib/utils'
import { Card, Label, NumInput, TextInput, SearchInput, PhoneInput, PrimaryBtn, SoftBtn, Empty, TagBadge, confirmDelete, Stat } from '../components/ui'
import { Icon } from '../components/icons'
import ReceiptCard from '../components/ReceiptCard'
import { ReceiptData } from '../lib/receipt'
import { Customer, Sale } from '../lib/types'

export default function Customers({ onSale }: { onSale: (c: Customer) => void }) {
  const { db, addCustomer, updateCustomer, deleteCustomer, addCustomerId, deleteCustomerId, setPrimaryCustomerId, deleteSale, updateSale, deletePayment, admin } = useStore()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'All' | 'VIP' | 'Regular' | 'New' | 'Rare'>('All')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ name: '', chametId: '', phone: '' })
  const [editing, setEditing] = useState(false)
  // Sale edit form (only opens in Admin Mode)
  const [editSaleId, setEditSaleId] = useState<string | null>(null)
  const [sf, setSf] = useState({ date: '', diamonds: '', rate: '', amount: '', paid: '', dueDate: '', chametId: '' })
  const [newId, setNewId] = useState('')
  const [idMsg, setIdMsg] = useState('')
  const [idErr, setIdErr] = useState(false)
  const [formErr, setFormErr] = useState('')
  const [editErr, setEditErr] = useState('')
  // For regenerating the receipt card of an older sale.
  const [receipt, setReceipt] = useState<ReceiptData | null>(null)
  const openSaleEdit = (s: Sale) => {
    setEditSaleId(editSaleId === s.id ? null : s.id)
    setSf({
      date: s.date, diamonds: String(s.diamonds), rate: String(Math.round(s.ratePerLakh)),
      amount: String(Math.round(s.amountPkr)), paid: String(Math.round(s.paidPkr)), dueDate: s.dueDate || '',
      chametId: s.chametId || '',
    })
  }
  // Editing diamonds/rate recalculates amount; a fully paid sale keeps paid in step with amount.
  const sfCalc = (patch: Partial<typeof sf>) => setSf(prev => {
    const next = { ...prev, ...patch }
    const wasFull = num(prev.paid) >= num(prev.amount) && num(prev.amount) > 0
    if (patch.diamonds !== undefined || patch.rate !== undefined) {
      next.amount = String(Math.round(num(next.diamonds) * num(next.rate) / 100000))
      if (wasFull) next.paid = next.amount
    }
    if (patch.amount !== undefined && num(next.diamonds) > 0) {
      next.rate = String(Math.round(num(next.amount) * 100000 / num(next.diamonds)))
      if (wasFull) next.paid = next.amount
    }
    return next
  })

  /** Shared checks for a new/edited customer; returns an error message or ''. */
  const customerFormError = (name: string, chametId: string, phone: string, selfId?: string): string => {
    if (!name.trim()) return 'Naam lazmi hai.'
    if (!isValidChametId(chametId)) return 'Chamet ID sirf digits mein honi chahiye (4-15 digit).'
    if (!isValidPhone(phone)) return 'Phone number theek nahi lag raha, dobara check karo.'
    const owner = chametIdOwner(db, chametId, selfId)
    if (owner && !window.confirm(`Ye Chamet ID (${cleanChametId(chametId)}) pehle se ${owner.name} ke record mein hai.\n\nPhir bhi aage barhoon?`))
      return 'Band kar diya — ID doosre customer ki hai.'
    return ''
  }

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return db.customers
      .filter(c => !q || c.name.toLowerCase().includes(q) || customerIds(c).some(id => id.includes(q)) || c.phone.includes(q))
      .filter(c => filter === 'All' || customerTag(db, c.id) === filter)
      .sort((a, b) => customerPending(db, b.id) - customerPending(db, a.id))
  }, [query, filter, db])

  const selected = db.customers.find(c => c.id === selectedId) || null

  if (selected) {
    const sales = customerSales(db, selected.id)
    const totalD = sales.reduce((a, s) => a + s.diamonds, 0)
    const totalSpent = sales.reduce((a, s) => a + s.amountPkr, 0)
    const profit = sales.reduce((a, s) => a + (s.amountPkr - s.fifoCost), 0)
    const pending = customerPending(db, selected.id)
    const payments = db.payments.filter(p => p.customerId === selected.id).sort((a, b) => b.createdAt - a.createdAt)
    return (
      <div className="space-y-4">
        <button onClick={() => { setSelectedId(null); setEditing(false) }} className="font-bold text-accent-700 dark:text-accent-300 inline-flex items-center gap-1.5"><Icon name="arrowLeft" size={17} />Customers</button>
        <Card>
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-accent-100 dark:bg-slate-700 flex items-center justify-center text-2xl font-extrabold text-accent-700 dark:text-accent-300">{selected.name.slice(0, 1).toUpperCase()}</div>
            <div className="flex-1 min-w-0">
              <div className="font-extrabold text-xl text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap">{selected.name} <TagBadge tag={customerTag(db, selected.id)} /></div>
              <div className="text-slate-500 text-sm">{customerIds(selected).length > 0 && <>Chamet ID: {primaryChametId(selected)}{customerIds(selected).length > 1 ? ` (+${customerIds(selected).length - 1} aur)` : ''} </>}{selected.phone}</div>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={() => onSale(selected)} className="flex-1 h-12 rounded-2xl bg-accent-600 text-white font-bold">+ New Sale</button>
            {selected.phone && <a href={waLink(selected.phone, `Assalam o Alaikum ${selected.name} bhai!`)} target="_blank" rel="noreferrer" className="h-12 px-4 rounded-2xl bg-emerald-50 dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1.5"><Icon name="whatsapp" size={19} />WhatsApp</a>}
            {admin && <SoftBtn onClick={() => { setForm({ name: selected.name, chametId: '', phone: selected.phone }); setEditing(!editing) }}><Icon name="pencil" size={15} />Edit</SoftBtn>}
          </div>
          {admin && editing && (
            <div className="mt-4 space-y-3 bg-slate-50 dark:bg-slate-900 rounded-2xl p-4">
              <div><Label>Naam</Label><TextInput value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Phone (WhatsApp)</Label><PhoneInput value={form.phone} onChange={v => setForm({ ...form, phone: v })} /></div>
              <p className="text-sm text-slate-500">Chamet IDs neeche wale "Chamet IDs" hisse se add/delete hoti hain.</p>
              {editErr && <p className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5"><Icon name="alertCircle" size={16} />{editErr}</p>}
              <PrimaryBtn className="w-full" onClick={() => {
                const e = customerFormError(form.name, '', form.phone, selected.id)
                if (e) { setEditErr(e); return }
                setEditErr(''); updateCustomer(selected.id, form.name.trim(), form.phone.trim()); setEditing(false)
              }}>Save</PrimaryBtn>
              <button onClick={() => {
                if (sales.length > 0 || payments.length > 0) {
                  setEditErr(`Ye customer delete nahi ho sakta — is ki ${sales.length} sales aur ${payments.length} payments record mein hain. Pehle woh sales Admin Mode mein delete karo, phir customer delete hoga.`)
                  return
                }
                if (confirmDelete(selected.name) && deleteCustomer(selected.id)) setSelectedId(null)
              }} className="w-full h-11 rounded-xl text-rose-600 font-bold">Delete Customer</button>
            </div>
          )}
        </Card>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Total Diamonds" value={fmt(totalD)} sub={`${sales.length} orders`} />
          <Stat label="Total Spent" value={pkr(totalSpent)} />
          <Stat label="Profit (is customer se)" value={pkr(profit)} accent="text-emerald-600 dark:text-emerald-400" />
          <Stat label="Udhaar Baqi" value={pkr(pending)} accent={pending > 0 ? 'text-rose-600 dark:text-rose-400' : undefined} />
        </div>
        <Card>
          <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-1">Chamet IDs</h2>
          <p className="text-sm text-slate-500 mb-3">Sale screen par Default wali ID pehle select aati hai. Nayi ID sale ke waqt bhi khud save ho jati hai.</p>
          {customerIds(selected).length === 0
            ? <p className="text-slate-500 py-1">Abhi koi ID save nahi hai.</p>
            : customerIds(selected).map((id, i) => (
              <div key={id} className="flex items-center gap-2 py-2.5 border-b border-slate-100 dark:border-slate-700 last:border-0">
                <span className="font-bold text-slate-800 dark:text-slate-100 flex-1 min-w-0 truncate">{id}</span>
                {i === 0
                  ? <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-accent-100 dark:bg-slate-700 text-accent-700 dark:text-accent-300">Default</span>
                  : <button onClick={() => setPrimaryCustomerId(selected.id, id)} className="text-accent-700 dark:text-accent-300 text-sm font-bold">Default banao</button>}
                {admin && <button onClick={() => confirmDelete(`ye Chamet ID (${id})`) && deleteCustomerId(selected.id, id)}
                  aria-label="Chamet ID delete karo" className="text-rose-500 text-sm font-semibold inline-flex items-center gap-1"><Icon name="trash" size={13} />Delete</button>}
              </div>
            ))}
          <div className="flex gap-2 mt-3">
            <NumInput value={newId} onChange={e => setNewId(e.target.value)} placeholder="Nayi Chamet ID likho" aria-label="Nayi Chamet ID" className="flex-1 min-w-0" />
            <button disabled={!newId.trim()} onClick={() => {
              const v = cleanChametId(newId)
              const show = (m: string, err = false) => { setIdMsg(m); setIdErr(err); setTimeout(() => setIdMsg(''), 3500) }
              if (!isValidChametId(newId)) { show('Chamet ID sirf digits mein honi chahiye (4-15 digit).', true); return }
              if (customerIds(selected).includes(v)) { show('Ye ID pehle se save hai.', true); return }
              const owner = chametIdOwner(db, v, selected.id)
              if (owner && !window.confirm(`Ye Chamet ID (${v}) pehle se ${owner.name} ke record mein hai.\n\nPhir bhi ${selected.name} ke record mein add karoon?`)) return
              addCustomerId(selected.id, v); show(`ID ${v} save ho gayi.`)
              setNewId('')
            }} className="h-14 px-5 shrink-0 rounded-2xl bg-accent-600 disabled:opacity-40 text-white font-bold">Add</button>
          </div>
          {idMsg && <p className={`text-sm font-semibold mt-2 ${idErr ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{idMsg}</p>}
          {!admin && customerIds(selected).length > 0 && <p className="text-xs text-slate-400 mt-2">ID delete karna Admin Mode mein hota hai (Settings se on karo).</p>}
        </Card>
        <Card>
          <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-2">Sale History</h2>
          {sales.length === 0 ? <Empty icon={<Icon name="receipt" size={48} />} title="Koi sale nahi" sub="New Sale se pehli sale likho." /> :
            sales.map(s => (
              <div key={s.id} className="py-3 border-b border-slate-100 dark:border-slate-700 last:border-0">
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{fmt(s.diamonds)} diamonds · {pkr(s.amountPkr)}</div>
                    <div className="text-sm text-slate-500">{niceDate(s.date)} · Rate {pkr(s.ratePerLakh)}/lakh · Profit {pkr(s.amountPkr - s.fifoCost)}{s.costWarning ? ' (cost nahi mila — is date se pehle stock nahi tha)' : ''}{s.dueDate && s.paidPkr < s.amountPkr ? ` · Wapsi ${niceDate(s.dueDate)}` : ''}</div>
                    {(s.chametId || primaryChametId(selected)) && <div className="text-sm text-slate-500">Chamet ID: <span className="font-semibold text-slate-600 dark:text-slate-300">{s.chametId || primaryChametId(selected)}</span>{!s.chametId ? ' (default)' : ''}</div>}
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-bold text-sm ${s.paidPkr >= s.amountPkr ? 'text-emerald-600' : 'text-rose-600'}`}>{s.paidPkr >= s.amountPkr ? <span className="inline-flex items-center gap-1">Paid<Icon name="check" size={13} /></span> : `Udhaar ${pkr(s.amountPkr - s.paidPkr)}`}</div>
                    <button onClick={() => setReceipt({
                      saleId: s.id,
                      shopName: db.settings.shopName,
                      customerName: selected.name,
                      chametId: s.chametId || primaryChametId(selected),
                      diamonds: s.diamonds, amountPkr: s.amountPkr, paidPkr: s.paidPkr,
                      date: s.date, dueDate: s.paidPkr < s.amountPkr ? s.dueDate : undefined,
                    })} className="text-accent-700 dark:text-accent-300 text-sm font-semibold inline-flex items-center gap-1 mt-0.5">
                      <Icon name="receipt" size={13} />Recharge Receipt
                    </button>
                    {admin && (
                      <div className="flex gap-3 justify-end mt-0.5">
                        <button onClick={() => openSaleEdit(s)} className="text-accent-700 dark:text-accent-300 text-sm font-semibold inline-flex items-center gap-1"><Icon name="pencil" size={13} />Edit</button>
                        <button onClick={() => confirmDelete('ye sale') && deleteSale(s.id)} className="text-rose-500 text-sm font-semibold inline-flex items-center gap-1"><Icon name="trash" size={13} />Delete</button>
                      </div>
                    )}
                  </div>
                </div>
                {admin && editSaleId === s.id && (
                  <div className="mt-3 space-y-3 bg-slate-50 dark:bg-slate-900 rounded-2xl p-4">
                    <div className="font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2"><Icon name="pencil" size={16} className="text-accent-600 dark:text-accent-300" />Sale Edit Karo</div>
                    <div><Label>Chamet ID (recharge isi par hua tha)</Label>
                      <div className="flex gap-2">
                        {customerIds(selected).length > 0 && (
                          <select value={customerIds(selected).includes(sf.chametId.trim()) ? sf.chametId.trim() : '__new'} aria-label="Saved Chamet IDs"
                            onChange={e => setSf({ ...sf, chametId: e.target.value === '__new' ? '' : e.target.value })}
                            className="h-14 shrink-0 max-w-[46%] px-3 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-accent-500">
                            {customerIds(selected).map((id, i) => <option key={id} value={id}>{id}{i === 0 ? ' (Default)' : ''}</option>)}
                            <option value="__new">+ Nayi ID…</option>
                          </select>
                        )}
                        <NumInput value={sf.chametId} onChange={e => setSf({ ...sf, chametId: e.target.value })} placeholder="Chamet ID" aria-label="Chamet ID" className="flex-1 min-w-0" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>Diamonds</Label><NumInput value={sf.diamonds} onChange={e => sfCalc({ diamonds: e.target.value })} /></div>
                      <div><Label>Rate (Rs/lakh)</Label><NumInput value={sf.rate} onChange={e => sfCalc({ rate: e.target.value })} /></div>
                      <div><Label>Amount (Rs)</Label><NumInput value={sf.amount} onChange={e => sfCalc({ amount: e.target.value })} /></div>
                      <div><Label>Date</Label>
                        <input type="date" value={sf.date} onChange={e => setSf({ ...sf, date: e.target.value })}
                          className="w-full h-14 px-3 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200" /></div>
                    </div>
                    <div>
                      <Label>Payment</Label>
                      <div className="grid grid-cols-3 gap-2">
                        {([['Full Paid', sf.amount], ['Partial', sf.paid], ['Udhaar', '0']] as const).map(([label, val]) => {
                          const active = label === 'Full Paid' ? num(sf.paid) >= num(sf.amount) && num(sf.amount) > 0
                            : label === 'Udhaar' ? num(sf.paid) === 0
                            : num(sf.paid) > 0 && num(sf.paid) < num(sf.amount)
                          return (
                            <button key={label} onClick={() => setSf({ ...sf, paid: val })}
                              className={`h-12 rounded-2xl font-bold ${active ? 'bg-accent-600 text-white' : 'bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>{label}</button>
                          )
                        })}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>Received (Rs)</Label><NumInput value={sf.paid} onChange={e => setSf({ ...sf, paid: e.target.value })} /></div>
                      {num(sf.paid) < num(sf.amount) && (
                        <div><Label>Wapsi ki date</Label>
                          <input type="date" value={sf.dueDate} onChange={e => setSf({ ...sf, dueDate: e.target.value })}
                            className="w-full h-14 px-3 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200" /></div>
                      )}
                    </div>
                    {num(sf.paid) < num(sf.amount) && (
                      <div className="text-sm font-semibold text-rose-600 dark:text-rose-400">Udhaar baqi: {pkr(Math.max(0, num(sf.amount) - num(sf.paid)))}{sf.dueDate ? ` · Wapsi ${niceDate(sf.dueDate)}` : ''}</div>
                    )}
                    {editErr && <p className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5"><Icon name="alertCircle" size={16} />{editErr}</p>}
                    <p className="text-sm text-slate-500">Save karne par stock, FIFO profit aur udhaar khud recalculate ho jayega.</p>
                    <div className="flex gap-2">
                      <PrimaryBtn className="flex-1"
                        onClick={() => {
                          const fail = (m: string) => setEditErr(m)
                          if (!Number.isInteger(num(sf.diamonds)) || num(sf.diamonds) <= 0) return fail('Diamonds poora number aur 0 se zyada hona chahiye.')
                          if (!(num(sf.amount) > 0)) return fail('Amount 0 se zyada hona chahiye.')
                          if (!(num(sf.rate) > 0)) return fail('Rate 0 se zyada hona chahiye.')
                          if (!isValidDate(sf.date)) return fail('Date lazmi hai.')
                          if (isFutureDate(sf.date)) return fail('Sale ki date aaj se aage ki hai, date theek karo.')
                          if (num(sf.paid) < 0 || num(sf.paid) > num(sf.amount)) return fail('Received amount 0 aur total amount ke darmiyan hona chahiye.')
                          if (!isValidChametId(sf.chametId)) return fail('Chamet ID sirf digits mein honi chahiye (4-15 digit).')
                          const owner = chametIdOwner(db, sf.chametId, selected.id)
                          if (owner && !window.confirm(`Ye Chamet ID (${cleanChametId(sf.chametId)}) ${owner.name} ke record mein bhi hai.\n\nPhir bhi save karoon?`)) return
                          setEditErr('')
                          updateSale(s.id, {
                            date: sf.date, diamonds: num(sf.diamonds), ratePerLakh: num(sf.rate),
                            amountPkr: num(sf.amount), paidPkr: num(sf.paid),
                            dueDate: sf.dueDate || undefined, chametId: cleanChametId(sf.chametId) || undefined,
                          })
                          setEditSaleId(null)
                        }}>Save Karo</PrimaryBtn>
                      <SoftBtn onClick={() => setEditSaleId(null)} className="!h-14 px-5">Cancel</SoftBtn>
                    </div>
                  </div>
                )}
              </div>
            ))}
          {payments.length > 0 && <>
            <h3 className="font-extrabold text-slate-800 dark:text-slate-100 mt-4 mb-1">Payments</h3>
            {payments.map(p => (
              <div key={p.id} className="flex items-center gap-3 py-1.5 text-slate-600 dark:text-slate-300">
                <span className="flex-1">{niceDate(p.date)}</span>
                <span className="font-bold text-emerald-600">+{pkr(p.amountPkr)}</span>
                {admin && <button onClick={() => confirmDelete(`ye payment (${pkr(p.amountPkr)})`) && deletePayment(p.id)}
                  aria-label="Payment delete karo" className="text-rose-500 text-sm font-semibold inline-flex items-center gap-1"><Icon name="trash" size={13} />Delete</button>}
              </div>
            ))}
          </>}
        </Card>
        {receipt && <ReceiptCard data={receipt} onClose={() => setReceipt(null)} />}
      </div>
    )
  }

  const counts = { All: db.customers.length, VIP: 0, Regular: 0, New: 0, Rare: 0 }
  for (const c of db.customers) { const t = customerTag(db, c.id); if (t) counts[t]++ }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <SearchInput placeholder="Naam, Chamet ID ya phone…" value={query} onChange={e => setQuery(e.target.value)} className="flex-1" />
        <button onClick={() => setShowAdd(!showAdd)} aria-label="Customer add karo" className="h-14 w-14 shrink-0 rounded-2xl bg-accent-600 text-white flex items-center justify-center"><Icon name="plus" size={24} /></button>
      </div>
      {showAdd && (
        <Card>
          <div className="space-y-3">
            <div><Label>Naam *</Label><TextInput value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Customer ka naam" /></div>
            <div><Label>Chamet ID</Label><NumInput value={form.chametId} onChange={e => setForm({ ...form, chametId: e.target.value })} placeholder="e.g. 12345678" /></div>
            <div><Label>Phone (WhatsApp)</Label><PhoneInput value={form.phone} onChange={v => setForm({ ...form, phone: v })} /></div>
            {formErr && <p className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5"><Icon name="alertCircle" size={16} />{formErr}</p>}
            <PrimaryBtn className="w-full" disabled={!form.name.trim()} onClick={() => {
              const e = customerFormError(form.name, form.chametId, form.phone)
              if (e) { setFormErr(e); return }
              setFormErr('')
              addCustomer(form.name.trim(), cleanChametId(form.chametId), form.phone.trim())
              setForm({ name: '', chametId: '', phone: '' }); setShowAdd(false)
            }}>Customer Banao</PrimaryBtn>
          </div>
        </Card>
      )}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(['All', 'VIP', 'Regular', 'New', 'Rare'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`h-11 px-4 rounded-full font-bold whitespace-nowrap ${filter === f ? 'bg-accent-600 text-white' : 'bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
            {f} ({counts[f]})
          </button>
        ))}
      </div>
      {list.length === 0 ? <Card><Empty icon={<Icon name="users" size={48} />} title="Koi customer nahi" sub="+ button se customer banao, ya Sale screen se." /></Card> :
        list.map(c => {
          const sales = customerSales(db, c.id)
          const pending = customerPending(db, c.id)
          return (
            <button key={c.id} onClick={() => setSelectedId(c.id)} className="w-full text-left">
              <Card className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-accent-100 dark:bg-slate-700 flex items-center justify-center font-extrabold text-accent-700 dark:text-accent-300">{c.name.slice(0, 1).toUpperCase()}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2 truncate">{c.name} <TagBadge tag={customerTag(db, c.id)} /></div>
                  <div className="text-sm text-slate-500 truncate">{sales.length} orders · {fmt(sales.reduce((a, s) => a + s.diamonds, 0))} diamonds</div>
                </div>
                {pending > 0
                  ? <div className="text-right"><div className="font-extrabold text-rose-600">{pkr(pending)}</div><div className="text-xs text-slate-400 font-semibold">udhaar</div></div>
                  : <span className="text-slate-300 dark:text-slate-600"><Icon name="chevronRight" size={20} /></span>}
              </Card>
            </button>
          )
        })}
    </div>
  )
}
