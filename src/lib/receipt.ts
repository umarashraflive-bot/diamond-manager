/**
 * Recharge Receipt Card: a small professional PNG card to send the customer
 * after a sale. Drawn on a canvas (no image library), colored with the current
 * theme accent. The pending line/stamp only appears when udhaar is still due;
 * a fully paid sale gets a green PAID stamp instead.
 */
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { fmt, pkr, niceDate } from './utils'

export interface ReceiptData {
  /** Sale id, used to make the saved file name unique. */
  saleId?: string
  /** Shop name printed at the top and with the thank-you line. Falls back to "Diamond Manager". */
  shopName?: string
  customerName: string
  chametId: string
  diamonds: number
  amountPkr: number
  paidPkr: number
  date: string
  dueDate?: string
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

/** Read a theme accent shade from CSS variables, falling back to default teal. */
function accent(shade: string, fallback: string): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(`--accent-${shade}`).trim()
    return v || fallback
  } catch { return fallback }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Shrink the font until the text fits the given width. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number): number {
  let s = size
  ctx.font = `${weight} ${s}px ${FONT}`
  while (ctx.measureText(text).width > maxWidth && s > 18) {
    s -= 4
    ctx.font = `${weight} ${s}px ${FONT}`
  }
  return s
}

/** Fit text into a width: shrink the font, then truncate with … if still too long. */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number): string {
  fitFont(ctx, text, weight, size, maxWidth)
  if (ctx.measureText(text).width <= maxWidth) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1)
  return t + '…'
}

