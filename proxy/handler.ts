// Price Scout — shared HTTP handler.
//
// Routing, CORS, and request parsing, independent of the runtime. server.ts
// (Bun) and worker.ts (Cloudflare) both call handleRequest with keys sourced
// from their own environment.

import { compare, type ApiKeys } from "./compare.ts";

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

interface CompareBody {
  q?: string;
  gl?: string;
  gtin?: string;
  newOnly?: boolean;
  majorOnly?: boolean;
}

export async function handleRequest(req: Request, keys: ApiKeys): Promise<Response> {
  const url = new URL(req.url);

  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  if (url.pathname === "/health") return json({ ok: true });

  if (url.pathname === "/compare" && req.method === "POST") {
    if (!keys.serperKey) {
      return json(
        { error: "SERPER_API_KEY is not set on the server. See README." },
        500
      );
    }

    let body: CompareBody;
    try {
      body = (await req.json()) as CompareBody;
    } catch {
      return json({ error: "Invalid JSON body." }, 400);
    }

    const q = (body.q ?? "").trim();
    const gl = (body.gl ?? "us").trim().toLowerCase() || "us";
    if (!q) return json({ error: "Missing 'q'." }, 400);

    try {
      const result = await compare(
        q,
        gl,
        { gtin: body.gtin, newOnly: body.newOnly, majorOnly: body.majorOnly },
        keys
      );
      return json(result);
    } catch (e) {
      return json({ error: String((e as Error).message) }, 502);
    }
  }

  return json({ error: "Not found" }, 404);
}
