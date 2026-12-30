/**
 * Central store: the whole database in React state, persisted to localStorage.
 *
 * Responsibilities:
 * - CRUD for purchases (stock batches), customers, sales, payments, expenses.
 * - FIFO costing: sold diamonds consume the oldest stock batch first, so profit
 *   per sale and remaining stock per batch stay correct after edits/deletes.
 *   Only batches bought on/before the sale date can cost that sale; if none
 *   existed, the sale is flagged costWarning instead of inventing a cost.
 * - Customer tags (VIP / Regular / New / Rare) from quantity + regularity.
 * - Multiple Chamet IDs per customer, with migration from the old single ID.
 * - Admin Mode: PIN-unlocked, 5-minute window that reveals Delete/Edit actions.
 *   It is session-only and never persisted, so the app always starts locked.
 * - Audit log of important changes (kept to the latest 500 entries).
 * - Data safety: corrupt saved data is preserved under a separate key with a
 *   warning instead of being silently overwritten; save failures surface.
 *
 * Cloud sync (Supabase, see lib/sync.ts): when signed in, the whole record
 * syncs to the user's own app_state row. Local storage stays the working
 * copy, so the app works offline and uploads when the internet returns.
 * The PIN never leaves the device.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { DB, emptyDB, Purchase, Customer, Sale, Allocation, Payment } from './types'
import { uid, today, fmt, cleanChametId, hashPin, isHashedPin, verifyPin, isValidDate } from './utils'
import { supabase, stripPin, decideSync, withLocalPin, estimateLocalUpdatedAt, authErrorMessage, type User } from './sync'

/**
 * The single-file web demo sets window.__DM_DEMO__ before the app loads.
 * In demo mode the record lives under separate localStorage keys, so the
 * demo always starts from an empty record (then login downloads the real
 * cloud record) and never reads or touches the real app/web record saved
 * in the same browser. The APK and hosted web build never set the flag,
 * so their keys and record are exactly as before.
 */
const IS_DEMO = typeof window !== 'undefined' &&
  (window as unknown as { __DM_DEMO__?: boolean }).__DM_DEMO__ === true
const KEY = IS_DEMO ? 'diamond-manager-demo-v1' : 'diamond-manager-v1'
const UPDATED_KEY = IS_DEMO ? 'diamond-manager-demo-v1-updated-at' : 'diamond-manager-v1-updated-at'
export const PRE_IMPORT_KEY = IS_DEMO ? 'diamond-manager-demo-pre-import-backup' : 'diamond-manager-pre-import-backup'
/** Losing side of a cloud sync conflict is preserved here before overwrite. */
export const PRE_SYNC_KEY = IS_DEMO ? 'diamond-manager-demo-pre-sync-backup' : 'diamond-manager-pre-sync-backup'

/** All Chamet IDs of a customer (first = default). Old data falls back to the single chametId. */
export function customerIds(c: Customer): string[] {
  const list = (c.chametIds && c.chametIds.length ? c.chametIds : [c.chametId])
    .map(x => cleanChametId(x || '')).filter(Boolean)
  return [...new Set(list)]
}
/** Default/primary Chamet ID (pre-selected on the Sale screen). */
export const primaryChametId = (c: Customer) => customerIds(c)[0] || ''
/** Which other customer (if any) already has this Chamet ID saved. */
export function chametIdOwner(db: DB, chametId: string, exceptCustomerId?: string): Customer | undefined {
  const id = cleanChametId(chametId)
  if (!id) return undefined
  return db.customers.find(c => c.id !== exceptCustomerId && customerIds(c).includes(id))
}

const isArr = (v: unknown): v is unknown[] => Array.isArray(v)
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/**
 * Bring old data / old backups into the current shape without breaking anything:
 * build each customer's chametIds list (old single chametId becomes the first ID),
 * keep chametId mirroring the first ID, coerce missing arrays, and migrate a
 * plain-text PIN to its hash.
 */
export function normalizeDB(d: DB): DB {
  const raw = (d || {}) as Partial<DB>
  const base: DB = {
    purchases: isArr(raw.purchases) ? raw.purchases : [],
    customers: isArr(raw.customers) ? raw.customers : [],
    sales: isArr(raw.sales) ? raw.sales : [],
    payments: isArr(raw.payments) ? raw.payments : [],
    expenses: isArr(raw.expenses) ? raw.expenses : [],
    audit: isArr(raw.audit) ? raw.audit : [],
    settings: { ...emptyDB().settings, ...(isObj(raw.settings) ? raw.settings : {}) },
  }
  if (base.settings.pin && !isHashedPin(base.settings.pin)) {
    base.settings = { ...base.settings, pin: /^\d{4}$/.test(base.settings.pin) ? hashPin(base.settings.pin) : '' }
  }
  return {
    ...base,
    customers: base.customers.map(c => {
      const ids = customerIds(c)
      // If the old chametId is not in the list it was the default, so keep it first.
      const old = cleanChametId(c.chametId || '')
      const list = old && !ids.includes(old) ? [old, ...ids] : ids
      return { ...c, chametIds: list, chametId: list[0] || '' }
    }),
  }
}

