# 💎 Diamond Manager

Chamet diamonds ki khareed/bech (buy/sell) ka record app. **Android APK + Web**, ek hi code
(React + TypeScript + Tailwind, Capacitor se APK banta hai).
Design light aur friendly hai: bare buttons, saaf cards, simple English/Roman Urdu labels,
flat single-color icons. Dark/light mode upar wale moon/sun button se badalta hai.

## Features

- **Home:** stock remaining, aaj ki sales/profit, month net profit, total udhaar,
  low-stock warning (1 lakh se kam), recent sales
- **Sale:** customer search (naam / koi bhi Chamet ID / phone), wahi se new customer
  (phone par country selector, default Pakistan +92), package chips
  (15k, 20k, 30k, 40k, 54k, 1 Lakh) ya custom diamonds, diamonds ↔ rate ↔ amount auto-calc,
  Full Paid / Partial / Udhaar one-tap, **Repeat last order** (pichli Chamet ID ke saath)
- **Multiple Chamet IDs:** ek customer ki kai IDs record mein rehti hain. Sale par ek hi
  field hai — saved IDs chips mein, nayi ID paste karo to sale save hote hi record mein
  add ho jati hai. Har sale ke saath woh ID save hoti hai jis par recharge hua.
  Customer page par ID add/default hota hai, delete sirf Admin Mode mein.
- **Udhaar due date:** Partial/Udhaar sale par wapsi ki date select hoti hai
  (Kal / 3 din / 1 hafta / 15 din / 1 mahina chips). Pending par overdue laal badge,
  aaj/kal amber reminder, overdue customer sab se upar.
- **Recharge Receipt Card:** sale save hote hi professional card (PNG) banta hai —
  shop name bold center mein, customer, Chamet ID, diamonds, amount, hara **PAID** stamp;
  pending line sirf tab jab udhaar ho. **Card Save Karo** (gallery/download) aur
  **Share Karo** (WhatsApp waghera) button hain. Customer history se purani sale ka
  card bhi dobara ban sakta hai.
- **Stock:** purchase batches, cost per lakh, har batch ke bache hue diamonds (FIFO),
  margin preview. Default stock rate set ho to diamonds likhte hi cost khud bhar jata hai.
- **Pending (Udhaar):** overdue pehle, phir sab se zyada udhaar; Chamet ID, udhaar date,
  kitna pay ho chuka, aakhri payment date; payment record (purani sale se pehle kategi),
  WhatsApp reminder (due date ke saath), payment history.
- **Customers:** auto tags quantity + regularity se — **VIP** (bari quantity + regular),
  **Regular** (bar bar aane wala), **New**, **Rare** (kabhi kabhar wala); history,
  total diamonds/spent/profit/udhaar.
- **Report:** Aaj / 7 din / Mahina / Sab / Custom date, diamonds sold, sales, FIFO cost,
  gross + net profit, roz ka table, batch-wise, top clients, **Excel/CSV download**, expenses.
- **Settings:** **Shop Name** (receipt card par print hota hai), collapsible **Rates**
  panel (default sale rate + default stock rate), collapsible **Theme Color** panel
  (8 accent colors: Teal, Orange, Blue, Purple, Pink, Rose, Amber, Indigo — dark/light
  dono mein lagta hai), **Admin Mode**, PIN lock, backup download/import (JSON), audit log.
- **Admin Mode:** Delete/Edit button aam haalat mein dikhte hi nahi. Settings se PIN
  (wahi PIN Lock wala) daal kar 5 minute ke liye on hota hai, phir khud band.
  Sale edit, payment delete, customer/stock/expense delete aur backup import
  sirf Admin Mode mein hote hain. Roz ka kaam bina is ke chalta hai.
- **PIN Lock:** app khulne par PIN maangta hai (Admin Mode se alag kaam, PIN ek hi hai).
- Profit hamesha **FIFO** se: pehle purana stock batch bikta hai. Sale edit/delete ya
  batch delete par saara FIFO hisaab dobara lag jata hai, record hamesha sahi rehta hai.

## Data kahan save hota hai?

