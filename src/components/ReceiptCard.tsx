/**
 * Receipt card preview modal: shows the generated card image with
 * "Card Save Karo" and "Share Karo" buttons. When onDone is provided a Done
 * button is shown too (after a sale, to return Home); otherwise just Close.
 */
import { useMemo, useState } from 'react'
import { ReceiptData, drawReceipt, saveReceipt, shareReceipt } from '../lib/receipt'
import { Icon } from './icons'

export default function ReceiptCard({ data, onClose, onDone }: {
  data: ReceiptData
  onClose: () => void
  onDone?: () => void
}) {
  const preview = useMemo(() => {
    try { return drawReceipt(data).toDataURL('image/png') } catch { return '' }
  }, [data])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState<'save' | 'share' | ''>('')

  const doSave = async () => {
    setBusy('save'); setMsg('')
    try { setMsg(await saveReceipt(data)) }
    catch { setMsg('Card save nahi hua. Share Karo se bhej kar wahan se save kar lo.') }
    setBusy('')
  }
  const doShare = async () => {
    setBusy('share'); setMsg('')
    try {
      const ok = await shareReceipt(data)
      if (!ok) setMsg('Is browser mein share nahi hota. Card Save Karo se download kar ke bhej do.')
    } catch (e) {
      // User dismissed the share sheet: stay silent.
      if (!(e instanceof Error) || !/cancel|abort/i.test(e.message)) {
        setMsg('Share nahi hua. Card Save Karo try karo.')
      }
    }
    setBusy('')
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3"
      role="dialog" aria-modal="true" aria-label="Recharge receipt card"
      onClick={onClose}>
      <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-sm max-h-[92vh] overflow-y-auto p-4 space-y-3"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-lg text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Icon name="receipt" size={20} className="text-accent-600 dark:text-accent-300" />Recharge Receipt Card
          </h2>
          <button onClick={onClose} aria-label="Band karo"
            className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300">
            <Icon name="x" size={18} />
          </button>
        </div>
        {preview
          ? <img src={preview} alt="Recharge receipt card" className="w-full rounded-2xl border border-slate-200 dark:border-slate-700" />
          : <p className="text-slate-500 py-6 text-center">Card preview nahi bana.</p>}
        {msg && <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-slate-700 rounded-xl px-3 py-2">{msg}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={doSave} disabled={!!busy}
            className="h-14 rounded-2xl bg-accent-600 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2">
            <Icon name="download" size={19} />{busy === 'save' ? 'Save ho raha…' : 'Card Save Karo'}
          </button>
          <button onClick={doShare} disabled={!!busy}
            className="h-14 rounded-2xl bg-emerald-600 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2">
            <Icon name="share" size={19} />{busy === 'share' ? 'Share ho raha…' : 'Share Karo'}
          </button>
        </div>
        <button onClick={onDone || onClose}
          className="w-full h-12 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold">
          {onDone ? 'Done' : 'Band Karo'}
        </button>
      </div>
    </div>
  )
}