export interface BackupCheck {
  ok: boolean
  error?: string
  db?: DB
  counts?: { customers: number; sales: number; purchases: number; payments: number }
}

/**
 * Validate a parsed backup file before it may replace the current record.
 * A real backup must carry the core arrays with plausible records; a random
 * or empty JSON file is rejected instead of wiping the database.
 */
export function validateBackup(data: unknown): BackupCheck {
  if (!isObj(data)) return { ok: false, error: 'Ye file Diamond Manager backup nahi lagti.' }
  for (const k of ['purchases', 'customers', 'sales', 'payments'] as const) {
    if (!isArr(data[k])) return { ok: false, error: `Backup file theek nahi hai (${k} record nahi mila). Import nahi kiya.` }
  }
  const rec = (v: unknown, fields: string[]) =>
    isObj(v) && fields.every(f => v[f] !== undefined && v[f] !== null)
  const bad =
    (data.customers as unknown[]).some(c => !rec(c, ['id', 'name'])) ||
    (data.sales as unknown[]).some(s => !rec(s, ['id', 'customerId', 'date', 'diamonds', 'amountPkr'])) ||
    (data.purchases as unknown[]).some(p => !rec(p, ['id', 'date', 'diamonds', 'costPkr'])) ||
    (data.payments as unknown[]).some(p => !rec(p, ['id', 'customerId', 'amountPkr']))
  if (bad) return { ok: false, error: 'Backup file ke records theek nahi hain. Import nahi kiya, maujooda record mehfooz hai.' }
  const db = normalizeDB(data as unknown as DB)
  return {
    ok: true, db,
    counts: { customers: db.customers.length, sales: db.sales.length, purchases: db.purchases.length, payments: db.payments.length },
  }
}

interface LoadResult { db: DB; warning: string }
function load(): LoadResult {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { /* storage unavailable */ }
  if (!raw) return { db: emptyDB(), warning: '' }
  try {
    const parsed = JSON.parse(raw)
    if (!isObj(parsed) || !isArr(parsed.sales) || !isArr(parsed.customers)) throw new Error('bad shape')
    return { db: normalizeDB(parsed as unknown as DB), warning: '' }
  } catch {
    // Corrupt data: preserve the original under a separate key before anything
    // overwrites it, and tell the user instead of silently starting empty.
    const backupKey = KEY + '-corrupt-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    let preserved = false
    try { localStorage.setItem(backupKey, raw); preserved = true } catch { /* ignore */ }
    return {
      db: emptyDB(),
      warning: preserved
        ? 'Purana saved record kharab mila tha, is liye app khali record se khuli hai. Kharab data alag mehfooz kar diya hai — agar backup file hai to Settings se import kar lo.'
        : 'Purana saved record kharab mila tha aur mehfooz bhi nahi ho saka. Agar backup file hai to Settings se import kar lo.',
    }
  }
}

export interface SaleEdit {
  date: string; diamonds: number; ratePerLakh: number; amountPkr: number; paidPkr: number; dueDate?: string; chametId?: string
}

export interface Store {
  db: DB
  /** Warning about corrupt saved data found on load ('' = none). */
  dataWarning: string
  /** Last localStorage save failure message ('' = saving fine). */
  saveError: string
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
  /** False (and nothing deleted) when the customer still has sales/payments on record. */
  deleteCustomer: (id: string) => boolean
  /** Add a new Chamet ID to a customer record (no-op if already saved). */
  addCustomerId: (customerId: string, chametId: string) => void
  /** Delete a Chamet ID (only exposed in the UI in Admin Mode). */
  deleteCustomerId: (customerId: string, chametId: string) => void
  /** Make an ID the default/primary one; it is pre-selected on the Sale screen. */
  setPrimaryCustomerId: (customerId: string, chametId: string) => void
  addSale: (customerId: string, date: string, diamonds: number, ratePerLakh: number, amountPkr: number, paidPkr: number, dueDate?: string, chametId?: string) => Sale
  updateSale: (id: string, edit: SaleEdit) => void
  deleteSale: (id: string) => void
  /** Returns how much was actually applied (capped at the udhaar due). */
  recordPayment: (customerId: string, amount: number, date: string) => number
  deletePayment: (id: string) => void
  addExpense: (date: string, amountPkr: number, note: string) => void
  deleteExpense: (id: string) => void
  setSettings: (patch: Partial<DB['settings']>) => void
  /** Replace the record with a validated backup; the current PIN is kept. */
  importDB: (d: DB) => boolean
  /** Cloud sync: signed-in email ('' = signed out, local only). */
  syncEmail: string
  /** Cloud sync state for the Settings card / header indicator. */
  syncStatus: 'off' | 'syncing' | 'synced' | 'error'
  /** Epoch ms of the last successful sync (0 = never). */
  lastSyncAt: number
  /** Last sync problem in plain words ('' = none). App keeps working locally. */
  syncError: string
  signUpSync: (email: string, password: string) => Promise<{ ok: boolean; message: string }>
  signInSync: (email: string, password: string) => Promise<{ ok: boolean; message: string }>
  signOutSync: () => Promise<void>
  /** Reconcile with the cloud now (pull-compare-push). */
  syncNow: () => Promise<{ ok: boolean; message: string }>
}

