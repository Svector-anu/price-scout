# Price Scout

A browser extension that shows the **real-time price of the item you're viewing across multiple vendors**. Open a product page (Amazon, Walmart, Best Buy, Target, eBay, or most stores), click the toolbar icon, and Price Scout reads the product off the page and lists the same item from other merchants — cheapest first.

```
┌─────────────────────────────┐
│ ● Price Scout       [Rescan] │
├─────────────────────────────┤
│ Sony WH-1000XM5 Headphones  │
│ [On Amazon]  Here: $349.99  │
├─────────────────────────────┤
│ 🛍 Walmart      LOWEST  $298 │
│ 🛍 Best Buy             $328 │
│ 🛍 Target               $329 │
│ 🛍 Amazon               $349 │
└─────────────────────────────┘
```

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

## Setup (about 5 minutes)

### 1. Start the price proxy

You need [Bun](https://bun.sh) (already on your machine if you ran this from Poncho) and a free Serper key.

```bash
cd price-scout/proxy
cp .env.example .env
# Edit .env and paste your key from https://serper.dev (2,500 free queries)
bun run server.ts
```

You should see: `Price Scout proxy listening on http://localhost:8787`.

> Prefer npm? `npm start` runs the same thing.

### 2. Load the extension (Chrome / Edge)

1. Go to `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select the `price-scout/` folder.
4. Pin the Price Scout icon to your toolbar.

### 3. Use it

Open any product page, click the Price Scout icon. It reads the item and shows live prices from other vendors, cheapest highlighted.

## Settings

Click **Settings** in the popup footer to change:
- **Proxy URL** — default `http://localhost:8787` (match this if you changed `PORT`).
- **Country** — two-letter code (`us`, `ca`, `uk`, …) for regional pricing.

## Extending it

- **More sites:** add a branch in `content/scraper.js` with the site's title/price selectors. The generic fallback already covers most stores.
- **Different price source:** the proxy isolates the data provider. Swap the `SERPER_URL` call in `proxy/server.ts` for any shopping API that returns `{ title, source, price, link, imageUrl }`-shaped items. (The same data is also available via Poncho/AgentCash's `stableenrich.dev /api/serper/shopping` endpoint if you'd rather route through there.)
- **Firefox:** the manifest is MV3-compatible; load it via `about:debugging` → "This Firefox" → "Load Temporary Add-on".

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
