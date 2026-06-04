# Price Scout — Project Context & Handoff

_Last updated: 2026-06-04_

A single reference for everything about the project: what it is, what shipped, how every file works, how to run/upgrade it, and what a launch would take. Keep this in your internal/planning folder.

- **Repo:** https://github.com/Svector-anu/price-scout
- **Type:** Browser extension (Chrome/Edge + Firefox) with a local price-proxy backend
- **Status:** Working end-to-end. All planned features shipped and live.

---

## 1. What it is (the pitch)

Price Scout is a browser extension that shows the **real-time price of the item you're viewing across multiple vendors**. Open a product page (Amazon, Walmart, Best Buy, Target, eBay, or most stores), click the toolbar icon, and it reads the product off the page and lists the same item from other merchants — cheapest first, with the junk filtered out.

---

## 2. What we shipped (feature list)

- **Reads the current product** from the page DOM (title, current price, and an exact identifier — GTIN/UPC or Amazon ASIN — when present).
- **Cross-vendor price lookup** via Google Shopping (through the Serper API).
- **Match-quality pipeline** so results are actually the same item:
  - Model-code matching (e.g. requires `WH-1000XM5` in the title) — fully dynamic per product.
  - Accessory removal (drops cases, ear pads, "for Sony", cables…).
  - Price-outlier removal (drops listings below ~45% of the median = scams/mismarks).
  - **GTIN/UPC exact match** when the page exposes a barcode.
  - **Optional Gemini AI matcher** — an LLM does the final "is this the exact same product/variant?" judgement that regex can't (kills wrong sizes, bundles, grey-market, XM4-vs-XM5).
  - **Parent-retailer dedupe** — collapses marketplace sellers ("eBay - seller_a/b/c") into one cheapest "eBay" row.
- **Popup UI** — dark theme, ranked vendor list, lowest-price highlighted, ratings, buy links, `USED` tags.
- **Settings** (saved per browser): proxy URL, country, "Major retailers only" (default on), "New listings only".
- **Cross-browser** — Chrome/Edge (Manifest V3) + a Firefox manifest variant.
- **Repo polish** — README with banner + badges + demo image, MIT license, one-shot GitHub setup script.

---

## 3. How it works (architecture)

```
 Product page                         Popup (extension)                 Local proxy (Bun)            External APIs
 ────────────                         ─────────────────                 ─────────────────            ─────────────
 content/scraper.js  ──reads──▶  popup.js                                                            
   title, price,                 1. injects scraper                                                  
   GTIN, ASIN                    2. POST /compare ───────────▶  proxy/server.ts                       
                                    {q, gtin, gl,               1. search by GTIN or title ─▶ Serper /shopping (Google Shopping)
                                     newOnly, majorOnly}         2. filter: accessory → model-code
                                                                 3. AI match (optional) ──────▶ Gemini generateContent
                                                                 4. outlier → newOnly → majorOnly
                                 3. render list ◀───── JSON ────  5. sort + parent-retailer dedupe
```

**Why a proxy?** So the API keys never live in the browser. The extension only talks to `localhost`; the proxy holds the keys (in `.env`) and does the paid/keyed calls.

### The matching pipeline (in `proxy/server.ts`, the `compare()` function), in order:
1. Build the search query — use GTIN if ≥8 digits, otherwise the cleaned product title.
2. Call Serper Google Shopping (`gl` = country, up to 20 results).
3. Normalize results; tag each as `new` or `used` (regex on the title).
4. Keep only rows with a merchant + parseable price; drop accessories.
5. Require the product's model code in the title (fallback if it would leave <2 results).
6. **AI matcher** (only if `GEMINI_API_KEY` is set): ask Gemini which indices are the true same product; keep those. Silently falls back to rules on any failure.
7. Drop price outliers (< 45% of median).
8. If "New only" → drop used.
9. If "Major retailers only" (default) → keep recognized retailers (fallback to all if it would empty the list).
10. Sort cheapest first.
11. Dedupe by **parent retailer** (collapse marketplace sellers), keep cheapest per store, rename the merchant to the parent.
12. Return JSON to the popup.

---

## 4. File-by-file breakdown

