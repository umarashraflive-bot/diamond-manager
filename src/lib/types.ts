export interface Purchase { id: string; date: string; diamonds: number; costPkr: number; note?: string; createdAt: number }
export interface Customer { id: string; name: string; chametId: string; phone: string; createdAt: number }
export interface Allocation { purchaseId: string; diamonds: number; cost: number }
export interface Sale {
  id: string; customerId: string; date: string; diamonds: number; ratePerLakh: number;
  amountPkr: number; paidPkr: number; fifoCost: number; allocations: Allocation[]; createdAt: number
}
export interface PaymentAlloc { saleId: string; amount: number }
export interface Payment { id: string; customerId: string; amountPkr: number; date: string; allocations: PaymentAlloc[]; createdAt: number }
export interface Expense { id: string; date: string; amountPkr: number; note: string; createdAt: number }
export interface AuditEntry { id: string; ts: number; action: string; detail: string }
export interface Settings { defaultRatePerLakh: number; pin: string; dark: boolean }
export interface DB {
  purchases: Purchase[]; customers: Customer[]; sales: Sale[]; payments: Payment[];
  expenses: Expense[]; audit: AuditEntry[]; settings: Settings
}
export const emptyDB = (): DB => ({
  purchases: [], customers: [], sales: [], payments: [], expenses: [], audit: [],
  settings: { defaultRatePerLakh: 5000, pin: '', dark: false },
})
