export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36)
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
export const pkr = (n: number) => 'Rs ' + fmt(n)
export const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
export const niceDate = (iso: string) => {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
export const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
export const monthStart = () => today().slice(0, 8) + '01'
export const num = (v: string) => { const n = parseFloat(v.replace(/,/g, '')); return isNaN(n) ? 0 : n }
export const waLink = (phone: string, msg: string) => {
  let p = phone.replace(/[^0-9]/g, '')
  if (p.startsWith('0')) p = '92' + p.slice(1)
  return 'https://wa.me/' + p + '?text=' + encodeURIComponent(msg)
}
export function download(filename: string, text: string, type = 'text/plain') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export const PACKAGES = [
  { label: '15k', diamonds: 15000 }, { label: '20k', diamonds: 20000 },
  { label: '30k', diamonds: 30000 }, { label: '40k', diamonds: 40000 },
  { label: '54k', diamonds: 54000 }, { label: '1 Lakh', diamonds: 100000 },
]