```
price-scout/
├── manifest.json            Chrome/Edge MV3 manifest (permissions, popup, icons)
├── manifest.firefox.json    Firefox MV3 variant (adds browser_specific_settings)
├── package.json             web-ext scripts: stage/lint/build/sign/start:firefox
├── scripts/
│   └── build-firefox.mjs    Stages dist/firefox (firefox manifest → manifest.json)
├── icons/                   Toolbar icons (16/32/48/128 px PNG)
├── content/
│   └── scraper.js           Injected into the active tab. Extracts product title,
│                            current price, GTIN/UPC, and ASIN. Site-specific
│                            selectors for Amazon/Walmart/Best Buy/Target/eBay +
│                            generic Open-Graph/schema.org fallback.
├── popup/
│   ├── popup.html           Popup markup + the Settings panel
│   ├── popup.css            Dark-theme styling (one accent colour, minimal)
│   └── popup.js             Controller: injects scraper → POSTs to the proxy →
│                            renders the ranked list. Handles settings + the
│                            USED tag. Cross-browser (`browser`/`chrome` alias).
├── proxy/
│   ├── compare.ts           The brain: match/filter/dedupe pipeline + Serper &
│                            optional Gemini calls. Pure, keys passed in. Shared.
│   ├── handler.ts           Routing (/health, /compare) + CORS. Shared.
│   ├── server.ts            Local entry: Bun HTTP server on :8787, reads .env,
│                            delegates to handler. (`start` / `dev`)
│   ├── worker.ts            Hosted entry: Cloudflare Worker, reads secrets,
│                            delegates to handler. (`cf:deploy` / `cf:dev`)
│   ├── wrangler.toml        Cloudflare Worker config (name, main, GEMINI_MODEL var)
│   ├── package.json         Scripts: start/dev (Bun) + cf:dev/cf:deploy (wrangler)
│   └── .env.example         Template for the keys (copy to .env)
├── docs/
│   ├── banner.svg           README hero banner
│   └── demo.png             Popup image (currently a mockup — replace with a real
│                            screenshot once you grab one)
├── README.md                Public-facing readme (doubles as the GitHub landing page)
├── LICENSE                  MIT
├── setup-github.sh          One-shot: git init + commit + create GitHub repo + push
└── .gitignore               Ignores .env, node_modules, OS cruft
```

---

## 5. Setup & run (recap)