const Ctx = createContext<Store>(null as unknown as Store)
export const useStore = () => useContext(Ctx)

const audit = (d: DB, action: string, detail: string): DB =>
  ({ ...d, audit: [{ id: uid(), ts: Date.now(), action, detail }, ...d.audit].slice(0, 500) })
const custName = (d: DB, id: string) => d.customers.find(c => c.id === id)?.name || 'Customer'

/**
 * FIFO core: take diamonds from the oldest batch first, given what is already
 * used. Only batches bought on/before the sale date may cost the sale — a
 * batch bought later cannot have supplied an earlier (backdated) sale.
 * Returns uncovered > 0 when no eligible batch existed at all (cost unknown).
 */
function fifoTake(purchases: Purchase[], used: Map<string, number>, diamonds: number, saleDate?: string):
  { allocations: Allocation[]; cost: number; uncovered: number } {
  const batches = [...purchases]
    .filter(b => !saleDate || b.date <= saleDate)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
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
    // Sold more than eligible stock: cost the excess at the last eligible batch
    // rate so profit stays honest (batch remaining goes negative = oversold).
    const last = batches[batches.length - 1]
    const c = last.diamonds > 0 ? (last.costPkr * left) / last.diamonds : 0
    allocations.push({ purchaseId: last.id, diamonds: left, cost: c })
    used.set(last.id, (used.get(last.id) || 0) + left)
    cost += c; left = 0
  }
  return { allocations, cost, uncovered: left }
}

/**
 * Re-run FIFO costing for all sales from scratch (by date, then entry order).
 * Used after a sale add/edit/delete or stock batch delete so stock, batch
 * remaining and profit stay correct.
 */
export function recomputeFifo(purchases: Purchase[], sales: Sale[]): Sale[] {
  const used = new Map<string, number>()
  const byId = new Map<string, Sale>()
  const ordered = [...sales].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  for (const s of ordered) {
    const { allocations, cost, uncovered } = fifoTake(purchases, used, s.diamonds, s.date)
    byId.set(s.id, { ...s, allocations, fifoCost: cost, costWarning: uncovered > 0 || undefined })
  }
  return sales.map(s => byId.get(s.id)!)
}

/**
 * Per-DB derived totals, computed once and reused (WeakMap keyed by the DB
 * object, which is replaced on every change). Keeps Home/Customers fast even
 * with thousands of sales — tags and pending no longer rescan everything.
 */
interface Stats {
  batchUsed: Map<string, number>
  stock: number
  salesByCustomer: Map<string, Sale[]>
  pendingByCustomer: Map<string, number>
  diamondsByCustomer: Map<string, number>
  top3: Set<string>
}
const statsCache = new WeakMap<DB, Stats>()
function stats(db: DB): Stats {
  const hit = statsCache.get(db)
  if (hit) return hit
  const batchUsed = new Map<string, number>()
  const salesByCustomer = new Map<string, Sale[]>()
  const pendingByCustomer = new Map<string, number>()
  const diamondsByCustomer = new Map<string, number>()
  for (const s of db.sales) {
    for (const a of s.allocations) batchUsed.set(a.purchaseId, (batchUsed.get(a.purchaseId) || 0) + a.diamonds)
    const list = salesByCustomer.get(s.customerId) || []
    list.push(s); salesByCustomer.set(s.customerId, list)
    pendingByCustomer.set(s.customerId, (pendingByCustomer.get(s.customerId) || 0) + Math.max(0, s.amountPkr - s.paidPkr))
    diamondsByCustomer.set(s.customerId, (diamondsByCustomer.get(s.customerId) || 0) + s.diamonds)
  }
  for (const list of salesByCustomer.values())
    list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  const stock = db.purchases.reduce((t, p) => t + p.diamonds - (batchUsed.get(p.id) || 0), 0)
  const top3 = new Set([...diamondsByCustomer.entries()].filter(([, d]) => d > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id))
  const s: Stats = { batchUsed, stock, salesByCustomer, pendingByCustomer, diamondsByCustomer, top3 }
  statsCache.set(db, s)
  return s
}

export const batchRemaining = (db: DB, p: Purchase) => p.diamonds - (stats(db).batchUsed.get(p.id) || 0)
export const stockLeft = (db: DB) => stats(db).stock
export const customerSales = (db: DB, cid: string) => stats(db).salesByCustomer.get(cid) || []
export const customerPending = (db: DB, cid: string) => stats(db).pendingByCustomer.get(cid) || 0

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
 * Future-dated sales never count as "recent" activity.
 */
