import { useMemo, useState } from 'react'
import { useStore, customerTag, customerSales, customerPending } from '../lib/store'
import { fmt, pkr, niceDate, waLink } from '../lib/utils'
import { Card, Label, NumInput, TextInput, PrimaryBtn, SoftBtn, Empty, TagBadge, confirmDelete, Stat } from '../components/ui'
import { Customer } from '../lib/types'

export default function Customers({ onSale }: { onSale: (c: Customer) => void }) {
  const { db, addCustomer, updateCustomer, deleteCustomer, deleteSale } = useStore()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'All' | 'VIP' | 'Regular' | 'New'>('All')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ name: '', chametId: '', phone: '' })
  const [editing, setEditing] = useState(false)

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return db.customers
      .filter(c => !q || c.name.toLowerCase().includes(q) || c.chametId.includes(q) || c.phone.includes(q))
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
        <button onClick={() => { setSelectedId(null); setEditing(false) }} className="font-bold text-teal-700 dark:text-teal-300">← Customers</button>
        <Card>
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-teal-100 dark:bg-slate-700 flex items-center justify-center text-2xl font-extrabold text-teal-700 dark:text-teal-300">{selected.name.slice(0, 1).toUpperCase()}</div>
            <div className="flex-1 min-w-0">
              <div className="font-extrabold text-xl text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap">{selected.name} <TagBadge tag={customerTag(db, selected.id)} /></div>
              <div className="text-slate-500 text-sm">{selected.chametId && <>Chamet ID: {selected.chametId} </>}{selected.phone}</div>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={() => onSale(selected)} className="flex-1 h-12 rounded-2xl bg-teal-600 text-white font-bold">+ New Sale</button>
            {selected.phone && <a href={waLink(selected.phone, `Assalam o Alaikum ${selected.name} bhai!`)} target="_blank" rel="noreferrer" className="h-12 px-4 rounded-2xl bg-emerald-50 dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 font-bold flex items-center">WhatsApp</a>}
            <SoftBtn onClick={() => { setForm({ name: selected.name, chametId: selected.chametId, phone: selected.phone }); setEditing(!editing) }}>Edit</SoftBtn>
          </div>
          {editing && (
            <div className="mt-4 space-y-3 bg-slate-50 dark:bg-slate-900 rounded-2xl p-4">
              <div><Label>Naam</Label><TextInput value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Chamet ID</Label><NumInput value={form.chametId} onChange={e => setForm({ ...form, chametId: e.target.value })} /></div>
                <div><Label>Phone</Label><NumInput value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
              </div>
              <PrimaryBtn className="w-full" onClick={() => { updateCustomer(selected.id, form.name.trim(), form.chametId.trim(), form.phone.trim()); setEditing(false) }}>Save</PrimaryBtn>
              <button onClick={() => { if (confirmDelete(selected.name)) { deleteCustomer(selected.id); setSelectedId(null) } }} className="w-full h-11 rounded-xl text-rose-600 font-bold">Delete Customer</button>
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
          <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-2">Sale History</h2>
          {sales.length === 0 ? <Empty icon="🧾" title="Koi sale nahi" sub="New Sale se pehli sale likho." /> :
            sales.map(s => (
              <div key={s.id} className="flex items-center gap-3 py-3 border-b border-slate-100 dark:border-slate-700 last:border-0">
                <div className="flex-1">
                  <div className="font-bold text-slate-800 dark:text-slate-100">{fmt(s.diamonds)} diamonds · {pkr(s.amountPkr)}</div>
                  <div className="text-sm text-slate-500">{niceDate(s.date)} · Rate {pkr(s.ratePerLakh)}/lakh · Profit {pkr(s.amountPkr - s.fifoCost)}</div>
                </div>
                <div className="text-right">
                  <div className={`font-bold text-sm ${s.paidPkr >= s.amountPkr ? 'text-emerald-600' : 'text-rose-600'}`}>{s.paidPkr >= s.amountPkr ? 'Paid ✓' : `Udhaar ${pkr(s.amountPkr - s.paidPkr)}`}</div>
                  <button onClick={() => confirmDelete('ye sale') && deleteSale(s.id)} className="text-rose-500 text-sm font-semibold">Delete</button>
                </div>
              </div>
            ))}
          {payments.length > 0 && <>
            <h3 className="font-extrabold text-slate-800 dark:text-slate-100 mt-4 mb-1">Payments</h3>
            {payments.map(p => (
              <div key={p.id} className="flex justify-between py-1.5 text-slate-600 dark:text-slate-300">
                <span>{niceDate(p.date)}</span><span className="font-bold text-emerald-600">+{pkr(p.amountPkr)}</span>
              </div>
            ))}
          </>}
        </Card>
      </div>
    )
  }

  const counts = { All: db.customers.length, VIP: 0, Regular: 0, New: 0 }
  for (const c of db.customers) { const t = customerTag(db, c.id); if (t) counts[t]++ }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <TextInput placeholder="🔍 Naam, Chamet ID ya phone…" value={query} onChange={e => setQuery(e.target.value)} className="flex-1" />
        <button onClick={() => setShowAdd(!showAdd)} className="h-14 w-14 shrink-0 rounded-2xl bg-teal-600 text-white text-2xl font-bold">+</button>
      </div>
      {showAdd && (
        <Card>
          <div className="space-y-3">
            <div><Label>Naam *</Label><TextInput value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Customer ka naam" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Chamet ID</Label><NumInput value={form.chametId} onChange={e => setForm({ ...form, chametId: e.target.value })} /></div>
              <div><Label>Phone</Label><NumInput value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="03xx…" /></div>
            </div>
            <PrimaryBtn className="w-full" disabled={!form.name.trim()} onClick={() => { addCustomer(form.name.trim(), form.chametId.trim(), form.phone.trim()); setForm({ name: '', chametId: '', phone: '' }); setShowAdd(false) }}>Customer Banao</PrimaryBtn>
          </div>
        </Card>
      )}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(['All', 'VIP', 'Regular', 'New'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`h-11 px-4 rounded-full font-bold whitespace-nowrap ${filter === f ? 'bg-teal-600 text-white' : 'bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
            {f} ({counts[f]})
          </button>
        ))}
      </div>
      {list.length === 0 ? <Card><Empty icon="👥" title="Koi customer nahi" sub="+ button se customer banao, ya Sale screen se." /></Card> :
        list.map(c => {
          const sales = customerSales(db, c.id)
          const pending = customerPending(db, c.id)
          return (
            <button key={c.id} onClick={() => setSelectedId(c.id)} className="w-full text-left">
              <Card className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-teal-100 dark:bg-slate-700 flex items-center justify-center font-extrabold text-teal-700 dark:text-teal-300">{c.name.slice(0, 1).toUpperCase()}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2 truncate">{c.name} <TagBadge tag={customerTag(db, c.id)} /></div>
                  <div className="text-sm text-slate-500 truncate">{sales.length} orders · {fmt(sales.reduce((a, s) => a + s.diamonds, 0))} diamonds</div>
                </div>
                {pending > 0
                  ? <div className="text-right"><div className="font-extrabold text-rose-600">{pkr(pending)}</div><div className="text-xs text-slate-400 font-semibold">udhaar</div></div>
                  : <span className="text-slate-300 text-xl">›</span>}
              </Card>
            </button>
          )
        })}
    </div>
  )
}
