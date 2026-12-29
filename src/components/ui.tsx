import React from 'react'
import { Tag } from '../lib/store'

export const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white dark:bg-slate-800 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 ${className}`}>{children}</div>
)

export const Label = ({ children }: { children: React.ReactNode }) => (
  <label className="block text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1.5">{children}</label>
)

export const inputCls = 'w-full h-14 px-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 text-lg font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500'

export const NumInput = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} inputMode="numeric" className={inputCls + ' ' + (props.className || '')} />
)
export const TextInput = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} className={inputCls + ' ' + (props.className || '')} />
)

export const PrimaryBtn = ({ children, onClick, disabled, className = '' }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) => (
  <button onClick={onClick} disabled={disabled}
    className={`h-14 px-6 rounded-2xl bg-teal-600 active:bg-teal-700 disabled:opacity-40 text-white text-lg font-bold shadow-sm ${className}`}>{children}</button>
)

export const SoftBtn = ({ children, onClick, className = '' }: { children: React.ReactNode; onClick?: () => void; className?: string }) => (
  <button onClick={onClick}
    className={`h-12 px-4 rounded-2xl bg-teal-50 dark:bg-slate-700 text-teal-700 dark:text-teal-300 font-semibold active:bg-teal-100 ${className}`}>{children}</button>
)

export const TagBadge = ({ tag }: { tag: Tag }) => {
  if (!tag) return null
  const styles: Record<string, string> = {
    VIP: 'bg-amber-100 text-amber-700',
    Regular: 'bg-teal-100 text-teal-700',
    New: 'bg-sky-100 text-sky-700',
  }
  return <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${styles[tag]}`}>{tag === 'VIP' ? '⭐ VIP' : tag}</span>
}

export const Empty = ({ icon, title, sub }: { icon: string; title: string; sub: string }) => (
  <div className="text-center py-10">
    <div className="text-5xl mb-3">{icon}</div>
    <div className="font-bold text-slate-700 dark:text-slate-200 text-lg">{title}</div>
    <div className="text-slate-500 dark:text-slate-400 mt-1">{sub}</div>
  </div>
)

export const Stat = ({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: string }) => (
  <Card className="!p-4">
    <div className="text-sm font-semibold text-slate-500 dark:text-slate-400">{label}</div>
    <div className={`text-2xl font-extrabold mt-1 ${accent || 'text-slate-800 dark:text-slate-100'}`}>{value}</div>
    {sub && <div className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{sub}</div>}
  </Card>
)

export function confirmDelete(what: string): boolean {
  return window.confirm(`Delete ${what}?\n\nYe wapas nahi aayega.`)
}
