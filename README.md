<div align="center">

<img src="docs/banner.svg" alt="Price Scout" width="100%">

### See what the item you're viewing costs everywhere else — instantly.

A browser extension that reads the product on any store page and shows live prices for the **same item across other vendors, cheapest first**.

<br>

![License](https://img.shields.io/badge/license-MIT-3ecf8e)
![Manifest](https://img.shields.io/badge/manifest-v3-5b8cff)
![Browsers](https://img.shields.io/badge/Chrome%20·%20Edge%20·%20Firefox-supported-5b8cff)
![Proxy](https://img.shields.io/badge/proxy-Bun%20%2B%20TypeScript-f9f1e1)
![PRs](https://img.shields.io/badge/PRs-welcome-3ecf8e)

<br>

<img src="docs/demo.png" alt="Price Scout popup comparing prices for the same product across Walmart, Best Buy, Target, and Amazon" width="360">

<sub><i>Mockup of the popup — swap in a real screenshot/GIF after you run it (see <a href="#screenshots">Screenshots</a>).</i></sub>

</div>

## How it works

```
 Product page ──(content script reads title+price)──▶ Popup
       │                                                 │
       │                                          POST /compare
       ▼                                                 ▼
   your browser                              Local proxy (Bun)  ──▶ Google Shopping (Serper)
```

- **Content script** (`content/scraper.js`) extracts the product title and current price from the page DOM. It has tuned selectors for Amazon, Walmart, Best Buy, Target, and eBay, plus a generic Open Graph / schema.org fallback for any other store.
- **Popup** (`popup/`) sends the product query to a small local proxy and renders the ranked vendor list.
- **Local proxy** (`proxy/server.ts`) calls Google Shopping (via Serper), normalizes and sorts the prices, and returns clean JSON. **The API key lives only in the proxy's `.env` — never in the browser.**

## Screenshots

The image at the top is a mockup of the popup. Once you've run it on a real product page, replace it with a genuine capture so the page reflects the real thing:

1. Open the popup on a product page with live results showing.
2. Capture it:
   - **Still:** macOS `Cmd+Shift+4` then Spacebar to grab just the popup window; Windows use Snipping Tool.
   - **GIF (nicer):** record a few seconds with [Kap](https://getkap.co) (macOS) or [ScreenToGif](https://www.screentogif.com) (Windows).
3. Save it as `docs/demo.png` (or `docs/demo.gif` and update the path in the README header).
4. Commit and push:
   ```bash
   git add docs/ README.md && git commit -m "Add real screenshot" && git push
   ```

## Setup (about 5 minutes)

### 1. Start the price proxy

You need [Bun](https://bun.sh) and a free Serper key.

```bash
cd price-scout/proxy
cp .env.example .env
# Edit .env and paste your key from https://serper.dev (2,500 free queries)
bun run server.ts
```

You should see: `Price Scout proxy listening on http://localhost:8787`.

> Prefer npm? `npm start` runs the same thing.

### 2. Load the extension

**Chrome / Edge**
1. Go to `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select the `price-scout/` folder.
4. Pin the Price Scout icon to your toolbar.

**Firefox** — see the dedicated [Firefox install](#firefox-install) section below. For a signed, click-to-install build that survives restarts, use `npm run sign:firefox`. For a quick local try, load it temporarily via `about:debugging`.

### 3. Use it

Open any product page, click the Price Scout icon. It reads the item and shows live prices from other vendors, cheapest highlighted.

## Firefox install

Firefox refuses to permanently install an unsigned add-on, so "easy install" means a **signed `.xpi`** that anyone can click to install. The tooling here produces one with [`web-ext`](https://extension.workshop.com/documentation/develop/web-ext-command-reference/), Mozilla's official packager. It builds from `manifest.firefox.json` automatically — you never hand-edit `manifest.json`.

The build commands run from the repo root (Node 18+; `web-ext` is fetched on first use):

```bash
npm install            # one-time: installs web-ext
npm run lint:firefox   # validate the manifest
npm run build:firefox  # → dist/web-ext-artifacts/price_scout-<ver>.zip (unsigned)
```

### Signed, click-to-install build (recommended for sharing)

1. Get a **free** Mozilla add-on API key at <https://addons.mozilla.org/developers/addon/api/key/> (any Firefox account works).
2. Export the credentials and sign:
   ```bash
   export WEB_EXT_API_KEY="user:xxxxxxxx:123"
   export WEB_EXT_API_SECRET="xxxxxxxxxxxxxxxx"
   npm run sign:firefox
   ```
   This uploads to Mozilla's signing service and drops a **signed** `price_scout-<ver>.xpi` in `dist/web-ext-artifacts/`. No public listing, no review wait — `--channel=unlisted` is self-distribution.
3. Host that `.xpi` (GitHub Releases is the easy choice) and share the link. Firefox users **click it → Add**. It persists across restarts and you control updates.

> Want a public **"Add to Firefox"** button with auto-updates and discoverability? Submit the same `dist/web-ext-artifacts/*.zip` to [addons.mozilla.org](https://addons.mozilla.org/developers/) for a listed review. Same build, just a slower (free) path.

### Quick local try (no account)

For a fast look without signing, load it temporarily:

```bash
npm run start:firefox   # launches Firefox with the extension loaded
```

Or manually: `about:debugging` → **This Firefox** → **Load Temporary Add-on** → pick `dist/firefox/manifest.json` (run `npm run stage:firefox` first). Temporary add-ons unload when Firefox restarts.

> The signed/unsigned distinction only removes the *extension-load* friction. Firefox users still run the local proxy (the [Setup](#setup-about-5-minutes) step) until you host it.

## Host the proxy for free (Cloudflare Workers)

Running locally needs Bun on your machine. To share Price Scout so **other people don't run anything**, host the proxy once on Cloudflare's free tier. The same pipeline (`proxy/compare.ts`) runs on the Worker; keys live as encrypted secrets, never in the extension.

From the `proxy/` folder:

```bash
npx wrangler login                        # one-time, opens browser (free account)
npx wrangler secret put SERPER_API_KEY    # paste your Serper key
npx wrangler secret put GEMINI_API_KEY    # optional, for the AI matcher
npx wrangler deploy                       # → https://price-scout-proxy.<you>.workers.dev
```

Then in the extension's **Settings → Proxy URL**, paste that `…workers.dev` URL. Now anyone running your extension build hits the hosted proxy — no Bun, no localhost. Cloudflare's free tier is 100k requests/day; your real cap is Serper's free 2,500 lookups/month.

> **This repo is already deployed** to `https://price-scout-proxy.price-scout-anu.workers.dev` and set as the extension's default Proxy URL — a fresh install works out of the box, nothing to run.

> This is the unlock for a public install: host the proxy free here, then publish the extension free on [Firefox Add-ons](#firefox-install). No fees anywhere — the Chrome Web Store's one-time $5 is optional and only matters if you also want a Chrome listing later.

## Settings

Click **Settings** in the popup footer to change:
- **Proxy URL** — default is the hosted Worker (`https://price-scout-proxy.price-scout-anu.workers.dev`), so a fresh install works with no setup. Point it at `http://localhost:8787` to use your own local proxy instead.
- **Country** — two-letter code (`us`, `ca`, `uk`, …) for regional pricing.

## Put it on GitHub

The project is already a git repo with a sensible `.gitignore` (your `.env` is never committed). From the `price-scout/` folder on your machine:

```bash
# If git isn't initialized yet on your copy:
git init && git add -A && git commit -m "Price Scout"
```

**Option A — GitHub CLI (easiest):** install [`gh`](https://cli.github.com), then:

```bash
gh auth login                 # one-time, opens browser
gh repo create price-scout --public --source=. --push
```

That creates the repo and pushes in one step. Use `--private` instead of `--public` to keep it private.

**Option B — github.com (no CLI):**
1. Create an empty repo at <https://github.com/new> named `price-scout` (don't add a README/license — you already have them).
2. Then:

```bash
git remote add origin https://github.com/<your-username>/price-scout.git
git branch -M main
git push -u origin main
```

Done — share the repo link, or keep editing it with Claude Code, Cursor, or any editor.

## Extending it

- **More sites:** add a branch in `content/scraper.js` with the site's title/price selectors. The generic fallback already covers most stores.
- **Different price source:** the proxy isolates the data provider. Swap the `SERPER_URL` call in `proxy/server.ts` for any shopping API that returns `{ title, source, price, link, imageUrl }`-shaped items.
- **Firefox:** `manifest.firefox.json` + the `web-ext` scripts build a signed `.xpi` — see [Firefox install](#firefox-install).

## File layout

```
price-scout/
├── manifest.json          # MV3 manifest (Chrome/Edge)
├── manifest.firefox.json  # MV3 manifest (Firefox — gecko id + min version)
├── package.json           # web-ext build/lint/sign scripts
├── scripts/
│   └── build-firefox.mjs  # stages dist/firefox with the Firefox manifest
├── icons/                 # toolbar icons (16/32/48/128)
├── content/scraper.js     # reads the product off the current page
├── popup/                 # popup UI (html/css/js)
└── proxy/
    ├── compare.ts         # the match/filter/rank pipeline (shared)
    ├── handler.ts         # routing + CORS (shared)
    ├── server.ts          # local entry (Bun) — reads .env
    ├── worker.ts          # hosted entry (Cloudflare) — reads secrets
    ├── wrangler.toml      # Cloudflare Worker config
    ├── package.json
    └── .env.example       # copy to .env, add SERPER_API_KEY
```

## Notes & limitations

- Matching is by **product title search**, so results are "the same item from other sellers" the way Google Shopping groups them — great for branded products (electronics, appliances, named goods), fuzzier for generic/unbranded items.
- Some sites (rendered entirely in shadow DOM or behind aggressive anti-bot measures) may not expose a clean title to the scraper. The "Rescan" button retries after the page settles.
- This is a personal-use weekend project. Respect each store's and the price API's terms of service.
