# Price Scout — Privacy Policy

_Last updated: 2026-06-04_

Price Scout is a browser extension that compares the price of the product on the page you're viewing against other retailers. This policy explains exactly what it does and does not do with data.

## What the extension reads

When you click the Price Scout toolbar icon on a product page, the extension reads from that page only:

- the product title,
- the displayed price, and
- a product identifier when present (GTIN/UPC barcode or Amazon ASIN).

It reads this only from the tab you actively run it on, only when you click the icon. It does not run in the background, does not read other tabs, and does not track your browsing.

## What is sent, and to whom

To find matching prices, the product title (or identifier) is sent to the Price Scout price service (a Cloudflare Worker operated by the developer). That service forwards the query to:

- **Serper** (serper.dev), which returns Google Shopping results, and
- **Google Gemini** (optional), used only to match listings to the same product.

Only the product query is sent. No personal information, account data, browsing history, or page content beyond the product title/identifier is transmitted.

## What is stored

- **On your device:** your settings (price service URL, country, and the two filter toggles), stored with the browser's extension storage. Nothing else.
- **On the server:** the price service does not store your queries or any personal data. It holds the API keys (so they never live in your browser) and passes requests through.

## What is NOT done

- No analytics, no tracking, no advertising identifiers.
- No selling or sharing of data.
- No accounts, no sign-in, no cookies set by the extension.

## Permissions

- `activeTab` + `scripting`: read the product off the current tab when you click the icon.
- `storage`: save your settings locally.
- Host access to the price service (and optionally `localhost` if you run your own proxy).

## Contact

Questions: svector.anu@gmail.com — source code at https://github.com/Svector-anu/price-scout
