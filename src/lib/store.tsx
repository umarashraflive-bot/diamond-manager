import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { DB, emptyDB, Purchase, Customer, Sale, Allocation } from './types'
import { uid, today, fmt } from './utils'

const KEY = 'diamond-manager-v1'

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) { const d = JSON.parse(raw); return { ...emptyDB(), ...d, settings: { ...emptyDB().settings, ...(d.settings || {}) } } }
  } catch { /* ignore */ }
  return emptyDB()
}

export interface Store {
  db: DB
  addPurchase: (date: string, diamonds: number, costPkr: number, note: string) => void
  deletePurchase: (id: string) => void
  addCustomer: (name: string, chametId: string, phone: string) => Customer
  updateCustomer: (id: string, name: string, chametId: string, phone: string) => void
  deleteCustomer: (id: string) => void
  addSale: (customerId: string, date: string, diamonds: number, ratePerLakh: number, amountPkr: number, paidPkr: number) => Sale
  deleteSale: (id: string) => void
  recordPayment: (customerId: string, amount: number, date: string) => void
  addExpense: (date: string, amountPkr: number, note: string) => void
  deleteExpense: (id: string) => void
  setSettings: (patch: Partial<DB['settings']>) => void
  importDB: (d: DB) => void
}

const Ctx = createContext<Store>(null as unknown as Store)
export const useStore = () => useContext(Ctx)

/** FIFO: consume oldest purchase batches first. Returns allocations + total cost. */
export function fifoAllocate(db: DB, diamonds: number): { allocations: Allocation[]; cost: number } {
  const used = new Map<string, number>()
  for (const s of db.sales) for (const a of s.allocations) used.set(a.purchaseId, (used.get(a.purchaseId) || 0) + a.diamonds)
  const batches = [...db.purchases].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  const allocations: Allocation[] = []
  let left = diamonds, cost = 0
  for (const b of batches) {
    if (left <= 0) break
    const remaining = b.diamonds - (used.get(b.id) || 0)
    if (remaining <= 0) continue
    const take = Math.min(remaining, left)
    const c = b.diamonds > 0 ? (b.costPkr * take) / b.diamonds : 0
    allocations.push({ purchaseId: b.id, diamonds: take, cost: c })
    cost += c; left -= take
  }
  if (left > 0 && batches.length) {
    // Sold more than stock: cost the excess at the last batch rate so profit stays honest.
    const last = batches[batches.length - 1]
    const c = last.diamonds > 0 ? (last.costPkr * left) / last.diamonds : 0
    allocations.push({ purchaseId: last.id, diamonds: left, cost: c })
    cost += c
  }
  return { allocations, cost }
}

export const batchRemaining = (db: DB, p: Purchase) => {
  let used = 0
  for (const s of db.sales) for (const a of s.allocations) if (a.purchaseId === p.id) used += a.diamonds
  return p.diamonds - used
}
export const stockLeft = (db: DB) => db.purchases.reduce((t, p) => t + batchRemaining(db, p), 0)
export const customerSales = (db: DB, cid: string) => db.sales.filter(s => s.customerId === cid).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
export const customerPending = (db: DB, cid: string) => db.sales.filter(s => s.customerId === cid).reduce((t, s) => t + Math.max(0, s.amountPkr - s.paidPkr), 0)

