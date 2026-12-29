/**
 * Central store: the whole database in React state, persisted to localStorage.
 *
 * Responsibilities:
 * - CRUD for purchases (stock batches), customers, sales, payments, expenses.
 * - FIFO costing: sold diamonds consume the oldest stock batch first, so profit
 *   per sale and remaining stock per batch stay correct after edits/deletes.
 * - Customer tags (VIP / Regular / New / Rare) from quantity + regularity.
 * - Multiple Chamet IDs per customer, with migration from the old single ID.
 * - Admin Mode: PIN-unlocked, 5-minute window that reveals Delete/Edit actions.
 *   It is session-only and never persisted, so the app always starts locked.
 * - Audit log of important changes (kept to the latest 500 entries).
 *
 * Data is local to this device/browser for now. Phone-web sync is planned via
 * Supabase (see supabase/schema.sql); until then use Backup export/import.
 */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { DB, emptyDB, Purchase, Customer, Sale, Allocation } from './types'
import { uid, today, fmt } from './utils'

const KEY = 'diamond-manager-v1'

/** All Chamet IDs of a customer (first = default). Old data falls back to the single chametId. */
export function customerIds(c: Customer): string[] {
  const list = (c.chametIds && c.chametIds.length ? c.chametIds : [c.chametId])
    .map(x => (x || '').trim()).filter(Boolean)
  return [...new Set(list)]
}
/** Default/primary Chamet ID (pre-selected on the Sale screen). */
export const primaryChametId = (c: Customer) => customerIds(c)[0] || ''

/**
 * Bring old data / old backups into the current shape without breaking anything:
 * build each customer's chametIds list (old single chametId becomes the first ID)
 * and keep chametId mirroring the first ID.
 */
export function normalizeDB(d: DB): DB {
  const base = { ...emptyDB(), ...d, settings: { ...emptyDB().settings, ...(d.settings || {}) } }
  return {
    ...base,
    customers: (base.customers || []).map(c => {
      const ids = customerIds(c)
      // If the old chametId is not in the list it was the default, so keep it first.
      const old = (c.chametId || '').trim()
      const list = old && !ids.includes(old) ? [old, ...ids] : ids
      return { ...c, chametIds: list, chametId: list[0] || '' }
    }),
  }
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return normalizeDB(JSON.parse(raw))
  } catch { /* ignore */ }
  return emptyDB()
}

export interface SaleEdit {
  date: string; diamonds: number; ratePerLakh: number; amountPkr: number; paidPkr: number; dueDate?: string; chametId?: string
}

export interface Store {
  db: DB
  /** Admin Mode: true only while PIN-unlocked and inside the 5-minute window. Never persisted. */
  admin: boolean
  /** Seconds left before Admin Mode auto-locks (0 = locked). */
  adminLeftSec: number
  /**
   * Unlock Admin Mode for 5 minutes if the PIN is correct.
   * If no PIN is set yet, the given 4-digit PIN is saved as the PIN Lock PIN first, then unlocked.
   * Wrong PIN returns false and nothing opens.
   */
  unlockAdmin: (pin: string) => boolean
  lockAdmin: () => void
  addPurchase: (date: string, diamonds: number, costPkr: number, note: string) => void
  deletePurchase: (id: string) => void
  addCustomer: (name: string, chametId: string, phone: string) => Customer
  updateCustomer: (id: string, name: string, phone: string) => void
  deleteCustomer: (id: string) => void
  /** Add a new Chamet ID to a customer record (no-op if already saved). */
  addCustomerId: (customerId: string, chametId: string) => void
  /** Delete a Chamet ID (only exposed in the UI in Admin Mode). */
  deleteCustomerId: (customerId: string, chametId: string) => void
  /** Make an ID the default/primary one; it is pre-selected on the Sale screen. */
  setPrimaryCustomerId: (customerId: string, chametId: string) => void
  addSale: (customerId: string, date: string, diamonds: number, ratePerLakh: number, amountPkr: number, paidPkr: number, dueDate?: string, chametId?: string) => Sale
  updateSale: (id: string, edit: SaleEdit) => void
  deleteSale: (id: string) => void
  recordPayment: (customerId: string, amount: number, date: string) => void
  deletePayment: (id: string) => void
  addExpense: (date: string, amountPkr: number, note: string) => void
  deleteExpense: (id: string) => void
  setSettings: (patch: Partial<DB['settings']>) => void
  importDB: (d: DB) => void
}

