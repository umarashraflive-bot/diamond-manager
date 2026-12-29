/**
 * Small shared helpers: formatting, dates, phone numbers, sale packages
 * and the list of theme accent colors shown in Settings.
 */
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36)
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
export const pkr = (n: number) => 'Rs ' + fmt(n)
export const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
export const niceDate = (iso: string) => {
  const d = new Date((iso || '') + 'T00:00:00')
  if (isNaN(d.getTime())) return iso || '—'
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
export const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
export const monthStart = () => today().slice(0, 8) + '01'
export const num = (v: string) => { const n = parseFloat(v.replace(/,/g, '')); return isNaN(n) ? 0 : n }

/** True for a real calendar date in yyyy-mm-dd form (rejects '', '2026-13-40', etc.). */
export const isValidDate = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false
  const d = new Date(iso + 'T00:00:00')
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso
}
/** True when the date is after today (future entries distort profit/tags). */
export const isFutureDate = (iso: string) => isValidDate(iso) && iso > today()

/** Chamet IDs are digits only; strip spaces/paste junk so "123 456" and "123456" are one ID. */
export const cleanChametId = (v: string) => (v || '').replace(/[^0-9]/g, '')
/** Empty is allowed (ID optional); a given ID must be 4-15 digits. */
export const isValidChametId = (v: string) => { const c = cleanChametId(v); return c === '' || /^\d{4,15}$/.test(c) }

/** Empty phone is allowed; a given number needs a plausible national length. */
export const isValidPhone = (phone: string) => {
  if (!(phone || '').trim()) return true
  const { national } = parsePhone(phone)
  return national.length >= 7 && national.length <= 12
}

/**
 * PIN storage: never keep the plain PIN. This is a salted one-way hash
 * (cyrb53-based) — not bank-grade, but the PIN no longer sits readable in
 * localStorage or in a shared backup. Old plain PINs still verify once and
 * are migrated to the hash on load (see normalizeDB).
 */
export const hashPin = (pin: string) => {
  const s = 'diamond-manager-pin:' + pin
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 'h1:' + (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16)
}
export const isHashedPin = (stored: string) => (stored || '').startsWith('h1:')
export const verifyPin = (stored: string, pin: string) =>
  !!stored && (isHashedPin(stored) ? stored === hashPin(pin.trim()) : stored === pin.trim())

/** Escape one CSV cell; leading =,+,-,@ get a quote so Excel cannot run them as formulas. */
export const csvCell = (v: string) => {
  const s = /^[=+\-@\t\r]/.test(v) ? "'" + v : v
  return '"' + s.replace(/"/g, '""') + '"'
}
export const waLink = (phone: string, msg: string) => {
  let p = phone.replace(/[^0-9]/g, '')
  if (p.startsWith('0')) p = '92' + p.slice(1)
  return 'https://wa.me/' + p + '?text=' + encodeURIComponent(msg)
}

/** Phone country codes. Default Pakistan. */
export const COUNTRIES = [
  { code: '92', flag: '🇵🇰', name: 'Pakistan', example: '3xx xxxxxxx' },
  { code: '91', flag: '🇮🇳', name: 'India', example: '98xxx xxxxx' },
  { code: '880', flag: '🇧🇩', name: 'Bangladesh', example: '1xxx xxxxxx' },
  { code: '971', flag: '🇦🇪', name: 'UAE', example: '5x xxx xxxx' },
  { code: '966', flag: '🇸🇦', name: 'Saudi Arabia', example: '5x xxx xxxx' },
  { code: '44', flag: '🇬🇧', name: 'UK', example: '7xxx xxxxxx' },
  { code: '1', flag: '🇺🇸', name: 'USA', example: 'xxx xxx xxxx' },
]
/**
 * Split a saved number into country code + national number.
 * Old formats still work: "03xx...", "+92 3xx...", "923xx...", bare "3xx...".
 */
export function parsePhone(phone: string): { code: string; national: string } {
  const raw = (phone || '').trim()
  const digits = raw.replace(/[^0-9]/g, '')
  if (!digits) return { code: '92', national: '' }
  if (digits.startsWith('0')) return { code: '92', national: digits.slice(1) }
  // Check longer codes first (880/971/966), then 92/91/44, finally 1.
  for (const c of [...COUNTRIES].sort((a, b) => b.code.length - a.code.length)) {
    if (digits.startsWith(c.code) && digits.length > c.code.length + 6) {
      return { code: c.code, national: digits.slice(c.code.length) }
    }
  }
  return { code: '92', national: digits }
}
/** Save country code + national number in "+92 3xx..." format. */
export function joinPhone(code: string, national: string): string {
  let n = national.replace(/[^0-9]/g, '')
  if (n.startsWith('0')) n = n.slice(1)
  return n ? `+${code} ${n}` : ''
}
export const addDays = (iso: string, n: number) => {
  const d = new Date((iso || today()) + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
/** Days from today until a date (negative = already passed). */
export const daysUntil = (iso: string) =>
  Math.round((new Date(iso + 'T00:00:00').getTime() - new Date(today() + 'T00:00:00').getTime()) / 86400000)
export const PACKAGES = [
  { label: '15k', diamonds: 15000 }, { label: '20k', diamonds: 20000 },
  { label: '30k', diamonds: 30000 }, { label: '40k', diamonds: 40000 },
  { label: '54k', diamonds: 54000 }, { label: '1 Lakh', diamonds: 100000 },
]

/** Theme accent colors selectable in Settings. Swatch is the preview color. */
export const THEMES: { id: import('./types').ThemeColor; name: string; swatch: string }[] = [
  { id: 'teal', name: 'Teal', swatch: '#0d9488' },
  { id: 'orange', name: 'Orange', swatch: '#ea580c' },
  { id: 'blue', name: 'Blue', swatch: '#2563eb' },
  { id: 'purple', name: 'Purple', swatch: '#7c3aed' },
  { id: 'pink', name: 'Pink', swatch: '#db2777' },
  { id: 'rose', name: 'Rose', swatch: '#e11d48' },
  { id: 'amber', name: 'Amber', swatch: '#d97706' },
  { id: 'indigo', name: 'Indigo', swatch: '#4f46e5' },
]
