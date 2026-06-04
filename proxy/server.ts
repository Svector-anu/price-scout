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

async function compare(query: string, gl: string) {
  const res = await fetch(SERPER_URL, {
    method: "POST",
    headers: { "X-API-KEY": SERPER_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ q: query, gl, num: 20 }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Serper ${res.status}: ${detail.slice(0, 200)}`);
  }

  const data = (await res.json()) as { shopping?: ShoppingItem[] };
  const raw = Array.isArray(data.shopping) ? data.shopping : [];

  const items = raw
    .map((it) => ({
      source: it.source ?? "",
      title: it.title ?? "",
      price: it.price ?? "",
      priceValue: priceValue(it.price),
      link: it.link ?? "",
      imageUrl: it.imageUrl ?? "",
      rating: it.rating ?? null,
      ratingCount: it.ratingCount ?? null,
    }))
    // Keep only listings that have a merchant and a parseable price.
    .filter((it) => it.source && it.priceValue !== null)
    // Cheapest first.
    .sort((a, b) => (a.priceValue! - b.priceValue!));

  // De-duplicate: one (cheapest) listing per merchant.
  const seen = new Set<string>();
  const deduped = items.filter((it) => {
    const key = it.source.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return { query, count: deduped.length, items: deduped };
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
      let body: { q?: string; gl?: string };
      try {
        body = await req.json();
      } catch {
        return json({ error: "Invalid JSON body." }, 400);
      }
      const q = (body.q ?? "").trim();
      const gl = (body.gl ?? "us").trim().toLowerCase() || "us";
      if (!q) return json({ error: "Missing 'q'." }, 400);

      try {
        return json(await compare(q, gl));
      } catch (e) {
        return json({ error: String((e as Error).message) }, 502);
      }
    }

    return json({ error: "Not found" }, 404);
  },
});

console.log(`Price Scout proxy listening on http://localhost:${PORT}`);
console.log(SERPER_API_KEY ? "Serper key loaded." : "WARNING: SERPER_API_KEY not set.");
