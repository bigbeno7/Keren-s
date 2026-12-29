import "server-only";
import { all, run } from "./db";
import { SOURCES } from "@/lib/hit";
import { addDays, todayIL } from "@/lib/rental";

const KINDS = ["visit", "item", "whatsapp", "request"];

/** +1 on today's counter. Only known kinds, sources and existing items, so the table stays small. */
export async function countHit(kind: string, source: string, item: string) {
  if (!KINDS.includes(kind) || !(SOURCES as readonly string[]).includes(source)) return;
  const up = "ON CONFLICT(day, kind, source, item) DO UPDATE SET n = n + 1";
  if (kind === "item") {
    if (!/^[a-z0-9]{4,20}$/.test(item)) return;
    await run(`INSERT INTO site_stats (day, kind, source, item, n) SELECT ?, 'item', ?, id, 1 FROM items WHERE id = ? AND status = 'published' ${up}`, todayIL(), source, item);
    return;
  }
  await run(`INSERT INTO site_stats (day, kind, source, item, n) VALUES (?, ?, ?, '', 1) ${up}`, todayIL(), kind, source);
}

export interface Stats { sources: { source: string; visit: number; whatsapp: number; request: number }[]; items: { id: string; title: string; image: string; n: number }[] }

/** The last `days` days, today included. */
export async function siteStats(days: number): Promise<Stats> {
  const from = addDays(todayIL(), 1 - days);
  const [rows, items] = await Promise.all([
    all<{ source: string; kind: string; n: number }>("SELECT source, kind, SUM(n) AS n FROM site_stats WHERE day >= ? AND kind != 'item' GROUP BY source, kind", from),
    all<{ id: string; title: string; images: string; n: number }>("SELECT i.id, i.title, i.images, SUM(s.n) AS n FROM site_stats s JOIN items i ON i.id = s.item WHERE s.day >= ? AND s.kind = 'item' GROUP BY i.id ORDER BY n DESC LIMIT 10", from),
  ]);
  const of = (source: string, kind: string) => rows.find((r) => r.source === source && r.kind === kind)?.n ?? 0;
  return {
    sources: SOURCES.map((s) => ({ source: s, visit: of(s, "visit"), whatsapp: of(s, "whatsapp"), request: of(s, "request") }))
      .filter((s) => s.visit + s.whatsapp + s.request > 0)
      .sort((a, b) => b.visit - a.visit),
    items: items.map((i) => { let image = ""; try { image = (JSON.parse(i.images) as string[])[0] ?? ""; } catch { /* none */ } return { id: i.id, title: i.title, image, n: i.n }; }),
  };
}