export type Tag = 'VIP' | 'Regular' | 'New' | ''
export function customerTag(db: DB, cid: string): Tag {
  const totals = db.customers.map(c => ({ id: c.id, d: db.sales.filter(s => s.customerId === c.id).reduce((t, s) => t + s.diamonds, 0) }))
    .filter(x => x.d > 0).sort((a, b) => b.d - a.d)
  const vipIds = totals.slice(0, 3).map(x => x.id)
  if (vipIds.includes(cid)) return 'VIP'
  const orders = db.sales.filter(s => s.customerId === cid).length
  if (orders >= 5) return 'Regular'
  if (orders <= 1) return 'New'
  return ''
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DB>(load)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* ignore */ } }, [db])
  useEffect(() => { document.documentElement.classList.toggle('dark', db.settings.dark) }, [db.settings.dark])

  const store = useMemo<Store>(() => {
    const audit = (d: DB, action: string, detail: string): DB =>
      ({ ...d, audit: [{ id: uid(), ts: Date.now(), action, detail }, ...d.audit].slice(0, 500) })
    const custName = (d: DB, id: string) => d.customers.find(c => c.id === id)?.name || 'Customer'

    return {
      db,
      addPurchase: (date, diamonds, costPkr, note) => setDb(d => audit(
        { ...d, purchases: [...d.purchases, { id: uid(), date, diamonds, costPkr, note, createdAt: Date.now() }] },
        'Buy stock', `${fmt(diamonds)} diamonds for Rs ${fmt(costPkr)}`)),
      deletePurchase: id => setDb(d => { const p = d.purchases.find(x => x.id === id); return audit({ ...d, purchases: d.purchases.filter(x => x.id !== id) }, 'Delete stock batch', p ? `${fmt(p.diamonds)} diamonds, Rs ${fmt(p.costPkr)}` : id) }),
      addCustomer: (name, chametId, phone) => {
        const c: Customer = { id: uid(), name, chametId, phone, createdAt: Date.now() }
        setDb(d => audit({ ...d, customers: [...d.customers, c] }, 'Add customer', name))
        return c
      },
      updateCustomer: (id, name, chametId, phone) => setDb(d => audit(
        { ...d, customers: d.customers.map(c => c.id === id ? { ...c, name, chametId, phone } : c) }, 'Edit customer', name)),
      deleteCustomer: id => setDb(d => audit(
        { ...d, customers: d.customers.filter(c => c.id !== id) }, 'Delete customer', custName(d, id))),
      addSale: (customerId, date, diamonds, ratePerLakh, amountPkr, paidPkr) => {
        const { allocations, cost } = fifoAllocate(db, diamonds)
        const sale: Sale = { id: uid(), customerId, date, diamonds, ratePerLakh, amountPkr, paidPkr, fifoCost: cost, allocations, createdAt: Date.now() }
        setDb(d => audit({ ...d, sales: [...d.sales, sale] }, 'Sale', `${fmt(diamonds)} diamonds to ${custName(d, customerId)} for Rs ${fmt(amountPkr)}`))
        return sale
      },
      deleteSale: id => setDb(d => { const s = d.sales.find(x => x.id === id); return audit({ ...d, sales: d.sales.filter(x => x.id !== id) }, 'Delete sale', s ? `${fmt(s.diamonds)} diamonds, Rs ${fmt(s.amountPkr)} (${custName(d, s.customerId)})` : id) }),
      recordPayment: (customerId, amount, date) => setDb(d => {
        let left = amount
        const allocs: { saleId: string; amount: number }[] = []
        const unpaid = d.sales.filter(s => s.customerId === customerId && s.amountPkr > s.paidPkr)
          .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
        const sales = d.sales.map(s => ({ ...s }))
        for (const u of unpaid) {
          if (left <= 0) break
          const due = u.amountPkr - u.paidPkr
          const pay = Math.min(due, left)
          const target = sales.find(s => s.id === u.id)!
          target.paidPkr += pay
          allocs.push({ saleId: u.id, amount: pay })
          left -= pay
        }
        const applied = amount - left
        return audit({ ...d, sales, payments: [...d.payments, { id: uid(), customerId, amountPkr: applied, date: date || today(), allocations: allocs, createdAt: Date.now() }] },
          'Payment received', `Rs ${fmt(applied)} from ${custName(d, customerId)}`)
      }),
      addExpense: (date, amountPkr, note) => setDb(d => audit(
        { ...d, expenses: [...d.expenses, { id: uid(), date, amountPkr, note, createdAt: Date.now() }] }, 'Expense', `Rs ${fmt(amountPkr)} ${note}`)),
      deleteExpense: id => setDb(d => audit({ ...d, expenses: d.expenses.filter(e => e.id !== id) }, 'Delete expense', id)),
      setSettings: patch => setDb(d => ({ ...d, settings: { ...d.settings, ...patch } })),
      importDB: nd => setDb(audit({ ...emptyDB(), ...nd }, 'Import backup', 'Data restored from backup file')),
    }
  }, [db])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
