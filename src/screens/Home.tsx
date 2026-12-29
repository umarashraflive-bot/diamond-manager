/**
 * Home dashboard: stock remaining, today's sales/profit, month net profit,
 * total udhaar, low-stock warning and recent sales.
 */
import { useStore, stockLeft, customerPending } from '../lib/store'
import { fmt, pkr, today, monthStart, niceDate } from '../lib/utils'
import { Card, Stat, Empty } from '../components/ui'
import { Icon } from '../components/icons'

export type Tab = 'home' | 'sale' | 'stock' | 'pending' | 'customers' | 'report'

export default function Home({ go }: { go: (t: Tab) => void }) {
  const { db } = useStore()
  const stock = stockLeft(db)
  const t = today(), ms = monthStart()
  const todaySales = db.sales.filter(s => s.date === t)
  const todayAmt = todaySales.reduce((a, s) => a + s.amountPkr, 0)
  const todayProfit = todaySales.reduce((a, s) => a + (s.amountPkr - s.fifoCost), 0)
  const monthSales = db.sales.filter(s => s.date >= ms && s.date <= t)
  const monthGross = monthSales.reduce((a, s) => a + (s.amountPkr - s.fifoCost), 0)
  const monthExp = db.expenses.filter(e => e.date >= ms && e.date <= t).reduce((a, e) => a + e.amountPkr, 0)
  const pendingTotal = db.customers.reduce((a, c) => a + customerPending(db, c.id), 0)
  const pendingCount = db.customers.filter(c => customerPending(db, c.id) > 0).length
  const recent = [...db.sales].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 8)
  const custName = (id: string) => db.customers.find(c => c.id === id)?.name || 'Customer'

  return (
    <div className="space-y-4">
      {db.purchases.length > 0 && stock < 100000 && (
        <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-3xl p-4 flex items-center gap-3">
          <span className="text-amber-500"><Icon name="warning" size={26} /></span>
          <div className="flex-1">
            <div className="font-bold text-amber-800 dark:text-amber-300">Stock kam hai</div>
            <div className="text-sm text-amber-700 dark:text-amber-400">Sirf {fmt(stock)} diamonds bache hain (1 lakh se kam).</div>
          </div>
          <button onClick={() => go('stock')} className="h-11 px-4 rounded-xl bg-amber-500 text-white font-bold">Restock</button>
        </div>
      )}

      <div className="bg-gradient-to-br from-accent-500 to-accent-700 rounded-3xl p-5 text-white shadow-md">
        <div className="flex justify-between items-start">
          <div className="font-semibold text-accent-50 flex items-center gap-1.5"><span style={{ fontSize: 18, lineHeight: 1 }} aria-hidden="true">💎</span>Stock Remaining</div>
          <div className="text-sm bg-white/20 rounded-full px-3 py-1 font-semibold">Rate {pkr(db.settings.defaultRatePerLakh)}/Lakh</div>
        </div>
        <div className="text-4xl font-extrabold mt-2">{fmt(stock)} <span className="text-xl font-bold">Diamonds</span></div>
        <div className="text-accent-50 mt-1">Value takreeban {pkr(stock * db.settings.defaultRatePerLakh / 100000)}</div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Aaj ki Sales" value={pkr(todayAmt)} sub={`${todaySales.length} orders`} />
        <Stat label="Aaj ka Profit" value={pkr(todayProfit)} sub="FIFO cost ke baad" accent="text-emerald-600 dark:text-emerald-400" />
        <Stat label="Month Net Profit" value={pkr(monthGross - monthExp)} sub={`Expenses ${pkr(monthExp)}`} accent="text-emerald-600 dark:text-emerald-400" />
        <button onClick={() => go('pending')} className="text-left">
          <Stat label="Total Udhaar" value={pkr(pendingTotal)} sub={`${pendingCount} customers`} accent="text-rose-600 dark:text-rose-400" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <button onClick={() => go('sale')} className="h-14 rounded-2xl bg-accent-600 text-white font-bold text-lg shadow-sm active:bg-accent-700">+ Sale</button>
        <button onClick={() => go('stock')} className="h-14 rounded-2xl bg-white dark:bg-slate-800 border-2 border-accent-100 dark:border-slate-700 text-accent-700 dark:text-accent-300 font-bold text-lg">Buy Stock</button>
        <button onClick={() => go('report')} className="h-14 rounded-2xl bg-white dark:bg-slate-800 border-2 border-accent-100 dark:border-slate-700 text-accent-700 dark:text-accent-300 font-bold text-lg">Report</button>
      </div>

      <Card>
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100">Recent Sales</h2>
          <span className="text-sm text-slate-500">{db.sales.length} total</span>
        </div>
        {recent.length === 0 ? <Empty icon={<Icon name="receipt" size={48} />} title="Abhi koi sale nahi" sub="Sale button dabao aur pehli sale likho." /> :
          recent.map(s => (
            <div key={s.id} className="flex items-center gap-3 py-3 border-b border-slate-100 dark:border-slate-700 last:border-0">
              <div className="w-11 h-11 rounded-2xl bg-accent-50 dark:bg-slate-700 flex items-center justify-center text-accent-600 dark:text-accent-300"><span style={{ fontSize: 22, lineHeight: 1 }} aria-hidden="true">💎</span></div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-slate-800 dark:text-slate-100 truncate">{custName(s.customerId)}</div>
                <div className="text-sm text-slate-500">{fmt(s.diamonds)} diamonds · {niceDate(s.date)}</div>
              </div>
              <div className="text-right">
                <div className="font-extrabold text-slate-800 dark:text-slate-100">{pkr(s.amountPkr)}</div>
                <div className={`text-sm font-semibold ${s.paidPkr >= s.amountPkr ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {s.paidPkr >= s.amountPkr ? <span className="inline-flex items-center gap-1">Paid<Icon name="check" size={14} /></span> : `Udhaar ${pkr(s.amountPkr - s.paidPkr)}`}
                </div>
              </div>
            </div>
          ))}
      </Card>
    </div>
  )
}