export function customerTag(db: DB, cid: string): Tag {
  const sales = customerSales(db, cid)
  const orders = sales.length
  if (orders === 0) return 'New'
  const totalDiamonds = stats(db).diamondsByCustomer.get(cid) || 0
  const now = Date.now()
  const dayMs = 86400000
  const saleTime = (s: Sale) => new Date(s.date + 'T00:00:00').getTime()
  const past = sales.filter(s => saleTime(s) <= now)
  const lastOrderDays = past.length ? Math.floor((now - Math.max(...past.map(saleTime))) / dayMs) : Number.MAX_SAFE_INTEGER
  const orders30 = past.filter(s => now - saleTime(s) <= 30 * dayMs).length
  const isTop3 = stats(db).top3.has(cid)

  if (totalDiamonds >= 500000 && (orders >= 5 || orders30 >= 2) && lastOrderDays <= 45) return 'VIP'
  if (isTop3 && totalDiamonds >= 300000 && orders >= 3 && lastOrderDays <= 60) return 'VIP'
  if ((orders >= 4 && lastOrderDays <= 60) || orders30 >= 3 ||
      (totalDiamonds >= 200000 && orders >= 3 && lastOrderDays <= 90)) return 'Regular'
  if (orders <= 1 || (orders <= 2 && totalDiamonds < 100000)) return 'New'
  return 'Rare'
}

/* ---------- Pure record operations (also used by tests) ---------- */

/** Delete a customer only when no sales/payments reference them. */
export function deleteCustomerFromDB(d: DB, id: string): { db: DB; ok: boolean } {
  if (d.sales.some(s => s.customerId === id) || d.payments.some(p => p.customerId === id))
    return { db: d, ok: false }
  return { db: audit({ ...d, customers: d.customers.filter(c => c.id !== id) }, 'Delete customer', custName(d, id)), ok: true }
}

/** Record a payment against the oldest unpaid sales first. Amount is capped at the due. */
export function recordPaymentInDB(d: DB, customerId: string, amount: number, date: string): { db: DB; applied: number } {
  if (!(amount > 0)) return { db: d, applied: 0 }
  let left = amount
  const allocs: { saleId: string; amount: number }[] = []
  const unpaid = d.sales.filter(s => s.customerId === customerId && s.amountPkr > s.paidPkr)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  const sales = d.sales.map(s => ({ ...s }))
  for (const u of unpaid) {
    if (left <= 0) break
    const pay = Math.min(u.amountPkr - u.paidPkr, left)
    sales.find(s => s.id === u.id)!.paidPkr += pay
    allocs.push({ saleId: u.id, amount: pay })
    left -= pay
  }
  const applied = amount - left
  if (applied <= 0) return { db: d, applied: 0 }
  const payment: Payment = { id: uid(), customerId, amountPkr: applied, date: isValidDate(date) ? date : today(), allocations: allocs, createdAt: Date.now() }
  return {
    db: audit({ ...d, sales, payments: [...d.payments, payment] },
      'Payment received', `Rs ${fmt(applied)} from ${custName(d, customerId)}`),
    applied,
  }
}

/** Delete a payment and subtract it back from the sales it had covered. */
export function deletePaymentFromDB(d: DB, id: string): DB {
  const p = d.payments.find(x => x.id === id)
  if (!p) return d
  const sales = d.sales.map(s => {
    const alloc = p.allocations.filter(a => a.saleId === s.id).reduce((t, a) => t + a.amount, 0)
    return alloc ? { ...s, paidPkr: Math.max(0, s.paidPkr - alloc) } : s
  })
  return audit({ ...d, sales, payments: d.payments.filter(x => x.id !== id) },
    'Delete payment', `Rs ${fmt(p.amountPkr)} from ${custName(d, p.customerId)} (${p.date})`)
}

/**
 * Delete a sale and clean up payment allocations that pointed at it, so the
 * payment history never references a sale that no longer exists. A payment
 * left with no allocations is removed; a partly-affected payment shrinks.
 */
export function deleteSaleFromDB(d: DB, id: string): DB {
  const s = d.sales.find(x => x.id === id)
  if (!s) return d
  const sales = recomputeFifo(d.purchases, d.sales.filter(x => x.id !== id))
  const payments = d.payments
    .map(p => {
      if (!p.allocations.some(a => a.saleId === id)) return p
      const allocations = p.allocations.filter(a => a.saleId !== id)
      return { ...p, allocations, amountPkr: allocations.reduce((t, a) => t + a.amount, 0) }
    })
    .filter(p => p.allocations.length > 0 && p.amountPkr > 0)
  return audit({ ...d, sales, payments }, 'Delete sale',
    `${fmt(s.diamonds)} diamonds, Rs ${fmt(s.amountPkr)} (${custName(d, s.customerId)})`)
}