const Ctx = createContext<Store>(null as unknown as Store)
export const useStore = () => useContext(Ctx)

/** FIFO core: take diamonds from the oldest batch first, given what is already used. */
function fifoTake(purchases: Purchase[], used: Map<string, number>, diamonds: number): { allocations: Allocation[]; cost: number } {
  const batches = [...purchases].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  const allocations: Allocation[] = []
  let left = diamonds, cost = 0
  for (const b of batches) {
    if (left <= 0) break
    const remaining = b.diamonds - (used.get(b.id) || 0)
    if (remaining <= 0) continue
    const take = Math.min(remaining, left)
    const c = b.diamonds > 0 ? (b.costPkr * take) / b.diamonds : 0
    allocations.push({ purchaseId: b.id, diamonds: take, cost: c })
    used.set(b.id, (used.get(b.id) || 0) + take)
    cost += c; left -= take
  }
  if (left > 0 && batches.length) {
    // Sold more than stock: cost the excess at the last batch rate so profit stays honest.
    const last = batches[batches.length - 1]
    const c = last.diamonds > 0 ? (last.costPkr * left) / last.diamonds : 0
    allocations.push({ purchaseId: last.id, diamonds: left, cost: c })
    used.set(last.id, (used.get(last.id) || 0) + left)
    cost += c
  }
  return { allocations, cost }
}

/** FIFO: consume oldest purchase batches first. Returns allocations + total cost. */
export function fifoAllocate(db: DB, diamonds: number): { allocations: Allocation[]; cost: number } {
  const used = new Map<string, number>()
  for (const s of db.sales) for (const a of s.allocations) used.set(a.purchaseId, (used.get(a.purchaseId) || 0) + a.diamonds)
  return fifoTake(db.purchases, used, diamonds)
}

/**
 * Re-run FIFO costing for all sales from scratch (by date, then entry order).
 * Used after a sale edit/delete or stock batch delete so stock, batch
 * remaining and profit stay correct.
 */
export function recomputeFifo(purchases: Purchase[], sales: Sale[]): Sale[] {
  const used = new Map<string, number>()
  const byId = new Map<string, Sale>()
  const ordered = [...sales].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  for (const s of ordered) {
    const { allocations, cost } = fifoTake(purchases, used, s.diamonds)
    byId.set(s.id, { ...s, allocations, fifoCost: cost })
  }
  return sales.map(s => byId.get(s.id)!)
}

export const batchRemaining = (db: DB, p: Purchase) => {
  let used = 0
  for (const s of db.sales) for (const a of s.allocations) if (a.purchaseId === p.id) used += a.diamonds
  return p.diamonds - used
}
export const stockLeft = (db: DB) => db.purchases.reduce((t, p) => t + batchRemaining(db, p), 0)
export const customerSales = (db: DB, cid: string) => db.sales.filter(s => s.customerId === cid).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
export const customerPending = (db: DB, cid: string) => db.sales.filter(s => s.customerId === cid).reduce((t, s) => t + Math.max(0, s.amountPkr - s.paidPkr), 0)

