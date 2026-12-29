/**
 * Shared UI building blocks: cards, labels, inputs (including phone input with
 * country selector), buttons, customer tag badge, empty states and stats.
 * Big tap targets and numeric keyboards are deliberate: the app is used on a
 * phone, one-handed, while dealing with customers.
 */
import React from 'react'
import { Tag } from '../lib/store'
import { COUNTRIES, parsePhone, joinPhone } from '../lib/utils'
import { Icon } from './icons'

export const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white dark:bg-slate-800 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 ${className}`}>{children}</div>
)

export const Label = ({ children }: { children: React.ReactNode }) => (
  <label className="block text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1.5">{children}</label>
)

export const inputCls = 'w-full h-14 px-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 text-lg font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-accent-500'

export const NumInput = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} inputMode="numeric" className={inputCls + ' ' + (props.className || '')} />
)
export const TextInput = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} className={inputCls + ' ' + (props.className || '')} />
)

/** Search field with a flat search icon inside. */
export const SearchInput = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <div className={`relative ${props.className || ''}`}>
    <Icon name="search" size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
    <input {...props} className={inputCls + ' !pl-12'} />
  </div>
)

/** Phone input: country selector (default Pakistan +92) + number field. Value is saved in full "+92 3xx..." format. */
export const PhoneInput = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const parsed = parsePhone(value)
  // Remember the picked country even while the number is empty.
  const [picked, setPicked] = React.useState(parsed.code)
  const code = parsed.national ? parsed.code : picked
  const national = parsed.national
  const country = COUNTRIES.find(c => c.code === code) || COUNTRIES[0]
  return (
    <div className="flex gap-2">
      <select value={code} onChange={e => { setPicked(e.target.value); onChange(joinPhone(e.target.value, national)) }} aria-label="Country code"
        className="h-14 shrink-0 px-2 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 text-base font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-accent-500">
        {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.flag} +{c.code}</option>)}
      </select>
      <input value={national} onChange={e => onChange(joinPhone(code, e.target.value))}
        inputMode="tel" placeholder={country.example} aria-label="Phone number"
        className={inputCls + ' flex-1 min-w-0'} />
    </div>
  )
}

export const PrimaryBtn = ({ children, onClick, disabled, className = '' }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) => (
  <button onClick={onClick} disabled={disabled}
    className={`h-14 px-6 rounded-2xl bg-accent-600 active:bg-accent-700 disabled:opacity-40 text-white text-lg font-bold shadow-sm inline-flex items-center justify-center gap-2 ${className}`}>{children}</button>
)

export const SoftBtn = ({ children, onClick, disabled, className = '' }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) => (
  <button onClick={onClick} disabled={disabled}
    className={`h-12 px-4 rounded-2xl bg-accent-50 dark:bg-slate-700 text-accent-700 dark:text-accent-300 font-semibold active:bg-accent-100 disabled:opacity-50 inline-flex items-center justify-center gap-2 ${className}`}>{children}</button>
)

export const TagBadge = ({ tag }: { tag: Tag }) => {
  if (!tag) return null
  const styles: Record<string, string> = {
    VIP: 'bg-amber-100 text-amber-700',
    Regular: 'bg-accent-100 text-accent-700',
    New: 'bg-sky-100 text-sky-700',
    Rare: 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  }
  return <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${styles[tag]}`}>{tag === 'VIP' && <Icon name="star" size={12} />}{tag}</span>
}

export const Empty = ({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) => (
  <div className="text-center py-10">
    <div className="mb-3 flex justify-center text-slate-300 dark:text-slate-600">{icon}</div>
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
