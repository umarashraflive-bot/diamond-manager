/**
 * Data model for Diamond Manager.
 * Everything is stored as one DB object (localStorage today, Supabase later).
 * Optional fields were added over time so old data and old backups keep loading;
 * normalizeDB() in store.tsx fills in the newer shape on load/import.
 */
export interface Purchase { id: string; date: string; diamonds: number; costPkr: number; note?: string; createdAt: number }
export interface Customer {
  id: string; name: string
  /** Default/primary Chamet ID. Kept for old data/backup compatibility; always mirrors chametIds[0]. */
  chametId: string
  /** All of the customer's Chamet IDs, first one is the default. Missing in old data; built from chametId on load. */
  chametIds?: string[]
  phone: string; createdAt: number
}
export interface Allocation { purchaseId: string; diamonds: number; cost: number }
export interface Sale {
  id: string; customerId: string; date: string; diamonds: number; ratePerLakh: number;
  amountPkr: number; paidPkr: number; fifoCost: number; allocations: Allocation[]; createdAt: number
  /** Udhaar due date (optional). Missing on sales recorded before this feature. */
  dueDate?: string
  /** Which Chamet ID this sale recharged. Missing on older sales. */
  chametId?: string
  /** True when no stock batch existed on/before the sale date, so FIFO cost is unknown (0). */
  costWarning?: boolean
}
export interface PaymentAlloc { saleId: string; amount: number }
export interface Payment { id: string; customerId: string; amountPkr: number; date: string; allocations: PaymentAlloc[]; createdAt: number }
export interface Expense { id: string; date: string; amountPkr: number; note: string; createdAt: number }
export interface AuditEntry { id: string; ts: number; action: string; detail: string }
export type ThemeColor = 'teal' | 'orange' | 'blue' | 'purple' | 'pink' | 'rose' | 'amber' | 'indigo'
export interface Settings {
  /** Shop/business name printed on the receipt card. Missing in old data; defaults to "Diamond Manager". */
  shopName?: string
  defaultRatePerLakh: number
  /** Default stock purchase rate (Rs per 100,000 diamonds). 0 = off, cost is typed by hand. Missing in old data. */
  defaultStockRatePerLakh?: number
  pin: string; dark: boolean; theme: ThemeColor
}
export interface DB {
  purchases: Purchase[]; customers: Customer[]; sales: Sale[]; payments: Payment[];
  expenses: Expense[]; audit: AuditEntry[]; settings: Settings
}
export const emptyDB = (): DB => ({
  purchases: [], customers: [], sales: [], payments: [], expenses: [], audit: [],
  settings: { shopName: 'Diamond Manager', defaultRatePerLakh: 5000, defaultStockRatePerLakh: 4700, pin: '', dark: false, theme: 'teal' },
})
