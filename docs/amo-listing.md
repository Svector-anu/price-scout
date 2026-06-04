# AMO listing copy — Price Scout

Paste these into the Firefox Add-ons Developer Hub submission form
(https://addons.mozilla.org/developers/addon/submit/). Channel: **On this site (listed)**.

---

**Add-on name:** Price Scout

**Summary** (≤250 chars):
See what the item you're viewing costs everywhere else. Open any store's product page, click the icon, and Price Scout shows live prices for the same item from other retailers — cheapest first, accessories and wrong variants filtered out.

**Categories:** Shopping (primary). Optional secondary: Privacy & Security.

**Support email:** svector.anu@gmail.com
**Support site / Homepage:** https://pricescoutt.netlify.app/  (or the GitHub repo)

---

**Description:**

Price Scout reads the product on the page you're viewing and instantly shows the same item's price across other retailers, ranked cheapest first.

How it works:
• Open a product page on Amazon, Walmart, Best Buy, Target, eBay, or most stores.
• Click the Price Scout icon.
• It reads the product title and identifier (barcode/ASIN when available) and looks up live prices from other vendors.

What makes the results trustworthy:
• Matches by model code and barcode so you compare the exact item, not lookalikes.
• Drops accessories (cases, cables, ear pads), used/refurbished noise, and obvious mispriced/scam listings.
• Optional AI matching removes wrong variants and bundles (e.g. XM4 vs XM5, Pro vs non-Pro).
• Collapses marketplace resellers into one cheapest row per store.

Private by design:
• Runs only on the tab you click it on — no background tracking, no browsing history.
• Only the product title/identifier is sent to look up prices. No accounts, no analytics, no ads.
• Your settings stay on your device.

Free and open source: https://github.com/Svector-anu/price-scout

---

**Privacy policy:** paste the contents of PRIVACY.md (repo root), or link to




**"This add-on requires the following" / data disclosure:** the product title and
identifier of pages where the user runs the add-on are sent to a price-lookup
service. No personally identifiable information is collected.

**Screenshots:** at least one required. Use a real popup capture on a product
page (better than docs/demo.png, which is a mockup). 1280×800 or the natural
popup size both work.

**Notes for reviewers (optional but helps):**
Vanilla JS extension, Manifest V3, no bundled libraries, no remote code. On click
it injects content/scraper.js to read the product, then POSTs the title to a
hosted price proxy (Cloudflare Worker) which calls Serper (Google Shopping) and
optionally Google Gemini for product matching. API keys live only on the server,
never in the extension. Permissions used: activeTab, scripting, storage.
