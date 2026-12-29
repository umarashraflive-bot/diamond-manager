/**
 * Saving/sharing text files (backup JSON, report CSV).
 *
 * The plain web download trick (blob URL + <a download> click) silently does
 * nothing inside the Capacitor WebView, so on native we write the file with
 * the Filesystem plugin instead — same approach as the receipt card in
 * receipt.ts. On web the normal browser download still applies.
 */
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

const isNative = () => Capacitor.isNativePlatform()

function webDownload(name: string, text: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/**
 * Save a text file and return a message saying where it landed.
 * - Web: browser download.
 * - APK: Documents/DiamondManager first, then the app folder.
 * Throws with a readable message if every location fails.
 */
export async function saveTextFile(name: string, text: string, type = 'text/plain'): Promise<string> {
  if (!isNative()) {
    webDownload(name, text, type)
    return `${name} download ho gaya hai.`
  }
  try { await Filesystem.requestPermissions() } catch { /* fall through to the next location */ }
  const tries: { directory: Directory; path: string; label: string }[] = [
    { directory: Directory.Documents, path: `DiamondManager/${name}`, label: `Save ho gaya: Documents/DiamondManager/${name}` },
    { directory: Directory.External, path: `DiamondManager/${name}`, label: `Save ho gaya app ke folder mein: DiamondManager/${name}. Share button se bhej kar safe rakh lo.` },
  ]
  let lastErr: unknown = null
  for (const t of tries) {
    try {
      await Filesystem.writeFile({ path: t.path, data: text, directory: t.directory, encoding: Encoding.UTF8, recursive: true })
      return t.label
    } catch (e) { lastErr = e }
  }
  throw new Error(`File save nahi hui${lastErr instanceof Error ? `: ${lastErr.message}` : ''}`)
}

/**
 * Share a text file (WhatsApp/email etc. to keep it safe).
 * - APK: writes to cache and opens the phone share sheet.
 * - Web: Web Share API where supported; otherwise downloads and says so.
 * Returns a message for the UI; a user cancelling the share sheet is not an error.
 */
export async function shareTextFile(name: string, text: string, type = 'text/plain', title = 'Diamond Manager'): Promise<string> {
  if (isNative()) {
    const written = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
    try {
      await Share.share({ title, files: [written.uri] })
    } catch (e) {
      if (e instanceof Error && /cancel/i.test(e.message)) return 'Share band kar diya.'
      throw new Error(`Share nahi hua: ${e instanceof Error ? e.message : 'unknown error'}`)
    }
    return 'Share ho gaya.'
  }
  const file = new File([text], name, { type })
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean }
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    try { await nav.share({ title, files: [file] }) } catch { return 'Share band kar diya.' }
    return 'Share ho gaya.'
  }
  webDownload(name, text, type)
  return 'Is browser mein share nahi hota, file download kar di hai — wahan se bhej do.'
}
