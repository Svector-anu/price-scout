// Price Scout — local price proxy.
//
// Why a proxy? The extension should never embed an API key in the browser.
// This tiny server holds the key (from .env), calls Google Shopping via
// Serper, normalizes + sorts the results, and hands clean JSON to the popup.
//
// Run:  bun run server.ts      (or: npm start)
// Env:  SERPER_API_KEY=...     free key from https://serper.dev
//       PORT=8787              (optional)

const PORT = Number(process.env.PORT ?? 8787);
const SERPER_API_KEY = process.env.SERPER_API_KEY ?? "";
const SERPER_URL = "https://google.serper.dev/shopping";

interface ShoppingItem {
  title?: string;
  source?: string;
  link?: string;
  price?: string;
  imageUrl?: string;
  rating?: number;
  ratingCount?: number;
  position?: number;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });

// "$1,229.99" -> 1229.99 ; returns null if no usable number.
function priceValue(raw?: string): number | null {
  if (!raw) return null;
  const m = raw.replace(/[, ]/g, "").match(/\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

// --- Match-quality helpers --------------------------------------------
// Google Shopping matches by loose text, so it returns accessories, used
// units, and mismarked listings alongside the real product. These tighten
// the results down to "the same item" before we rank by price.

// Lowercase + strip non-alphanumerics, so "WH-1000XM5" == "wh 1000xm5".
function norm(s: string): string {
  return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// Likely model identifiers from the query: tokens with a digit, len >= 4
// (e.g. "WH-1000XM5" -> "wh1000xm5"). Longest first = most specific.
function modelTokens(query: string): string[] {
  const toks = query
    .split(/\s+/)
    .map(norm)
    .filter((t) => t.length >= 4 && /[0-9]/.test(t));
  return [...new Set(toks)].sort((a, b) => b.length - a.length);
}

// Listings that are clearly NOT the product itself.
const ACCESSORY_RE =
  /\b(case|cover|skin|pouch|sleeve|cushion|ear ?pads?|earpads?|replacement|protector|stand|holder|hanger|strap|cable|adapter|charger|mount|bracket|for\s+(sony|bose|apple|samsung|jbl|beats))\b/i;

// Listings that are the product but not brand-new.
const USED_RE = /\b(used|pre[-\s]?owned|refurb(ished)?|renewed|open[-\s]?box|pristine|grade\s[abc])\b/i;

function median(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Recognized retailers. When "major retailers only" is on, we keep listings
// whose merchant name contains one of these — dropping no-name resellers.
// Edit this list to taste.
const TRUSTED = [
  "amazon", "walmart", "best buy", "bestbuy", "target", "costco",
  "home depot", "homedepot", "lowe", "newegg", "b&h", "bhphoto", "b and h",
  "staples", "micro center", "microcenter", "sam's club", "sams club",
  "kohl", "macy", "nordstrom", "ikea", "apple", "samsung", "dell",
  "gamestop", "office depot", "officedepot", "crutchfield", "adorama",
  "rei", "wayfair", "chewy", "walgreens", "cvs", "ebay",
];

function isTrusted(source: string): boolean {
  const n = (source || "").toLowerCase();
  return TRUSTED.some((t) => n.includes(t));
}

interface CompareOpts {
  gtin?: string;
  newOnly?: boolean;
  majorOnly?: boolean;
}

async function compare(query: string, gl: string, opts: CompareOpts = {}) {
  // A GTIN/UPC is an exact identifier — search by it when we have one, since
  // it matches the same physical product across every store.
  const gtin = (opts.gtin || "").replace(/\D/g, "");
  const usingGtin = gtin.length >= 8;
  const searchQuery = usingGtin ? gtin : query;

  const res = await fetch(SERPER_URL, {
    method: "POST",
    headers: { "X-API-KEY": SERPER_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ q: searchQuery, gl, num: 20 }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Serper ${res.status}: ${detail.slice(0, 200)}`);
  }

  const data = (await res.json()) as { shopping?: ShoppingItem[] };
  const raw = Array.isArray(data.shopping) ? data.shopping : [];

  const tokens = modelTokens(query);

  let items = raw
    .map((it) => ({
      source: it.source ?? "",
      title: it.title ?? "",
      price: it.price ?? "",
      priceValue: priceValue(it.price),
      link: it.link ?? "",
      imageUrl: it.imageUrl ?? "",
      rating: it.rating ?? null,
      ratingCount: it.ratingCount ?? null,
      condition: USED_RE.test(it.title ?? "") ? "used" : "new",
    }))
    // Keep only listings that have a merchant and a parseable price...
    .filter((it) => it.source && it.priceValue !== null)
    // ...and drop obvious accessories (cases, ear pads, "for Sony", etc.).
    .filter((it) => !ACCESSORY_RE.test(it.title));

  // Require the product's model code in the title when we found one. This is
  // the biggest accuracy win for branded items. Fall back if it's too strict.
  if (tokens.length) {
    const matched = items.filter((it) => {
      const n = norm(it.title);
      return tokens.some((t) => n.includes(t));
    });
    if (matched.length >= 2) items = matched;
  }

  // Drop price outliers: below ~45% of the median is almost always a
  // mismarked listing or scam ($29 for $300 headphones).
  const med = median(items.map((it) => it.priceValue!));
  if (med > 0) items = items.filter((it) => it.priceValue! >= med * 0.45);

  // Optionally hide used / refurbished listings.
  if (opts.newOnly) items = items.filter((it) => it.condition === "new");

  // Optionally keep only recognized retailers (drops no-name resellers).
  // Fall back to all results if the allowlist would empty the list, so the
  // popup never looks "broken" for niche items the majors don't carry.
  let majorOnlyApplied = false;
  if (opts.majorOnly) {
    const trusted = items.filter((it) => isTrusted(it.source));
    if (trusted.length) {
      items = trusted;
      majorOnlyApplied = true;
    }
  }

  // Cheapest first.
  items.sort((a, b) => a.priceValue! - b.priceValue!);

  // De-duplicate: one (cheapest) listing per merchant.
  const seen = new Set<string>();
  const deduped = items.filter((it) => {
    const key = it.source.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    query,
    matchedBy: usingGtin ? "gtin" : "title",
    model: tokens[0] ?? null,
    majorOnlyApplied,
    count: deduped.length,
    items: deduped,
  };
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

    if (url.pathname === "/health") return json({ ok: true });

    if (url.pathname === "/compare" && req.method === "POST") {
      if (!SERPER_API_KEY) {
        return json(
          { error: "SERPER_API_KEY is not set. Add it to proxy/.env (see README)." },
          500
        );
      }
      let body: {
        q?: string;
        gl?: string;
        gtin?: string;
        newOnly?: boolean;
        majorOnly?: boolean;
      };
      try {
        body = await req.json();
      } catch {
        return json({ error: "Invalid JSON body." }, 400);
      }
      const q = (body.q ?? "").trim();
      const gl = (body.gl ?? "us").trim().toLowerCase() || "us";
      if (!q) return json({ error: "Missing 'q'." }, 400);

      try {
        return json(
          await compare(q, gl, {
            gtin: body.gtin,
            newOnly: body.newOnly,
            majorOnly: body.majorOnly,
          })
        );
      } catch (e) {
        return json({ error: String((e as Error).message) }, 502);
      }
    }

    return json({ error: "Not found" }, 404);
  },
});

console.log(`Price Scout proxy listening on http://localhost:${PORT}`);
console.log(SERPER_API_KEY ? "Serper key loaded." : "WARNING: SERPER_API_KEY not set.");
