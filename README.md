# 💎 Diamond Manager

Chamet diamonds ki khareed/bech ka record app. **Android APK + Web**, ek hi code.
Design light aur friendly hai: bare buttons, saaf cards, simple English/Roman Urdu labels.
Dark mode bhi hai (upar 🌙 button).

## Features

- **Home:** stock remaining, aaj ki sales/profit, month net profit, total udhaar, low-stock warning (1 lakh se kam), recent sales
- **Sale:** customer search (naam / Chamet ID / phone), wahi se new customer, package chips (15k, 20k, 30k, 40k, 54k, 1 Lakh), diamonds ↔ rate ↔ amount auto-calc, Full Paid / Partial / Udhaar, **Repeat last order**
- **Stock:** purchase batches, cost per lakh, har batch ke bache hue diamonds (FIFO), margin preview
- **Pending (Udhaar):** sab se zyada udhaar pehle, payment record (purani sale se pehle kategi), WhatsApp reminder button, payment history
- **Customers:** auto tags (⭐ VIP top 3, Regular 5+ orders, New), history, total diamonds/spent/profit/udhaar, edit/delete
- **Report:** Aaj / 7 din / Mahina / Sab / Custom date, diamonds sold, sales, FIFO cost, gross + net profit, roz ka table, batch-wise, top clients, **Excel/CSV download**, expenses
- **Settings (⚙️):** default sale rate, PIN lock, dark mode, **backup download/import (JSON)**, audit log
- Profit hamesha **FIFO** se: pehle purana batch bikta hai.

## Data kahan save hota hai?

Abhi **local-first** hai: data phone (APK) ya browser (web) ke andar save hota hai, koi account nahi chahiye.
Is ka matlab: APK aur web ka data abhi **alag alag** hai. Ek se doosre par le jane ke liye
Settings → **Backup Download** kar ke file doosri jagah **Backup Import** kar lo.

**Asli auto-sync ke liye** Supabase lagana hoga (free tier kaafi hai):
1. supabase.com par project banao
2. `supabase/schema.sql` ko SQL Editor mein run karo (tables + row level security ready hai)
3. `.env.example` ko `.env` bana kar `VITE_SUPABASE_URL` aur `VITE_SUPABASE_ANON_KEY` daalo
4. Phir data layer (`src/lib/store.tsx`) mein Supabase sync jodna hoga — structure isi liye alag rakha hai

## Versions (latest stable, Dec 2026 mein check kiye)

| Cheez | Version |
|---|---|
| React | 19.3.1 |
| Vite | 8.4.6 |
| TypeScript | 7.1.2 |
| Tailwind CSS | 4.3.5 |
| Capacitor (core/android/cli) | 9.2.1 |
| @vitejs/plugin-react | 6.4.0 |
| Gradle (Android) | 9.8.2, AGP 9.4.1, compileSdk 37 |

Update karna ho to: `npm update` phir `npm run build` se check kar lo. Code saaf hisso mein hai:
`src/screens/` (har screen alag), `src/lib/store.tsx` (data + FIFO logic), `src/components/ui.tsx` (shared design).

## Web chalana

```bash
npm install
npm run dev      # local test
npm run build    # production build (dist/)
```

`dist/` folder ko Vercel/Netlify par daal do, web version live ho jayega.

## Android APK banana

Zaroorat: JDK 21 + Android SDK (platform 37, build-tools 37).

```bash
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
# APK yahan milega: android/app/build/outputs/apk/debug/app-debug.apk
```

APK phone mein copy kar ke install kar lo ("unknown apps" allow karna pad sakta hai).
Ye debug APK hai, apne phone ke liye theek hai. Play Store ke liye signed release build chahiye hoga.

> Note: is VM mein Gradle daemon ka IPC masla hai (`Could not dispatch a message to the daemon`),
> is liye yahan APK compile nahi ho saka. JDK 21 + Android SDK 37 `~/workspace/tools/` mein install kar diye hain.
> Kisi normal computer/Android Studio par upar wali commands se APK ban jayega.

## Pehli dafa use

1. **Stock** tab: apna maujooda stock batch add karo (diamonds + total cost)
2. ⚙️ Settings: apna default sale rate set karo (masalan 5000/lakh)
3. **Sale** tab: customer banao/chuno, package dabao, payment choose karo, Save
4. Hafte mein ek dafa Settings se **backup download** kar ke apne paas rakh lo