/**
 * Edit a sale and keep the payment history in sync with the paid amount:
 * paid increased -> a payment record is added for the difference;
 * paid decreased -> the newest payment allocations for this sale shrink.
 */
export function updateSaleInDB(d: DB, id: string, edit: SaleEdit): DB {
  const old = d.sales.find(x => x.id === id)
  if (!old) return d
  const amountPkr = Math.max(0, edit.amountPkr)
  const paidPkr = Math.min(amountPkr, Math.max(0, edit.paidPkr))
  const editId = cleanChametId(edit.chametId || '')
  const updated: Sale = {
    ...old, date: edit.date, diamonds: Math.round(edit.diamonds), ratePerLakh: Math.max(0, edit.ratePerLakh),
    amountPkr, paidPkr,
    ...(paidPkr < amountPkr && edit.dueDate ? { dueDate: edit.dueDate } : { dueDate: undefined }),
    chametId: editId || undefined,
  }
  const sales = recomputeFifo(d.purchases, d.sales.map(s => s.id === id ? updated : s))
  let payments = d.payments
  const delta = paidPkr - old.paidPkr
  if (delta > 0) {
    payments = [...payments, {
      id: uid(), customerId: old.customerId, amountPkr: delta, date: today(),
      allocations: [{ saleId: id, amount: delta }], createdAt: Date.now(),
    }]
  } else if (delta < 0) {
    let cut = -delta
    payments = [...payments]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(p => {
        if (cut <= 0 || !p.allocations.some(a => a.saleId === id)) return p
        const allocations = p.allocations.map(a => {
          if (a.saleId !== id || cut <= 0) return a
          const take = Math.min(a.amount, cut)
          cut -= take
          return { ...a, amount: a.amount - take }
        }).filter(a => a.amount > 0)
        return { ...p, allocations, amountPkr: allocations.reduce((t, a) => t + a.amount, 0) }
      })
      .filter(p => p.allocations.length > 0 && p.amountPkr > 0)
      .sort((a, b) => a.createdAt - b.createdAt)
  }
  let next: DB = { ...d, sales, payments }
  const cust = d.customers.find(x => x.id === old.customerId)
  if (editId && cust && !customerIds(cust).includes(editId)) {
    const ids = [...customerIds(cust), editId]
    next = { ...next, customers: next.customers.map(x => x.id === cust.id ? { ...x, chametIds: ids, chametId: ids[0] } : x) }
    next = audit(next, 'Nayi Chamet ID', `${cust.name}: ${editId} (sale edit se save hui)`)
  }
  return audit(next, 'Edit sale',
    `${custName(d, old.customerId)}: ${fmt(old.diamonds)} diamonds Rs ${fmt(old.amountPkr)} (paid Rs ${fmt(old.paidPkr)}) -> ${fmt(updated.diamonds)} diamonds Rs ${fmt(amountPkr)} (paid Rs ${fmt(paidPkr)})`)
}

