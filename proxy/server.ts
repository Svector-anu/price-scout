// Price Scout — local price proxy (Bun).
//
// Why a proxy? The extension should never embed an API key in the browser.
// This tiny server holds the key (from .env), calls Google Shopping via
// Serper, runs the match/filter/rank pipeline, and hands clean JSON to the
// popup. The same pipeline runs hosted on Cloudflare — see worker.ts.
//
// Run:  bun run server.ts      (or: npm start)
// Env:  SERPER_API_KEY=...     free key from https://serper.dev
//       GEMINI_API_KEY=...     optional, free key from https://aistudio.google.com
//       GEMINI_MODEL=...       optional, default gemini-2.0-flash
//       PORT=8787              (optional)

import { handleRequest } from "./handler.ts";

const PORT = Number(process.env.PORT ?? 8787);
const SERPER_API_KEY = process.env.SERPER_API_KEY ?? "";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.0-flash";

Bun.serve({
  port: PORT,
  fetch(req) {
    return handleRequest(req, {
      serperKey: SERPER_API_KEY,
      geminiKey: GEMINI_API_KEY,
      geminiModel: GEMINI_MODEL,
    });
  },
});

console.log(`Price Scout proxy listening on http://localhost:${PORT}`);
console.log(SERPER_API_KEY ? "Serper key loaded." : "WARNING: SERPER_API_KEY not set.");
console.log(
  GEMINI_API_KEY
    ? `AI matcher ON (${GEMINI_MODEL}).`
    : "AI matcher OFF (no GEMINI_API_KEY) — using rule-based matching."
);
