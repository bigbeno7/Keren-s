import { isAdmin } from "@/server/auth";
import { countHit } from "@/server/stats";

/** Anonymous counters from the site (lib/hit.ts). Keren's own browsing and known bots are not counted. */
export async function POST(req: Request) {
  const done = new Response(null, { status: 204 });
  if (/bot|crawl|spider|preview|headless|lighthouse/i.test(req.headers.get("user-agent") ?? "")) return done;
  try {
    const raw = await req.text();
    if (raw.length > 200) return done;
    const b = JSON.parse(raw) as { kind?: unknown; source?: unknown; item?: unknown };
    if (await isAdmin()) return done;
    await countHit(String(b.kind ?? ""), String(b.source ?? ""), String(b.item ?? ""));
  } catch { /* counting never fails a page */ }
  return done;
}