/** How long Admin Mode stays unlocked (5 minutes), then it auto-locks. */
export const ADMIN_MS = 5 * 60 * 1000

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [initial] = useState<LoadResult>(load)
  const [db, setDb] = useState<DB>(initial.db)
  const [saveError, setSaveError] = useState('')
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

  /* ---------- Cloud sync (Supabase) ---------- */
  const [syncUser, setSyncUser] = useState<User | null>(null)
  const [syncStatus, setSyncStatus] = useState<'off' | 'syncing' | 'synced' | 'error'>('off')
  const [lastSyncAt, setLastSyncAt] = useState(0)
  const [syncError, setSyncError] = useState('')
  const dbRef = useRef(db)
  dbRef.current = db
  const userRef = useRef<User | null>(null)
  userRef.current = syncUser
  // Stripped JSON last known to be in the cloud; uploads only when it changes.
  const cloudJsonRef = useRef<string | null>(null)
  // True once the login reconcile finished for the current user; edits made
  // before that must not upload over a cloud record we have not seen yet.
  const reconciledForRef = useRef('')
  const applyingRemoteRef = useRef(false)
  const syncBusyRef = useRef(false)
  const localUpdatedAtRef = useRef(0)
  if (!localUpdatedAtRef.current) {
    let stored = 0
    try { stored = Number(localStorage.getItem(UPDATED_KEY)) || 0 } catch { /* ignore */ }
    localUpdatedAtRef.current = stored || estimateLocalUpdatedAt(initial.db)
  }

  const markSynced = useCallback(() => {
    setLastSyncAt(Date.now()); setSyncStatus('synced'); setSyncError('')
  }, [])
  const markSyncError = useCallback((message: string) => {
    setSyncStatus('error'); setSyncError(message)
  }, [])

  /** Upload the current record (PIN stripped). Returns true on success. */
  const pushToCloud = useCallback(async (): Promise<boolean> => {
    const user = userRef.current
    if (!user) return false
    const snapshot = stripPin(dbRef.current)
    const json = JSON.stringify(snapshot)
    if (json === cloudJsonRef.current) { markSynced(); return true }
    setSyncStatus('syncing')
    const { error } = await supabase().from('app_state').upsert({
      owner: user.id, data: snapshot, updated_at: new Date().toISOString(),
    })
    if (error) {
      markSyncError('Cloud par save nahi hua. Internet check karo, record phone mein mehfooz hai aur baad mein khud sync ho jayega.')
      return false
    }
    cloudJsonRef.current = json
    markSynced()
    // Edited again while uploading: upload the newer state too.
    if (JSON.stringify(stripPin(dbRef.current)) !== json) return pushToCloud()
    return true
  }, [markSynced, markSyncError])

  /**
   * Login / manual reconcile: fetch the cloud row, decide who wins
   * (see decideSync), preserve the losing copy locally, then apply/upload.
   * First login with an empty cloud uploads the phone record as-is.
   */
  const reconcile = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const user = userRef.current
    if (!user) return { ok: false, message: 'Pehle login karo.' }
    if (syncBusyRef.current) return { ok: false, message: 'Sync pehle se chal raha hai.' }
    syncBusyRef.current = true
    setSyncStatus('syncing')
    try {
      const { data: row, error } = await supabase()
        .from('app_state').select('data, updated_at').eq('owner', user.id).maybeSingle()
      if (error) {
        markSyncError('Cloud se record nahi mila. Internet check kar ke dobara try karo.')
        return { ok: false, message: 'Cloud se rabta nahi hua. Record phone mein mehfooz hai.' }
      }
      const local = dbRef.current
      const cloudRaw = row?.data as DB | undefined
      const cloudCheck = cloudRaw ? validateBackup(cloudRaw) : null
      const cloud = cloudCheck?.ok ? cloudCheck.db! : null
      const cloudUpdatedAt = row?.updated_at ? new Date(row.updated_at).getTime() : 0
      const decision = decideSync(local, localUpdatedAtRef.current, cloud, cloudUpdatedAt)

      if (decision === 'download-cloud' && cloud) {
        // Preserve the phone copy before the cloud record replaces it.
        try { localStorage.setItem(PRE_SYNC_KEY, JSON.stringify(stripPin(local))) } catch { /* ignore */ }
        applyingRemoteRef.current = true
        setDb(normalizeDB(withLocalPin(cloud, local.settings.pin)))
        localUpdatedAtRef.current = cloudUpdatedAt
        try { localStorage.setItem(UPDATED_KEY, String(cloudUpdatedAt)) } catch { /* ignore */ }
        cloudJsonRef.current = JSON.stringify(stripPin(cloud))
        reconciledForRef.current = user.id
        markSynced()
        return { ok: true, message: 'Cloud wala record is phone par aa gaya hai.' }
      }
      if (decision === 'upload-local' && cloud &&
          JSON.stringify(stripPin(cloud)) !== JSON.stringify(stripPin(local))) {
        // Phone record is newer: keep the cloud copy locally before overwrite.
        try { localStorage.setItem(PRE_SYNC_KEY, JSON.stringify(stripPin(cloud))) } catch { /* ignore */ }
      }
      reconciledForRef.current = user.id
      cloudJsonRef.current = decision === 'already-same' ? JSON.stringify(stripPin(local)) : cloudJsonRef.current
      const ok = await pushToCloud()
      return ok
        ? { ok: true, message: decision === 'already-same' ? 'Record pehle se sync hai.' : 'Phone wala record cloud par save ho gaya hai.' }
        : { ok: false, message: 'Cloud par save nahi hua. Internet check karo.' }
    } finally {
      syncBusyRef.current = false
    }
  }, [markSynced, markSyncError, pushToCloud])

  // Session: restore on start, follow sign-in/out, reconcile on login.
  useEffect(() => {
    let alive = true
    supabase().auth.getSession().then(({ data }) => {
      if (alive && data.session?.user) setSyncUser(data.session.user)
    }).catch(() => { /* offline: app keeps working locally */ })
    const { data: sub } = supabase().auth.onAuthStateChange((_event, session) => {
      setSyncUser(session?.user ?? null)
    })
    return () => { alive = false; sub.subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    if (!syncUser) {
      reconciledForRef.current = ''
      cloudJsonRef.current = null
      setSyncStatus('off'); setSyncError('')
      return
    }
    if (reconciledForRef.current !== syncUser.id) void reconcile()
  }, [syncUser, reconcile])
  // Internet wapas aaye to adhoora sync poora karo.
  useEffect(() => {
    const onOnline = () => {
      if (!userRef.current) return
      if (reconciledForRef.current === userRef.current.id) void pushToCloud()
      else void reconcile()
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [pushToCloud, reconcile])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(db))
      setSaveError(prev => (prev ? '' : prev))
    } catch {
      setSaveError('Record phone mein save nahi ho raha (storage full ho sakti hai). Settings se backup bana lo.')
    }
    if (applyingRemoteRef.current) { applyingRemoteRef.current = false; return }
    // Local change: stamp it and schedule a debounced cloud upload.
    localUpdatedAtRef.current = Date.now()
    try { localStorage.setItem(UPDATED_KEY, String(localUpdatedAtRef.current)) } catch { /* ignore */ }
    const user = userRef.current
    if (!user || reconciledForRef.current !== user.id) return
    if (JSON.stringify(stripPin(db)) === cloudJsonRef.current) return
    const t = setTimeout(() => { void pushToCloud() }, 1500)
    return () => clearTimeout(t)
  }, [db, pushToCloud])
  useEffect(() => { document.documentElement.classList.toggle('dark', db.settings.dark) }, [db.settings.dark])
  useEffect(() => { document.documentElement.dataset.accent = db.settings.theme || 'teal' }, [db.settings.theme])

  const store = useMemo<Store>(() => ({
    db,
    dataWarning: initial.warning,
    saveError,
    admin,
    adminLeftSec,
    unlockAdmin: pin => {
      const p = pin.trim()
      if (db.settings.pin) {
        if (!verifyPin(db.settings.pin, p)) return false
      } else {
        // No PIN set yet: create the 4-digit PIN first (same PIN as PIN Lock), then unlock.
        if (!/^\d{4}$/.test(p)) return false
        setDb(d => audit({ ...d, settings: { ...d.settings, pin: hashPin(p) } }, 'PIN set', 'Admin Mode ke liye PIN lagaya'))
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
    addPurchase: (date, diamonds, costPkr, note) => {
      if (!isValidDate(date) || !(diamonds > 0) || !(costPkr > 0)) return
      setDb(d => audit(
        { ...d, purchases: [...d.purchases, { id: uid(), date, diamonds: Math.round(diamonds), costPkr, note, createdAt: Date.now() }] },
        'Buy stock', `${fmt(diamonds)} diamonds for Rs ${fmt(costPkr)}`))
    },
    deletePurchase: id => setDb(d => {
      const p = d.purchases.find(x => x.id === id)
      const purchases = d.purchases.filter(x => x.id !== id)
      return audit({ ...d, purchases, sales: recomputeFifo(purchases, d.sales) },
        'Delete stock batch', p ? `${fmt(p.diamonds)} diamonds, Rs ${fmt(p.costPkr)}` : id)
    }),
    addCustomer: (name, chametId, phone) => {
      const firstId = cleanChametId(chametId)
      const c: Customer = { id: uid(), name: name.trim(), chametId: firstId, chametIds: firstId ? [firstId] : [], phone, createdAt: Date.now() }
      setDb(d => audit({ ...d, customers: [...d.customers, c] }, 'Add customer', c.name))
      return c
    },
    updateCustomer: (id, name, phone) => {
      if (!name.trim()) return
      setDb(d => audit(
        { ...d, customers: d.customers.map(c => c.id === id ? { ...c, name: name.trim(), phone } : c) }, 'Edit customer', name.trim()))
    },
    addCustomerId: (customerId, chametId) => {
      const newId = cleanChametId(chametId)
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
    deleteCustomer: id => {
      const { db: next, ok } = deleteCustomerFromDB(db, id)
      if (ok) setDb(next)
      return ok
    },
    addSale: (customerId, date, diamonds, ratePerLakh, amountPkr, paidPkr, dueDate, chametId) => {
      const saleId = cleanChametId(chametId || '')
      const amount = Math.max(0, amountPkr)
      const paid = Math.min(amount, Math.max(0, paidPkr))
      const sale: Sale = {
        id: uid(), customerId, date: isValidDate(date) ? date : today(),
        diamonds: Math.round(Math.max(0, diamonds)), ratePerLakh: Math.max(0, ratePerLakh),
        amountPkr: amount, paidPkr: paid, fifoCost: 0, allocations: [], createdAt: Date.now(),
        ...(dueDate && paid < amount ? { dueDate } : {}), ...(saleId ? { chametId: saleId } : {}),
      }
      // Recompute FIFO for every sale so a backdated sale slots into the
      // correct place instead of costing from whatever stock is left now.
      const sales = recomputeFifo(db.purchases, [...db.sales, sale])
      const savedSale = sales.find(s => s.id === sale.id) || sale
      setDb(d => {
        let next: DB = { ...d, sales: recomputeFifo(d.purchases, [...d.sales.filter(s => s.id !== sale.id), sale]) }
        // New ID: save it to the customer record automatically.
        const c = d.customers.find(x => x.id === customerId)
        if (saleId && c && !customerIds(c).includes(saleId)) {
          const ids = [...customerIds(c), saleId]
          next = { ...next, customers: next.customers.map(x => x.id === customerId ? { ...x, chametIds: ids, chametId: ids[0] } : x) }
          next = audit(next, 'Nayi Chamet ID', `${c.name}: ${saleId} (sale se save hui)`)
        }
        return audit(next, 'Sale', `${fmt(sale.diamonds)} diamonds to ${custName(d, customerId)}${saleId ? ` (ID ${saleId})` : ''} for Rs ${fmt(amount)}`)
      })
      return savedSale
    },
    updateSale: (id, edit) => setDb(d => updateSaleInDB(d, id, edit)),
    deleteSale: id => setDb(d => deleteSaleFromDB(d, id)),
    recordPayment: (customerId, amount, date) => {
      const { db: next, applied } = recordPaymentInDB(db, customerId, amount, date)
      if (applied > 0) setDb(next)
      return applied
    },
    deletePayment: id => setDb(d => deletePaymentFromDB(d, id)),
    addExpense: (date, amountPkr, note) => {
      if (!isValidDate(date) || !(amountPkr > 0)) return
      setDb(d => audit(
        { ...d, expenses: [...d.expenses, { id: uid(), date, amountPkr, note, createdAt: Date.now() }] }, 'Expense', `Rs ${fmt(amountPkr)} ${note}`))
    },
    deleteExpense: id => setDb(d => {
      const e = d.expenses.find(x => x.id === id)
      return audit({ ...d, expenses: d.expenses.filter(x => x.id !== id) },
        'Delete expense', e ? `Rs ${fmt(e.amountPkr)}${e.note ? ' ' + e.note : ''} (${e.date})` : id)
    }),
    setSettings: patch => setDb(d => {
      const next = { ...patch }
      // PIN is only ever stored hashed.
      if (next.pin) next.pin = isHashedPin(next.pin) ? next.pin : hashPin(next.pin)
      let result: DB = { ...d, settings: { ...d.settings, ...next } }
      // Audit meaningful setting changes (not dark-mode toggles).
      if (patch.shopName !== undefined && patch.shopName !== d.settings.shopName)
        result = audit(result, 'Shop name change', patch.shopName || 'Diamond Manager')
      if (patch.defaultRatePerLakh !== undefined && patch.defaultRatePerLakh !== d.settings.defaultRatePerLakh)
        result = audit(result, 'Sale rate change', `Rs ${fmt(d.settings.defaultRatePerLakh)} -> Rs ${fmt(patch.defaultRatePerLakh)}/lakh`)
      if (patch.defaultStockRatePerLakh !== undefined && patch.defaultStockRatePerLakh !== d.settings.defaultStockRatePerLakh)
        result = audit(result, 'Stock rate change', `Rs ${fmt(d.settings.defaultStockRatePerLakh || 0)} -> Rs ${fmt(patch.defaultStockRatePerLakh)}/lakh`)
      if (patch.theme !== undefined && patch.theme !== d.settings.theme)
        result = audit(result, 'Theme change', patch.theme)
      if (patch.pin !== undefined && !!patch.pin !== !!d.settings.pin)
        result = audit(result, patch.pin ? 'PIN set' : 'PIN off', patch.pin ? 'PIN Lock lagaya' : 'PIN Lock band kiya')
      return result
    }),
    importDB: nd => {
      const check = validateBackup(nd)
      if (!check.ok || !check.db) return false
      setDb(d => audit(
        { ...check.db!, settings: { ...check.db!.settings, pin: d.settings.pin } },
        'Import backup',
        `Data restored from backup file (${check.counts!.customers} customers, ${check.counts!.sales} sales)`))
      return true
    },
    syncEmail: syncUser?.email || '',
    syncStatus, lastSyncAt, syncError,
    signUpSync: async (email, password) => {
      let data, error
      try { ({ data, error } = await supabase().auth.signUp({ email: email.trim().toLowerCase(), password })) }
      catch (e) { return { ok: false, message: authErrorMessage(e as { message?: string }) } }
      if (error) return { ok: false, message: 'Account nahi bana. ' + authErrorMessage(error) }
      if (!data.session)
        return { ok: true, message: 'Account ban gaya hai. Email par confirmation link aaya hoga, woh khol kar phir yahan login karo.' }
      return { ok: true, message: 'Account ban gaya aur login bhi ho gaya. Record cloud par sync ho raha hai.' }
    },
    signInSync: async (email, password) => {
      let error
      try { ({ error } = await supabase().auth.signInWithPassword({ email: email.trim().toLowerCase(), password })) }
      catch (e) { return { ok: false, message: authErrorMessage(e as { message?: string }) } }
      if (error) return { ok: false, message: authErrorMessage(error) }
      return { ok: true, message: 'Login ho gaya. Record sync ho raha hai.' }
    },
    signOutSync: async () => { await supabase().auth.signOut().catch(() => { /* local session clears anyway */ }) },
    syncNow: () => reconcile(),
  }), [db, admin, adminLeftSec, saveError, initial.warning, syncUser, syncStatus, lastSyncAt, syncError, reconcile])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
