/**
 * Build the single-file web demo (diamond-manager-web.html) from dist/.
 * Run `npm run build` first, then `node scripts/make-demo.mjs`.
 *
 * The demo sets window.__DM_DEMO__ before the app loads, which makes the
 * store use separate localStorage keys (diamond-manager-demo-v1...). So the
 * demo always starts from an empty record — login then downloads the real
 * cloud record — and it never reads or touches the real app/web record
 * (diamond-manager-v1) saved in the same browser. The one-time clear below
 * also wipes any demo record left by an older demo file, once per demo
 * version; the Supabase login session is deliberately kept.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const assets = readdirSync(join(root, 'dist', 'assets'))
const jsFile = assets.find(f => f.endsWith('.js'))
const cssFile = assets.find(f => f.endsWith('.css'))
if (!jsFile || !cssFile) throw new Error('dist/assets mein JS/CSS nahi mila — pehle npm run build chalao')
const js = readFileSync(join(root, 'dist', 'assets', jsFile), 'utf8')
const css = readFileSync(join(root, 'dist', 'assets', cssFile), 'utf8')

// Bump this when a fresh demo must start empty again in the same browser.
const DEMO_VERSION = '2026-12-30-loginfix'
const demoBoot = `<script>
window.__DM_DEMO__ = true;
try {
  var clearedKey = 'diamond-manager-demo-cleared-${DEMO_VERSION}';
  if (!localStorage.getItem(clearedKey)) {
    localStorage.removeItem('diamond-manager-demo-v1');
    localStorage.removeItem('diamond-manager-demo-v1-updated-at');
    localStorage.setItem(clearedKey, '1');
  }
} catch (e) { /* storage unavailable: demo still starts empty */ }
</script>`

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<meta name="theme-color" content="#0d9488" />
<title>Diamond Manager</title>
<style>${css}</style>
${demoBoot}
</head>
<body>
<div id="root"></div>
<script type="module">${js}</script>
</body>
</html>
`
writeFileSync(join(root, 'diamond-manager-web.html'), html)
console.log('diamond-manager-web.html ban gaya:', Math.round(html.length / 1024), 'KB')