export function drawReceipt(d: ReceiptData): HTMLCanvasElement {
  const shop = (d.shopName || '').trim() || 'Diamond Manager'
  const pending = Math.max(0, d.amountPkr - d.paidPkr)
  const isPaid = pending <= 0

  // Decide the rows first so the card height is exactly what is needed.
  const infoRows: [string, string][] = [['Customer', d.customerName]]
  if (d.chametId) infoRows.push(['Chamet ID', d.chametId])
  infoRows.push(['Date', niceDate(d.date)])
  const moneyRows: { label: string; value: string; color: string; bold?: boolean }[] = [
    { label: 'Total Amount', value: pkr(d.amountPkr), color: '#0f172a', bold: true },
    { label: 'Paid', value: pkr(d.paidPkr), color: '#059669' },
  ]
  if (!isPaid) {
    moneyRows.push({ label: 'Pending', value: pkr(pending), color: '#e11d48', bold: true })
    if (d.dueDate) moneyRows.push({ label: 'Wapsi ki date', value: niceDate(d.dueDate), color: '#e11d48' })
  }

  const W = 1080
  const M = 36            // card ka bahar wala margin
  const PAD = 84          // card ke andar ka padding
  const headerH = 246
  const rowH = 92
  const heroH = 224
  // Fixed card height: Paid and Pending cards are exactly the same size.
  // Always reserve 3 info rows and 4 money rows, whatever is filled.
  const infoSlots = 3
  const moneySlots = 4
  const footerH = 330     // Shukriya lines + stamp in its own band below
  const H = M * 2 + headerH + 56 + infoSlots * rowH + 44 + heroH + 52
    + moneySlots * rowH + 18 + footerH

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const a50 = accent('50', '#f0fdfa'), a100 = accent('100', '#ccfbf1')
  const a500 = accent('500', '#14b8a6')
  const a700 = accent('700', '#0f766e'), a800 = accent('800', '#115e59')

  // Background: light accent wash with a white card in the middle.
  ctx.fillStyle = a100
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.18)'
  ctx.shadowBlur = 36
  ctx.shadowOffsetY = 10
  roundRect(ctx, M, M, W - M * 2, H - M * 2, 56)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()

  // Clip everything to the card so the header corners stay rounded.
  ctx.save()
  roundRect(ctx, M, M, W - M * 2, H - M * 2, 56)
  ctx.clip()

  // Header: theme accent gradient band.
  const grad = ctx.createLinearGradient(M, M, W - M, M + headerH)
  grad.addColorStop(0, a500)
  grad.addColorStop(1, a800)
  ctx.fillStyle = grad
  ctx.fillRect(M, M, W - M * 2, headerH)
  // Decorative soft circles.
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  for (const [cx, cy, r] of [[W - 130, M + 30, 120], [W - 250, M + headerH - 10, 70], [M + 40, M + headerH + 30, 60]] as const) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
  }
  ctx.textBaseline = 'middle'
  // Shop name bold and centered, grouped with the 💎.
  ctx.fillStyle = '#ffffff'
  const shopText = fitText(ctx, shop, 900, 76, W - M * 2 - PAD * 2 - 110)
  const shopW = ctx.measureText(shopText).width
  ctx.font = `72px ${FONT}`
  const gemW = ctx.measureText('💎').width
  const gap = 18
  const startX = (W - (gemW + gap + shopW)) / 2
  ctx.textAlign = 'left'
  ctx.fillText('💎', startX, M + 102)
  fitFont(ctx, shopText, 900, 76, W - M * 2 - PAD * 2 - 110)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(shopText, startX + gemW + gap, M + 96)
  ctx.textAlign = 'center'
  ctx.font = `600 36px ${FONT}`
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText('Recharge Receipt · Chamet Diamonds', W / 2, M + 168)

  let y = M + headerH + 56
  const left = M + PAD
  const right = W - M - PAD

  const drawRow = (label: string, value: string, color = '#1e293b', bold = false) => {
    ctx.textAlign = 'left'
    ctx.font = `600 32px ${FONT}`
    ctx.fillStyle = '#94a3b8'
    ctx.fillText(label.toUpperCase(), left, y + rowH / 2)
    const labelW = ctx.measureText(label.toUpperCase()).width
    ctx.textAlign = 'right'
    const shown = fitText(ctx, value, bold ? 800 : 700, 46, right - left - labelW - 48)
    ctx.fillStyle = color
    ctx.fillText(shown, right, y + rowH / 2)
    y += rowH
  }
  const dashed = () => {
    ctx.save()
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 3
    ctx.setLineDash([12, 12])
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke()
    ctx.restore()
  }

  for (const [label, value] of infoRows) drawRow(label, value)
  y += (infoSlots - infoRows.length) * rowH
  y += 6
  dashed()
  y += 38

  // Diamonds hero box.
  roundRect(ctx, left, y, right - left, heroH, 40)
  ctx.fillStyle = a50
  ctx.fill()
  ctx.strokeStyle = a100
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.textAlign = 'center'
  const heroText = `💎 ${fmt(d.diamonds)}`
  fitFont(ctx, heroText, 800, 96, right - left - 80)
  ctx.fillStyle = a800
  ctx.fillText(heroText, W / 2, y + heroH / 2 - 34)
  ctx.font = `700 38px ${FONT}`
  ctx.fillStyle = a700
  ctx.fillText('Diamonds Recharge', W / 2, y + heroH / 2 + 58)
  y += heroH + 52

  for (const r of moneyRows) drawRow(r.label, r.value, r.color, r.bold)
  // Reserved empty money slots keep Paid/Pending cards the same height.
  const emptySlots = moneySlots - moneyRows.length
  if (emptySlots > 0) {
    if (isPaid) {
      ctx.textAlign = 'center'
      ctx.font = `700 38px ${FONT}`
      ctx.fillStyle = '#059669'
      ctx.fillText('✓ Full payment mil gayi hai', W / 2, y + (emptySlots * rowH) / 2)
    }
    y += emptySlots * rowH
  }
  y += 18
  dashed()

  // Footer: thank-you lines, then the stamp in its own clear band below
  // them so it never covers the text.
  ctx.textAlign = 'center'
  ctx.font = `700 40px ${FONT}`
  ctx.fillStyle = '#334155'
  ctx.fillText('Shukriya! 💎', W / 2, y + 72)
  const footerName = fitText(ctx, `— ${shop}`, 700, 34, right - left - 40)
  ctx.fillStyle = a700
  ctx.fillText(footerName, W / 2, y + 128)

  // Stamp: green PAID when fully paid, red PENDING Rs X when udhaar remains.
  const stampText = isPaid ? '✓ PAID' : `PENDING ${pkr(pending)}`
  const stampColor = isPaid ? '#059669' : '#e11d48'
  ctx.save()
  ctx.translate(W / 2, y + 238)
  ctx.rotate(-0.2)
  fitFont(ctx, stampText, 800, 46, W - M * 2 - PAD * 2 - 68)
  const tw = ctx.measureText(stampText).width
  roundRect(ctx, -tw / 2 - 34, -46, tw + 68, 92, 20)
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.fill()
  ctx.strokeStyle = stampColor
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.fillStyle = stampColor
  ctx.fillText(stampText, 0, 4)
  ctx.restore()

  ctx.restore()
  return canvas
}