**Requirements:** [Bun](https://bun.sh), a free [Serper](https://serper.dev) key (2,500 free lookups), optionally a free [Gemini](https://aistudio.google.com) key.

1. **Proxy:**
   ```bash
   cd price-scout/proxy
   cp .env.example .env        # first time only
   # edit .env: add SERPER_API_KEY (required) and GEMINI_API_KEY (optional)
   bun run server.ts
   ```
   Healthy startup prints:
   ```
   Price Scout proxy listening on http://localhost:8787
   Serper key loaded.
   AI matcher ON (gemini-2.0-flash).
   ```
2. **Extension (Chrome/Edge):** `chrome://extensions` → Developer mode → Load unpacked → pick the `price-scout` folder.
   **Firefox:** `npm run sign:firefox` (with a free Mozilla AMO API key in `WEB_EXT_API_KEY`/`WEB_EXT_API_SECRET`) produces a signed `.xpi` in `dist/web-ext-artifacts/` that users click to install and that survives restarts. `npm run build:firefox` makes an unsigned zip; `npm run start:firefox` / `about:debugging` is the temporary-load dev path. The `web-ext` scripts build from `manifest.firefox.json` automatically — see README → Firefox install.
3. Open a product page → click the icon.

**Updating later:** when you get a new build as a zip, extract it **in Terminal** (`unzip -o`), never by double-clicking (double-click makes a `... 2` folder). Then restart the proxy and click the reload icon on the extension.

---

## 6. Configuration

**Environment (`proxy/.env`):**
| Key | Required | Default | Purpose |
|-----|----------|---------|---------|
| `SERPER_API_KEY` | yes | — | Google Shopping data |
| `GEMINI_API_KEY` | no | — | Turns on the AI matcher |
| `GEMINI_MODEL` | no | `gemini-2.0-flash` | Which Gemini model |
| `PORT` | no | `8787` | Proxy port |

**Extension Settings (stored in the browser):**
| Setting | Default | Effect |
|---------|---------|--------|
| Proxy URL | `http://localhost:8787` | Where the popup sends requests |
| Country | `us` | Region for Google Shopping (affects currency/coverage) |
| Major retailers only | on | Keep recognized stores; drop no-name resellers |
| New listings only | off | Hide used/refurbished |

To add/remove which stores count as "major", edit the `TRUSTED` and `PARENTS` lists in `proxy/server.ts`.

---

## 7. Tech stack

- **Extension:** vanilla JS + HTML + CSS, Manifest V3. No build step, no framework.
- **Proxy:** Bun + TypeScript, single file, zero npm dependencies (uses built-in `fetch`/`Bun.serve`).
- **Data:** Serper (Google Shopping). **Matching (optional):** Google Gemini.

---

## 8. Known limitations (be honest about these)

- **Not one-click.** Requires running the local proxy and loading the extension unpacked. Fine for personal use; a barrier for sharing.
- **Region/currency mismatch.** The proxy queries by `country` (default `us`, USD). If you browse a local store (e.g. Amazon NGN), the compared prices are US-market and not directly apples-to-apples. Set `country` to match, but Google Shopping coverage outside the US is thinner.
- **Matching is best for branded goods** with model numbers/GTINs. Generic items ("oak cutting board") fall back to looser matching.
- **Cheapest row can still be grey-market/used** even after filters; the AI matcher and "New only" reduce this but don't guarantee it.
- **Search pages vs product pages.** Always test on a specific product page; a search-results page matches the search term, not one item.
- **Single-user localhost proxy.** No auth, no rate limiting, not hosted.

---

## 9. Upgrade ideas / roadmap

Rough effort: S = an evening, M = a weekend, L = multi-day.

| Idea | Effort | Notes |
|------|--------|-------|
| **Price-history sparkline** | M | Store seen prices in `chrome.storage`, draw a 30-day trend per vendor. The "is this actually a good deal?" feature. Highest user value. |
| Total cost (shipping) | S–M | Serper sometimes returns a `delivery` field; add it to the price for true comparison. |
| Auto-detect country from the page | S–M | Read locale/currency so the comparison matches where you shop. |
| Brand-token requirement | S | Require the brand word too, not just the model code. |
| Deeper per-site UPC/ASIN scraping | S | More pages expose a barcode → more exact matches. |
| **Hosted proxy** | ✅ live | Cloudflare Worker deployed at **`https://price-scout-proxy.price-scout-anu.workers.dev`** (account `2832709d260239574dfc499b94ae9b8a`, subdomain `price-scout-anu`). SERPER + GEMINI keys set as Worker secrets. Set as the extension's default Proxy URL → fresh install works with no setup. Code: `proxy/worker.ts` + `wrangler.toml`, shares `compare.ts`/`handler.ts` with the Bun server. Redeploy: `cd proxy && set -a; . ./.env; set +a && npx wrangler deploy`. |
| Add a paid pricing source (e.g. Syntalic best-price) | M | Cleaner major-retailer data. **Requires a hosted proxy + a funded crypto wallet (x402)** — can't run from a laptop. |
| Multi-source merge | M | Combine Google Shopping + a second source, dedupe across them. |
| Chrome Web Store publish | L | See launch section. |

---

## 10. What a launch would take

**For personal use:** nothing more — it's done.

**To share with friends (no Chrome Web Store):**
- Host the proxy (Cloudflare Workers/Vercel) so they don't install Bun. Then they only load the extension and point it at your hosted URL.
- Or hand them the repo + these setup steps.

**To publish on the Chrome Web Store:**
1. **Hosted proxy** (above) — the store version can't depend on a localhost server only you run.
2. **Privacy policy** — required; explain you send the product title to your proxy → Serper/Gemini, store nothing personal.
3. **Store listing assets** — 128px icon (have it), 1280×800 screenshots, a short + long description, a promo tile.
4. **$5 one-time** Chrome developer registration.
5. **MV3 review** — Google reviews the extension; declared permissions must match usage (we only use `activeTab`, `scripting`, `storage`).
6. Firefox AMO is a separate (free) submission if you want both.

**Landing page:** see below.

---

## 11. Landing page — recommendation

Short answer: **not yet, but easy when you want it.**

- Right now the tool isn't publicly installable (local proxy + unpacked extension), so a marketing landing page has nothing to send people to. The **polished README on GitHub already acts as your landing page** for anyone who finds the repo.
- Build a real landing page **when** you (a) host the proxy and (b) publish to the Chrome Web Store — i.e. when there's a one-click "Add to Chrome" button to point at.
- When that time comes, the lightest option is a **single static HTML page on GitHub Pages** (free, same repo): hero + the banner, 3 feature bullets, a short demo GIF, and an "Add to Chrome" button. No framework needed.

---

## 12. Quick command reference

```bash
# Run the proxy
cd price-scout/proxy && bun run server.ts

# Sanity-check the proxy without the extension
curl -s -X POST http://localhost:8787/compare \
  -H 'Content-Type: application/json' \
  -d '{"q":"Sony WH-1000XM5","majorOnly":true}'

# Confirm the latest code is present
grep -c "AI matcher" price-scout/proxy/server.ts   # expect 1+

# Commit & push
cd price-scout && git add -A && git commit -m "msg" && git push
```