export type Tag = 'VIP' | 'Regular' | 'New' | 'Rare' | ''
/**
 * Customer tag from both quantity and regularity:
 * - Quantity: total diamonds bought.
 * - Regularity: total orders, orders in the last 30 days, recency of last order.
 * VIP     = large quantity (500k+) and regular (5+ orders, or 2+ in 30 days)
 *           and active within 45 days; or a top-3 quantity customer who is
 *           still active (300k+, 3+ orders, within 60 days).
 * Regular = repeat buyer: 4+ orders active within 60 days, or 3+ orders in
 *           30 days, or 200k+ quantity with 3+ orders.
 * New     = just started: 0-1 orders, or 2 orders under 100k diamonds.
 * Rare    = occasional/old customer who meets none of the above.
 */
export function customerTag(db: DB, cid: string): Tag {
  const sales = db.sales.filter(s => s.customerId === cid)
  const orders = sales.length
  if (orders === 0) return 'New'
  const totalDiamonds = sales.reduce((t, s) => t + s.diamonds, 0)
  const now = Date.now()
  const dayMs = 86400000
  const saleTime = (s: Sale) => new Date(s.date + 'T00:00:00').getTime()
  const lastOrderDays = Math.floor((now - Math.max(...sales.map(saleTime))) / dayMs)
  const orders30 = sales.filter(s => now - saleTime(s) <= 30 * dayMs).length
  const totals = db.customers
    .map(c => ({ id: c.id, d: db.sales.filter(s => s.customerId === c.id).reduce((t, s) => t + s.diamonds, 0) }))
    .filter(x => x.d > 0).sort((a, b) => b.d - a.d)
  const isTop3 = totals.slice(0, 3).some(x => x.id === cid)

  if (totalDiamonds >= 500000 && (orders >= 5 || orders30 >= 2) && lastOrderDays <= 45) return 'VIP'
  if (isTop3 && totalDiamonds >= 300000 && orders >= 3 && lastOrderDays <= 60) return 'VIP'
  if ((orders >= 4 && lastOrderDays <= 60) || orders30 >= 3 ||
      (totalDiamonds >= 200000 && orders >= 3 && lastOrderDays <= 90)) return 'Regular'
  if (orders <= 1 || (orders <= 2 && totalDiamonds < 100000)) return 'New'
  return 'Rare'
}