export const receiptFileName = (d: ReceiptData) => {
  const now = new Date()
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(n => String(n).padStart(2, '0')).join('')
  const name = d.customerName.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'customer'
  const tail = d.saleId ? '-' + d.saleId.slice(-4) : ''
  return `diamond-receipt-${name}-${d.date}-${time}${tail}.png`
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Card image nahi bani'))), 'image/png'))
}

const isNative = () => Capacitor.isNativePlatform()

/**
 * Save the card.
 * - Web: downloads the PNG.
 * - APK (Capacitor): tries the gallery location (Pictures/DiamondManager)
 *   first, then Documents, finally the app folder. The returned message
 *   says where it actually landed (scoped storage may block the gallery).
 */
export async function saveReceipt(d: ReceiptData): Promise<string> {
  const canvas = drawReceipt(d)
  const name = receiptFileName(d)
  if (!isNative()) {
    const blob = await canvasBlob(canvas)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    return 'Card download ho gaya hai.'
  }
  const base64 = canvas.toDataURL('image/png').split(',')[1]
  try { await Filesystem.requestPermissions() } catch { /* no permission: fall through to the next location */ }
  const tries: { directory: Directory; path: string; label: string }[] = [
    { directory: Directory.ExternalStorage, path: `Pictures/DiamondManager/${name}`, label: 'Card gallery mein save ho gaya (Pictures/DiamondManager).' },
    { directory: Directory.Documents, path: `DiamondManager/${name}`, label: 'Card Documents/DiamondManager folder mein save ho gaya.' },
    { directory: Directory.External, path: `DiamondManager/${name}`, label: 'Card app ke folder mein save ho gaya. Share button se customer ko bhej sakte ho.' },
  ]
  let lastErr: unknown = null
  for (const t of tries) {
    try {
      await Filesystem.writeFile({ path: t.path, data: base64, directory: t.directory, recursive: true })
      return t.label
    } catch (e) { lastErr = e }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Card save nahi hua')
}

/**
 * Share the card (WhatsApp etc.).
 * - APK: Capacitor Share opens the phone share sheet.
 * - Web: Web Share API where the browser supports file sharing.
 * Returns false when unsupported so the UI can suggest saving instead.
 */
export async function shareReceipt(d: ReceiptData): Promise<boolean> {
  const canvas = drawReceipt(d)
  const name = receiptFileName(d)
  const shop = (d.shopName || '').trim() || 'Diamond Manager'
  const pending = Math.max(0, d.amountPkr - d.paidPkr)
  const text = `💎 ${fmt(d.diamonds)} diamonds recharge ho gaye${d.chametId ? ` (Chamet ID: ${d.chametId})` : ''} — ${pkr(d.amountPkr)}${pending > 0 ? `, pending ${pkr(pending)}` : ', paid ✓'}\nShukriya! — ${shop}`
  if (isNative()) {
    const base64 = canvas.toDataURL('image/png').split(',')[1]
    const written = await Filesystem.writeFile({ path: name, data: base64, directory: Directory.Cache })
    await Share.share({ title: shop + ' Recharge Receipt', text, files: [written.uri] })
    return true
  }
  const blob = await canvasBlob(canvas)
  const file = new File([blob], name, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean }
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    await nav.share({ title: shop + ' Recharge Receipt', text, files: [file] })
    return true
  }
  return false
}
