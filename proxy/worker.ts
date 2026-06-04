// Price Scout — hosted price proxy (Cloudflare Workers).
//
// Same pipeline as server.ts, but runs free on Cloudflare's edge so users
// don't run Bun on their laptop. Keys come from Worker secrets (set with
// `wrangler secret put SERPER_API_KEY`), never from a committed file.
//
// Deploy:  npx wrangler deploy        (from proxy/)
// Secrets: npx wrangler secret put SERPER_API_KEY
//          npx wrangler secret put GEMINI_API_KEY   (optional)

import { handleRequest } from "./handler.ts";

interface Env {
  SERPER_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return handleRequest(req, {
      serperKey: env.SERPER_API_KEY ?? "",
      geminiKey: env.GEMINI_API_KEY ?? "",
      geminiModel: env.GEMINI_MODEL ?? "gemini-2.0-flash",
    });
  },
};