/** How long Admin Mode stays unlocked (5 minutes), then it auto-locks. */
export const ADMIN_MS = 5 * 60 * 1000

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DB>(load)
  // Admin Mode is session-only, never saved to DB/localStorage:
  // reopening the app always starts locked.
  const [adminUntil, setAdminUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (adminUntil <= Date.now()) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [adminUntil])
  const adminLeftSec = Math.max(0, Math.ceil((adminUntil - now) / 1000))
  const admin = adminLeftSec > 0
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* ignore */ } }, [db])
  useEffect(() => { document.documentElement.classList.toggle('dark', db.settings.dark) }, [db.settings.dark])
  useEffect(() => { document.documentElement.dataset.accent = db.settings.theme || 'teal' }, [db.settings.theme])

  const store = useMemo<Store>(() => {
    const audit = (d: DB, action: string, detail: string): DB =>
      ({ ...d, audit: [{ id: uid(), ts: Date.now(), action, detail }, ...d.audit].slice(0, 500) })
    const custName = (d: DB, id: string) => d.customers.find(c => c.id === id)?.name || 'Customer'

    return {
      db,
      admin,
      adminLeftSec,
      unlockAdmin: pin => {
        const p = pin.trim()
        if (db.settings.pin) {
          if (p !== db.settings.pin) return false
        } else {
          // No PIN set yet: create the 4-digit PIN first (same PIN as PIN Lock), then unlock.
          if (!/^\d{4}$/.test(p)) return false
          setDb(d => audit({ ...d, settings: { ...d.settings, pin: p } }, 'PIN set', 'Admin Mode ke liye PIN lagaya'))
        }
        setNow(Date.now())
        setAdminUntil(Date.now() + ADMIN_MS)
        setDb(d => audit(d, 'Admin mode on', 'Delete/Edit 5 minute ke liye khulay'))
        return true
      },
      lockAdmin: () => {
        setAdminUntil(0)
        setDb(d => audit(d, 'Admin mode off', 'Delete/Edit band kar diye'))
      },
      addPurchase: (date, diamonds, costPkr, note) => setDb(d => audit(
        { ...d, purchases: [...d.purchases, { id: uid(), date, diamonds, costPkr, note, createdAt: Date.now() }] },
        'Buy stock', `${fmt(diamonds)} diamonds for Rs ${fmt(costPkr)}`)),
      deletePurchase: id => setDb(d => {
        const p = d.purchases.find(x => x.id === id)
        const purchases = d.purchases.filter(x => x.id !== id)
        return audit({ ...d, purchases, sales: recomputeFifo(purchases, d.sales) },
          'Delete stock batch', p ? `${fmt(p.diamonds)} diamonds, Rs ${fmt(p.costPkr)}` : id)
      }),
      addCustomer: (name, chametId, phone) => {
        const firstId = chametId.trim()
        const c: Customer = { id: uid(), name, chametId: firstId, chametIds: firstId ? [firstId] : [], phone, createdAt: Date.now() }
        setDb(d => audit({ ...d, customers: [...d.customers, c] }, 'Add customer', name))
        return c
      },
      updateCustomer: (id, name, phone) => setDb(d => audit(
        { ...d, customers: d.customers.map(c => c.id === id ? { ...c, name, phone } : c) }, 'Edit customer', name)),
      addCustomerId: (customerId, chametId) => {
        const newId = chametId.trim()
        if (!newId) return
        setDb(d => {
          const c = d.customers.find(x => x.id === customerId)
          if (!c || customerIds(c).includes(newId)) return d
          const ids = [...customerIds(c), newId]
          return audit({ ...d, customers: d.customers.map(x => x.id === customerId ? { ...x, chametIds: ids, chametId: ids[0] } : x) },
            'Nayi Chamet ID', `${c.name}: ${newId}`)
        })
      },
      deleteCustomerId: (customerId, chametId) => setDb(d => {
        const c = d.customers.find(x => x.id === customerId)
        if (!c) return d
        const ids = customerIds(c).filter(x => x !== chametId)
        return audit({ ...d, customers: d.customers.map(x => x.id === customerId ? { ...x, chametIds: ids, chametId: ids[0] || '' } : x) },
          'Delete Chamet ID', `${c.name}: ${chametId}`)
      }),
      setPrimaryCustomerId: (customerId, chametId) => setDb(d => {
        const c = d.customers.find(x => x.id === customerId)
        if (!c || !customerIds(c).includes(chametId)) return d
        const ids = [chametId, ...customerIds(c).filter(x => x !== chametId)]
        return audit({ ...d, customers: d.customers.map(x => x.id === customerId ? { ...x, chametIds: ids, chametId: ids[0] } : x) },
          'Default Chamet ID', `${c.name}: ${chametId}`)
      }),
      deleteCustomer: id => setDb(d => audit(
        { ...d, customers: d.customers.filter(c => c.id !== id) }, 'Delete customer', custName(d, id))),
      addSale: (customerId, date, diamonds, ratePerLakh, amountPkr, paidPkr, dueDate, chametId) => {
        const { allocations, cost } = fifoAllocate(db, diamonds)
        const saleId = (chametId || '').trim()
        const sale: Sale = { id: uid(), customerId, date, diamonds, ratePerLakh, amountPkr, paidPkr, fifoCost: cost, allocations, createdAt: Date.now(), ...(dueDate && paidPkr < amountPkr ? { dueDate } : {}), ...(saleId ? { chametId: saleId } : {}) }
        setDb(d => {
          let next: DB = { ...d, sales: [...d.sales, sale] }
          // New ID: save it to the customer record automatically.
          const c = d.customers.find(x => x.id === customerId)
          if (saleId && c && !customerIds(c).includes(saleId)) {
            const ids = [...customerIds(c), saleId]
            next = { ...next, customers: next.customers.map(x => x.id === customerId ? { ...x, chametIds: ids, chametId: ids[0] } : x) }
            next = audit(next, 'Nayi Chamet ID', `${c.name}: ${saleId} (sale se save hui)`)
          }
          return audit(next, 'Sale', `${fmt(diamonds)} diamonds to ${custName(d, customerId)}${saleId ? ` (ID ${saleId})` : ''} for Rs ${fmt(amountPkr)}`)
        })
        return sale
      },
      updateSale: (id, edit) => setDb(d => {
        const old = d.sales.find(x => x.id === id)
        if (!old) return d
        const amountPkr = Math.max(0, edit.amountPkr)
        const paidPkr = Math.min(amountPkr, Math.max(0, edit.paidPkr))
        const editId = (edit.chametId || '').trim()
        const updated: Sale = {
          ...old, date: edit.date, diamonds: edit.diamonds, ratePerLakh: edit.ratePerLakh,
          amountPkr, paidPkr,
          ...(paidPkr < amountPkr && edit.dueDate ? { dueDate: edit.dueDate } : { dueDate: undefined }),
          chametId: editId || undefined,
        }
        const sales = recomputeFifo(d.purchases, d.sales.map(s => s.id === id ? updated : s))
        let next: DB = { ...d, sales }
        const cust = d.customers.find(x => x.id === old.customerId)
        if (editId && cust && !customerIds(cust).includes(editId)) {
          const ids = [...customerIds(cust), editId]
          next = { ...next, customers: next.customers.map(x => x.id === cust.id ? { ...x, chametIds: ids, chametId: ids[0] } : x) }
          next = audit(next, 'Nayi Chamet ID', `${cust.name}: ${editId} (sale edit se save hui)`)
        }
        return audit(next, 'Edit sale',
          `${custName(d, old.customerId)}: ${fmt(old.diamonds)} diamonds Rs ${fmt(old.amountPkr)} (paid Rs ${fmt(old.paidPkr)}) -> ${fmt(edit.diamonds)} diamonds Rs ${fmt(amountPkr)} (paid Rs ${fmt(paidPkr)})`)
      }),
      deleteSale: id => setDb(d => {
        const s = d.sales.find(x => x.id === id)
        const sales = recomputeFifo(d.purchases, d.sales.filter(x => x.id !== id))
        return audit({ ...d, sales }, 'Delete sale', s ? `${fmt(s.diamonds)} diamonds, Rs ${fmt(s.amountPkr)} (${custName(d, s.customerId)})` : id)
      }),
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
      deletePayment: id => setDb(d => {
        const p = d.payments.find(x => x.id === id)
        if (!p) return d
        // Subtract this payment back from the sales it had covered, so udhaar is correct again.
        const sales = d.sales.map(s => {
          const alloc = p.allocations.filter(a => a.saleId === s.id).reduce((t, a) => t + a.amount, 0)
          return alloc ? { ...s, paidPkr: Math.max(0, s.paidPkr - alloc) } : s
        })
        return audit({ ...d, sales, payments: d.payments.filter(x => x.id !== id) },
          'Delete payment', `Rs ${fmt(p.amountPkr)} from ${custName(d, p.customerId)} (${p.date})`)
      }),
      addExpense: (date, amountPkr, note) => setDb(d => audit(
        { ...d, expenses: [...d.expenses, { id: uid(), date, amountPkr, note, createdAt: Date.now() }] }, 'Expense', `Rs ${fmt(amountPkr)} ${note}`)),
      deleteExpense: id => setDb(d => audit({ ...d, expenses: d.expenses.filter(e => e.id !== id) }, 'Delete expense', id)),
      setSettings: patch => setDb(d => ({ ...d, settings: { ...d.settings, ...patch } })),
      importDB: nd => setDb(audit(normalizeDB(nd), 'Import backup', 'Data restored from backup file')),
    }
  }, [db, admin, adminLeftSec])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
