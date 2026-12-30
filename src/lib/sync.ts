/**
 * Supabase cloud sync.
 *
 * The whole record (one DB object, same shape as localStorage) lives in a
 * single `app_state` row per user as jsonb. Row Level Security means a user
 * can only read/write their own row, so the anon key below is safe to ship
 * in the APK/web build — it identifies the project, not the user. The user
 * signs in with email + password inside the app (Settings > Cloud Sync).
 *
 * Sync rules (see decideSync):
 * - Cloud empty + phone has a record  -> phone record uploads (first login).
 * - Phone empty + cloud has a record  -> cloud record downloads.
 * - Both have records                 -> the newer one wins; the loser is
 *   preserved under a local backup key before anything is overwritten.
 * - The PIN never leaves the device: it is stripped before upload and the
 *   device PIN is kept when a cloud record is applied.
 * - Offline: the app keeps working locally; changes upload when back online.
 */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { DB } from './types'

const SUPABASE_URL = 'https://anxskbxgjesmqimeaavw.supabase.co'
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFueHNrYnhnamVzbXFpbWVhYXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1ODQyNzIsImV4cCI6MjExNDE2MDI3Mn0.pAwQhA0ORdsX2-TO4uVTaFfHpLCrJFWlmBa4VtdinGg'

/**
 * Session storage that never throws. The single-file web demo is often opened
 * inside a sandboxed preview (file:// or an in-app viewer) where touching
 * localStorage throws a SecurityError; Supabase auth would then fail the
 * login even with the right password, while the APK (normal WebView storage)
 * works. Fall back to in-memory storage there: login + sync still work for
 * that session, it just is not remembered after closing.
 */
const memoryStore = new Map<string, string>()
const safeStorage = {
  getItem: (k: string) => {
    try { return localStorage.getItem(k) } catch { return memoryStore.get(k) ?? null }
  },
  setItem: (k: string, v: string) => {
    try { localStorage.setItem(k, v) } catch { memoryStore.set(k, v) }
  },
  removeItem: (k: string) => {
    try { localStorage.removeItem(k) } catch { /* ignore */ }
    memoryStore.delete(k)
  },
}

let client: SupabaseClient | null = null
export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
        storage: safeStorage,
      },
    })
  }
  return client
}

/**
 * Turn a Supabase auth error into a message that says what actually went
 * wrong (the raw message/code stays visible for diagnosis). Previously every
 * failure — wrong password, no internet, blocked request in a preview —
 * showed the same "password check karo", which hid the real cause.
 */
export function authErrorMessage(error: { message?: string; code?: string; status?: number } | null | undefined): string {
  const msg = (error?.message || '').trim()
  const code = error?.code || ''
  const detail = [code, msg].filter(Boolean).join(': ')
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg))
    return 'Login nahi hua: email ya password ghalat hai. Password ahista se check kar ke dobara likho.' + (detail ? ` (${detail})` : '')
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg))
    return 'Login nahi hua: email confirm nahi hua. Email par aaya confirmation link kholo, phir login karo.' + (detail ? ` (${detail})` : '')
  if (error?.status === 429 || /rate limit|too many/i.test(msg))
    return 'Login nahi hua: bohat zyada koshishein ho gayi hain. Kuch minute ruk kar dobara try karo.' + (detail ? ` (${detail})` : '')
  if (/failed to fetch|network|load failed|fetch/i.test(msg) || !msg)
    return 'Login nahi hua: internet se rabta nahi ho raha. Internet check karo; agar demo kisi app ke andar khula hai to file ko browser (Chrome) mein khol kar try karo.' + (detail ? ` (${detail})` : '')
  return 'Login nahi hua.' + (detail ? ` Wajah: ${detail}` : '')
}

export type { User }

/** DB copy safe to upload: identical record, but the PIN is removed. */
export function stripPin(db: DB): DB {
  return { ...db, settings: { ...db.settings, pin: '' } }
}

/** True when the record holds anything worth protecting (not a fresh install). */
export function hasRecords(db: DB): boolean {
  return db.purchases.length > 0 || db.customers.length > 0 || db.sales.length > 0 ||
    db.payments.length > 0 || db.expenses.length > 0
}

export type SyncDecision = 'upload-local' | 'download-cloud' | 'already-same'

/**
 * Decide which side wins a sync.
 * `cloud` is null when the user has no cloud row yet (first login).
 * Timestamps are epoch ms of the last change on each side.
 */
export function decideSync(
  local: DB, localUpdatedAt: number,
  cloud: DB | null, cloudUpdatedAt: number,
): SyncDecision {
  if (!cloud) return 'upload-local' // first login: phone record goes up, never wiped
  const localHas = hasRecords(local)
  const cloudHas = hasRecords(cloud)
  if (localHas && !cloudHas) return 'upload-local'
  if (!localHas && cloudHas) return 'download-cloud'
  if (!localHas && !cloudHas) {
    return JSON.stringify(stripPin(local)) === JSON.stringify(stripPin(cloud))
      ? 'already-same' : 'upload-local'
  }
  // Both sides have records: newer wins. A tie with different content keeps
  // the cloud copy (it is the shared one); the local copy is preserved first.
  if (JSON.stringify(stripPin(local)) === JSON.stringify(stripPin(cloud))) return 'already-same'
  return localUpdatedAt > cloudUpdatedAt ? 'upload-local' : 'download-cloud'
}

/** Apply a downloaded cloud record, keeping this device's PIN. */
export function withLocalPin(cloud: DB, localPin: string): DB {
  return { ...cloud, settings: { ...cloud.settings, pin: localPin } }
}

/** Best guess for "when did this local record last change" (old installs). */
export function estimateLocalUpdatedAt(db: DB): number {
  let latest = 0
  for (const list of [db.purchases, db.customers, db.sales, db.payments, db.expenses])
    for (const r of list) latest = Math.max(latest, r.createdAt || 0)
  for (const a of db.audit) latest = Math.max(latest, a.ts || 0)
  return latest
}