**Local-first + Cloud Sync (Supabase):** data phone (APK) ya browser (web) ke
andar save hota hai, app offline bhi chalti hai. Settings → **Cloud Sync** mein
email/password se account bana kar login karo to poora record Supabase ke
`app_state` table mein sync honay lagta hai (har user ki apni row, RLS se sirf
owner parh/likh sakta hai). App uninstall kar ke dobara install karo ya phone
badal lo, login karte hi record khud wapas aa jata hai; web version par bhi
wohi record dikhta hai. Pehli login par phone wala record cloud par jata hai,
udta nahi. Dono jagah record ho to naya wala jeetta hai, purana local backup
key mein mehfooz rehta hai. **PIN cloud par kabhi nahi jata.**
Backup Save/Share/Import bhi wesay hi hai (import Admin Mode mein hota hai).

Supabase setup: `supabase/schema.sql` ko SQL Editor mein run karo (ek `app_state`
table + RLS). Project URL aur anon key `src/lib/sync.ts` mein hain (anon key
public hoti hai, hifazat login + RLS se hai).

## Code structure

```
src/
  App.tsx              App shell: header, bottom nav, PIN lock, Settings sheet
  screens/             Home, Sale, Stock, Pending, Customers, Report
  lib/store.tsx        Data + FIFO + tags + Admin Mode + audit log (central store)
  lib/types.ts         Data model (purane data ke liye optional fields)
  lib/utils.ts         Formatting, dates, phone, packages, theme list
  lib/receipt.ts       Recharge Receipt Card (canvas PNG, save/share)
  lib/sync.ts          Supabase cloud sync (login, reconcile rules, PIN strip)
  components/ui.tsx    Shared design: cards, inputs, buttons, badges
  components/icons.tsx Flat single-color SVG icons (diamond 💎 emoji hi rehta hai)
  components/ReceiptCard.tsx  Receipt preview modal
  index.css            Theme accent variables (8 colors) + Tailwind
android/               Capacitor Android project
supabase/schema.sql    Cloud sync schema (app_state table + RLS)
```

## Versions (latest stable, Dec 2026 mein check kiye)

| Cheez | Version |
|---|---|
| React | 19.3.1 |
| Vite | 8.4.6 |
| TypeScript | 7.1.2 |
| Tailwind CSS | 4.3.5 |
| Capacitor (core/android/cli) | 9.2.1 |
| Capacitor plugins | filesystem 9.0.0, share 9.0.3 |
| @vitejs/plugin-react | 6.4.0 |
| Gradle (Android) | 9.8.2, AGP 9.4.1, compileSdk 37 |
| Node (cloud build) | 24 (Capacitor CLI ko Node 24+ chahiye) |

Update karna ho to: `npm update` phir `npm run build` se check kar lo.

## Web chalana

```bash
npm install
npm run dev      # local test
npm run build    # production build (dist/)
```

`dist/` folder ko Hostinger/Vercel/Netlify par daal do, web version live ho jayega.
Ek single-file demo bhi banta hai (`diamond-manager-web.html`, dist ko inline kar ke) —
ye git mein nahi jata, build se dobara ban jata hai.

## Android APK banana

### GitHub Actions cloud build (asal tareeqa)

Repo: https://github.com/umarashraflive-bot/diamond-manager

`.github/workflows/build-apk.yml` har push to `main` par (ya manually
**Actions → Build Android APK → Run workflow** se) APK banata hai:
Node 24 + JDK 21 + Gradle 9.8.2 → `npm ci` → `npm run build` →
`npx cap sync android` → `gradle assembleDebug` → artifact
**diamond-manager-apk** upload hota hai. Actions run khol kar artifact
download karo, andar `app-debug.apk` milega. Phone mein install kar lo
("unknown apps" allow karna pad sakta hai). Ye debug APK hai, apne phone ke
liye theek hai; Play Store ke liye signed release build chahiye hoga.

Note: launcher/splash ke liye vector drawables use hote hain aur
`gradle-wrapper.jar` / `*.png` git mein nahi jate (cloud build Gradle
action se leta hai), is liye repo halka aur text-only rehta hai.

### Local build (apne computer par)

Zaroorat: JDK 21 + Android SDK (platform 37, build-tools 37), Node 24+.

```bash
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

## Pehli dafa use

1. **Stock** tab: apna maujooda stock batch add karo (diamonds + total cost)
2. Settings: **Shop Name** likho (receipt card par aayega), default sale/stock rate
   set karo, pasandeeda **Theme Color** choose karo
3. **Sale** tab: customer banao/chuno, Chamet ID check karo, package dabao,
   payment choose karo, Save — receipt card customer ko bhej do
4. Hafte mein ek dafa Settings se **backup download** kar ke apne paas rakh lo
