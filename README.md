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

**Firefox**
1. In the `price-scout/` folder, rename `manifest.firefox.json` to `manifest.json` (back up the Chrome one first, e.g. `manifest.chrome.json`). The popup code is already cross-browser.
2. Go to `about:debugging` → **This Firefox** → **Load Temporary Add-on**.
3. Select the `manifest.json` file. (Temporary add-ons unload when Firefox restarts; reload them the same way.)

### 3. Use it

Open any product page, click the Price Scout icon. It reads the item and shows live prices from other vendors, cheapest highlighted.

## Settings

Click **Settings** in the popup footer to change:
- **Proxy URL** — default `http://localhost:8787` (match this if you changed `PORT`).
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
- **Firefox:** a ready `manifest.firefox.json` is included — see the Firefox steps under Setup.

## File layout

```
price-scout/
├── manifest.json          # MV3 manifest
├── icons/                 # toolbar icons (16/32/48/128)
├── content/scraper.js     # reads the product off the current page
├── popup/                 # popup UI (html/css/js)
└── proxy/
    ├── server.ts          # local price proxy (Bun)
    ├── package.json
    └── .env.example       # copy to .env, add SERPER_API_KEY
```

## Notes & limitations

- Matching is by **product title search**, so results are "the same item from other sellers" the way Google Shopping groups them — great for branded products (electronics, appliances, named goods), fuzzier for generic/unbranded items.
- Some sites (rendered entirely in shadow DOM or behind aggressive anti-bot measures) may not expose a clean title to the scraper. The "Rescan" button retries after the page settles.
- This is a personal-use weekend project. Respect each store's and the price API's terms of service.
