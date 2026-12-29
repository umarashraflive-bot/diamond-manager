/**
 * Report screen: sales, FIFO cost and profit for today / 7 days / month /
 * all / custom range, day-by-day, batch-wise and top-client views, expenses
 * (subtracted from net profit) and CSV export.
 */
import { useMemo, useState } from 'react'
import { useStore, primaryChametId } from '../lib/store'
import { fmt, pkr, today, daysAgo, monthStart, niceDate, num, csvCell, isValidDate, isFutureDate } from '../lib/utils'
import { saveTextFile } from '../lib/files'
import { Card, Label, NumInput, TextInput, PrimaryBtn, Empty, Stat, confirmDelete } from '../components/ui'
import { Icon } from '../components/icons'

type Range = 'today' | '7d' | 'month' | 'all' | 'custom'

export default function Report() {
  const { db, addExpense, deleteExpense, admin } = useStore()
  const [range, setRange] = useState<Range>('month')
  const [from, setFrom] = useState(daysAgo(30))
  const [to, setTo] = useState(today())
  const [view, setView] = useState<'day' | 'batch' | 'clients'>('day')
  const [expAmt, setExpAmt] = useState('')
  const [expNote, setExpNote] = useState('')
  const [expDate, setExpDate] = useState(today())

  const [start, end] = range === 'today' ? [today(), today()]
    : range === '7d' ? [daysAgo(6), today()]
    : range === 'month' ? [monthStart(), today()]
    : range === 'custom' ? [from, to]
    : ['0000-01-01', '9999-12-31']

  const sales = useMemo(() => db.sales.filter(s => s.date >= start && s.date <= end), [db.sales, start, end])
  const expenses = db.expenses.filter(e => e.date >= start && e.date <= end)
  const diamonds = sales.reduce((a, s) => a + s.diamonds, 0)
  const salesTotal = sales.reduce((a, s) => a + s.amountPkr, 0)
  const cost = sales.reduce((a, s) => a + s.fifoCost, 0)
  const gross = salesTotal - cost
  const expTotal = expenses.reduce((a, e) => a + e.amountPkr, 0)
  const net = gross - expTotal
  const custName = (id: string) => db.customers.find(c => c.id === id)?.name || 'Customer'

  const byDay = useMemo(() => {
    const m = new Map<string, { d: number; amt: number; profit: number; orders: number }>()
    for (const s of sales) {
      const r = m.get(s.date) || { d: 0, amt: 0, profit: 0, orders: 0 }
      r.d += s.diamonds; r.amt += s.amountPkr; r.profit += s.amountPkr - s.fifoCost; r.orders++
      m.set(s.date, r)
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [sales])

  const byBatch = useMemo(() => {
    const m = new Map<string, { d: number; cost: number }>()
    for (const s of sales) for (const a of s.allocations) {
      const r = m.get(a.purchaseId) || { d: 0, cost: 0 }
      r.d += a.diamonds; r.cost += a.cost; m.set(a.purchaseId, r)
    }
    return [...m.entries()].map(([id, r]) => ({ p: db.purchases.find(x => x.id === id), ...r }))
  }, [sales, db.purchases])

  const topClients = useMemo(() => {
    const m = new Map<string, { d: number; amt: number; profit: number; orders: number }>()
    for (const s of sales) {
      const r = m.get(s.customerId) || { d: 0, amt: 0, profit: 0, orders: 0 }
      r.d += s.diamonds; r.amt += s.amountPkr; r.profit += s.amountPkr - s.fifoCost; r.orders++
      m.set(s.customerId, r)
    }
    return [...m.entries()].sort((a, b) => b[1].profit - a[1].profit).slice(0, 10)
  }, [sales])

  const [csvMsg, setCsvMsg] = useState('')
  const [expErr, setExpErr] = useState('')
  const rangeBad = range === 'custom' && (!isValidDate(from) || !isValidDate(to) || from > to)
  const exportCsv = async () => {
    const rows = [['Date', 'Customer', 'Chamet ID', 'Diamonds', 'Rate/Lakh', 'Amount PKR', 'Paid PKR', 'Udhaar PKR', 'FIFO Cost PKR', 'Profit PKR']]
    for (const s of [...sales].sort((a, b) => a.date.localeCompare(b.date))) {
      const c = db.customers.find(x => x.id === s.customerId)
      rows.push([s.date, c?.name || '', s.chametId || (c ? primaryChametId(c) : ''), String(s.diamonds), String(s.ratePerLakh), String(Math.round(s.amountPkr)), String(Math.round(s.paidPkr)), String(Math.round(s.amountPkr - s.paidPkr)), String(Math.round(s.fifoCost)), String(Math.round(s.amountPkr - s.fifoCost))])
    }
    const fileName = range === 'all' ? 'diamond-sales-all.csv' : `diamond-sales-${start}-to-${end}.csv`
    try {
      setCsvMsg(await saveTextFile(fileName, rows.map(r => r.map(csvCell).join(',')).join('\n'), 'text/csv'))
    } catch (e) { setCsvMsg(e instanceof Error ? e.message : 'CSV save nahi hua.') }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {([['today', 'Aaj'], ['7d', '7 Din'], ['month', 'Ye Mahina'], ['all', 'Sab'], ['custom', 'Custom']] as [Range, string][]).map(([v, label]) => (
          <button key={v} onClick={() => setRange(v)}
            className={`h-11 px-4 rounded-full font-bold whitespace-nowrap ${range === v ? 'bg-accent-600 text-white' : 'bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>{label}</button>
        ))}
      </div>
      {range === 'custom' && rangeBad && (
        <div className="bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-semibold rounded-2xl p-4">
          Date theek karo — From wali date To se pehle honi chahiye, dono lazmi hain.
        </div>
      )}
      {range === 'custom' && (
        <div className="grid grid-cols-2 gap-3">
          <div><Label>From</Label><input type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-full h-14 px-3 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200" /></div>
          <div><Label>To</Label><input type="date" value={to} onChange={e => setTo(e.target.value)} className="w-full h-14 px-3 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200" /></div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Diamonds Bechay" value={fmt(diamonds)} sub={`${sales.length} orders`} />
        <Stat label="Sales Total" value={pkr(salesTotal)} />
        <Stat label="FIFO Cost" value={pkr(cost)} sub={`Gross profit ${pkr(gross)}`} />
        <Stat label="Net Profit" value={pkr(net)} sub={`Expenses ${pkr(expTotal)}`} accent="text-emerald-600 dark:text-emerald-400" />
      </div>

      <button onClick={exportCsv} disabled={rangeBad} className="w-full h-14 rounded-2xl bg-accent-600 disabled:opacity-40 text-white font-bold text-lg flex items-center justify-center gap-2"><Icon name="download" size={20} />Excel / CSV Download</button>
      {csvMsg && <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 text-center">{csvMsg}</p>}

      <Card>
        <div className="grid grid-cols-3 gap-2 mb-3">
          {([['day', 'Roz ka'], ['batch', 'Batch wise'], ['clients', 'Top Clients']] as const).map(([v, label]) => (
            <button key={v} onClick={() => setView(v)}
              className={`h-11 rounded-xl font-bold ${view === v ? 'bg-accent-600 text-white' : 'bg-slate-50 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>{label}</button>
          ))}
        </div>
        {sales.length === 0 ? <Empty icon={<Icon name="chart" size={48} />} title="Is range mein sale nahi" sub="Upar se doosri range choose karo." /> : (
          view === 'day' ? byDay.map(([date, r]) => (
            <div key={date} className="flex items-center gap-3 py-3 border-b border-slate-100 dark:border-slate-700 last:border-0">
              <div className="flex-1"><div className="font-bold text-slate-800 dark:text-slate-100">{niceDate(date)}</div>
                <div className="text-sm text-slate-500">{r.orders} orders · {fmt(r.d)} diamonds</div></div>
              <div className="text-right"><div className="font-extrabold text-slate-800 dark:text-slate-100">{pkr(r.amt)}</div>
                <div className="text-sm font-semibold text-emerald-600">Profit {pkr(r.profit)}</div></div>
            </div>
          )) : view === 'batch' ? byBatch.map((r, i) => (
            <div key={i} className="flex items-center gap-3 py-3 border-b border-slate-100 dark:border-slate-700 last:border-0">
              <div className="flex-1"><div className="font-bold text-slate-800 dark:text-slate-100">{r.p ? `${niceDate(r.p.date)} batch` : 'Purana batch'}</div>
                <div className="text-sm text-slate-500">{r.p ? `${fmt(r.p.diamonds)} diamonds, ${pkr(Math.round(r.p.costPkr * 100000 / r.p.diamonds))}/lakh` : ''}</div></div>
              <div className="text-right"><div className="font-extrabold text-slate-800 dark:text-slate-100">{fmt(r.d)} bechay</div>
                <div className="text-sm text-slate-500">Cost {pkr(r.cost)}</div></div>
            </div>
          )) : topClients.map(([cid, r], i) => (
            <div key={cid} className="flex items-center gap-3 py-3 border-b border-slate-100 dark:border-slate-700 last:border-0">
              <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-slate-700 flex items-center justify-center font-extrabold text-amber-700 dark:text-amber-300">{i + 1}</div>
              <div className="flex-1 min-w-0"><div className="font-bold text-slate-800 dark:text-slate-100 truncate">{custName(cid)}</div>
                <div className="text-sm text-slate-500">{r.orders} orders · {fmt(r.d)} diamonds</div></div>
              <div className="text-right"><div className="font-extrabold text-emerald-600">{pkr(r.profit)}</div>
                <div className="text-sm text-slate-500">Sales {pkr(r.amt)}</div></div>
            </div>
          ))
        )}
      </Card>

      <Card>
        <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 mb-3 flex items-center gap-2"><Icon name="banknote" size={20} className="text-rose-500" />Expense Add Karo</h2>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Amount (Rs)</Label><NumInput value={expAmt} onChange={e => setExpAmt(e.target.value)} placeholder="0" /></div>
            <div><Label>Date</Label><input type="date" value={expDate} onChange={e => setExpDate(e.target.value)} className="w-full h-14 px-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200" /></div>
          </div>
          <div><Label>Note</Label><TextInput value={expNote} onChange={e => setExpNote(e.target.value)} placeholder="e.g. transfer fee, internet…" /></div>
          {expErr && <p className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5"><Icon name="alertCircle" size={16} />{expErr}</p>}
          <PrimaryBtn className="w-full" onClick={() => {
            if (!(num(expAmt) > 0)) { setExpErr('Expense amount 0 se zyada hona chahiye.'); return }
            if (!isValidDate(expDate)) { setExpErr('Expense ki date lazmi hai.'); return }
            if (isFutureDate(expDate)) { setExpErr('Expense ki date aaj se aage ki hai, date theek karo.'); return }
            setExpErr('')
            addExpense(expDate, num(expAmt), expNote.trim()); setExpAmt(''); setExpNote('')
          }}>Expense Save</PrimaryBtn>
        </div>
        {expenses.length > 0 && <div className="mt-4">
          {[...expenses].sort((a, b) => b.date.localeCompare(a.date)).map(e => (
            <div key={e.id} className="flex items-center gap-3 py-2.5 border-b border-slate-100 dark:border-slate-700 last:border-0">
              <div className="flex-1"><div className="font-bold text-slate-800 dark:text-slate-100">{e.note || 'Expense'}</div>
                <div className="text-sm text-slate-500">{niceDate(e.date)}</div></div>
              <div className="font-extrabold text-rose-600">-{pkr(e.amountPkr)}</div>
              {admin && <button onClick={() => confirmDelete('ye expense') && deleteExpense(e.id)} aria-label="Expense delete karo" className="text-rose-500 p-1"><Icon name="trash" size={16} /></button>}
            </div>
          ))}
        </div>}
      </Card>
    </div>
  )
}
