/**
 * Flat single-color SVG icons for the whole app, one style system:
 * 24x24 viewBox, stroke 1.9, round caps/joins, color via currentColor.
 * Size comes from the size prop, color from the parent's text-* class
 * (theme accent where relevant; semantic green/red stays semantic).
 * Note: the diamond itself intentionally stays the 💎 emoji, not an SVG.
 */
import type { JSX } from 'react'

export type IconName =
  | 'home' | 'tag' | 'box' | 'ledger' | 'users' | 'chart'
  | 'moon' | 'sun' | 'gear' | 'x' | 'check' | 'chevronDown'
  | 'chevronRight' | 'arrowLeft' | 'plus' | 'search' | 'warning'
  | 'money' | 'banknote' | 'palette' | 'download' | 'upload' | 'star'
  | 'receipt' | 'calendar' | 'clock' | 'phone' | 'whatsapp' | 'repeat'
  | 'half' | 'lock' | 'archive' | 'checkCircle' | 'alertCircle'
  | 'shield' | 'pencil' | 'trash' | 'share' | 'cloud'

const PATHS: Record<IconName, JSX.Element> = {
  home: (<>
    <path d="M3.5 10.5 12 3.5l8.5 7" />
    <path d="M5.5 9v11h13V9" />
    <path d="M9.5 20v-5.5h5V20" />
  </>),
  tag: (<>
    <path d="M3.5 3.5h7.6L20.5 13a2 2 0 0 1 0 2.8l-4.7 4.7a2 2 0 0 1-2.8 0L3.5 11.1z" />
    <circle cx="7.6" cy="7.6" r="1.4" fill="currentColor" stroke="none" />
  </>),
  box: (<>
    <path d="M12 3.2 20.5 7.8v8.4L12 20.8 3.5 16.2V7.8z" />
    <path d="M3.5 7.8 12 12.4l8.5-4.6" />
    <path d="M12 12.4v8.4" />
  </>),
  ledger: (<>
    <rect x="5.5" y="3" width="13" height="18" rx="2" />
    <path d="M9 8h6" />
    <path d="M9 12h6" />
    <path d="M9 16h3.5" />
  </>),
  users: (<>
    <circle cx="9" cy="8" r="3.4" />
    <path d="M2.8 20c.7-3.3 3.2-5.2 6.2-5.2s5.5 1.9 6.2 5.2" />
    <path d="M15.6 4.9a3.4 3.4 0 0 1 0 6.3" />
    <path d="M16.4 15c2.5.4 4.4 2.2 5 5" />
  </>),
  chart: (<>
    <path d="M6.5 20v-5.5" />
    <path d="M12 20V6" />
    <path d="M17.5 20v-8.5" />
    <path d="M3.5 20.8h17" />
  </>),
  moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
  sun: (<>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4 19 19M19 5l-1.6 1.6M6.6 17.4 5 19" />
  </>),
  gear: (<>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
  </>),
  x: <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" />,
  check: <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />,
  chevronDown: <path d="M5.5 9.5 12 16l6.5-6.5" />,
  chevronRight: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  arrowLeft: (<>
    <path d="M20 12H4.5" />
    <path d="M10.5 5.5 4 12l6.5 6.5" />
  </>),
  plus: <path d="M12 4.5v15M4.5 12h15" />,
  search: (<>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m15.8 15.8 4.7 4.7" />
  </>),
  warning: (<>
    <path d="M12 3.8 21.5 20h-19z" />
    <path d="M12 10v4.2" />
    <circle cx="12" cy="17.2" r="0.6" fill="currentColor" stroke="none" />
  </>),
  money: (<>
    <rect x="2.8" y="6" width="18.4" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.8" />
    <path d="M6 9.2h.01M18 14.8h.01" />
  </>),
  banknote: (<>
    <rect x="2.8" y="6" width="18.4" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.8" />
    <path d="M2.8 9.5h2.7M18.5 14.5h2.7" />
  </>),
  palette: (<>
    <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.8 0-.7-.4-1.1-.4-1.7 0-.9.7-1.5 1.7-1.5H17a4.5 4.5 0 0 0 4.5-4.5C21.5 6.9 17.2 3.5 12 3.5z" />
    <circle cx="7.5" cy="10" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="7" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="16.5" cy="10" r="1.1" fill="currentColor" stroke="none" />
  </>),
  download: (<>
    <path d="M12 3.5v11" />
    <path d="m6.5 10 5.5 5.5L17.5 10" />
    <path d="M4 20.5h16" />
  </>),
  upload: (<>
    <path d="M12 14.5v-11" />
    <path d="m6.5 8.5 5.5-5.5 5.5 5.5" />
    <path d="M4 20.5h16" />
  </>),
  star: <path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />,
  receipt: (<>
    <path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z" />
    <path d="M9 8h6M9 12h6" />
  </>),
  calendar: (<>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 9.8h17M8 3v4M16 3v4" />
  </>),
  clock: (<>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>),
  phone: (<>
    <rect x="7" y="2.8" width="10" height="18.4" rx="2.2" />
    <path d="M10.8 18.2h2.4" />
  </>),
  whatsapp: (<>
    <path d="M12 3.5a8.5 8.5 0 0 0-7.3 12.8L3.5 20.5l4.3-1.1A8.5 8.5 0 1 0 12 3.5z" />
    <path d="M9.2 8.6c.2-.5.5-.5.8-.5h.5c.2 0 .4 0 .5.4l.6 1.4c.1.2 0 .4-.1.6l-.4.5c.5 1 1.4 1.9 2.4 2.4l.5-.4c.2-.1.4-.2.6-.1l1.4.6c.4.1.4.3.4.5v.5c0 .3 0 .6-.5.8-2.9.8-7.5-3.8-6.7-6.7z" fill="currentColor" stroke="none" />
  </>),
  repeat: (<>
    <path d="M20 12a8 8 0 1 1-2.3-5.6" />
    <path d="M20.5 3.5v4h-4" />
  </>),
  half: (<>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none" />
  </>),
  lock: (<>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    <circle cx="12" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
  </>),
  archive: (<>
    <rect x="3" y="4" width="18" height="4.5" rx="1.2" />
    <path d="M5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V8.5" />
    <path d="M9.5 12.5h5" />
  </>),
  checkCircle: (<>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m8.3 12.4 2.5 2.5 4.9-5.3" />
  </>),
  alertCircle: (<>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 8v4.5" />
    <circle cx="12" cy="15.8" r="0.6" fill="currentColor" stroke="none" />
  </>),
  shield: (<>
    <path d="M12 3l7 2.5V11c0 4.6-3 8.1-7 10-4-1.9-7-5.4-7-10V5.5z" />
    <path d="m9 11.6 2.1 2.1 3.9-4.2" />
  </>),
  pencil: (<>
    <path d="M4 20l1-4L16.5 4.5a2.12 2.12 0 0 1 3 3L8 19z" />
    <path d="m14.5 6.5 3 3" />
  </>),
  trash: (<>
    <path d="M4 7h16" />
    <path d="M9.5 7V4.5h5V7" />
    <path d="M6.5 7l1 13h9l1-13" />
    <path d="M10 11v5.5M14 11v5.5" />
  </>),
  share: (<>
    <circle cx="6" cy="12" r="2.6" />
    <circle cx="17.5" cy="5.5" r="2.6" />
    <circle cx="17.5" cy="18.5" r="2.6" />
    <path d="m8.3 10.8 6.9-4M8.3 13.2l6.9 4" />
  </>),
  cloud: <path d="M7 18.5h10.2a4.3 4.3 0 0 0 .8-8.5A6 6 0 0 0 6.4 8.6 4.8 4.8 0 0 0 7 18.5z" />,
}

export function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`}
      fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}
