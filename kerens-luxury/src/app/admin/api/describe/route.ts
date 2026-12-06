import { isAdmin } from "@/server/auth";
import { describeItem } from "@/server/describe";
import { StudioError } from "@/server/studio";

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** POST item fields + photo paths → { description, title, color } written by AI. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).filter((p): p is string => typeof p === "string" && /^\/media\/p\/[a-z0-9]+$/.test(p)) : []);
  const images = list(b.images);
  const info = list(b.info);
  try {
    return Response.json(await describeItem({
      images,
      info,
      title: s(b.title, 200), designer: s(b.designer, 100), category: s(b.category, 60),
      size: s(b.size, 40), color: s(b.color, 60), notes: s(b.notes, 2000),
    }));
  } catch (e) {
    if (e instanceof StudioError) return Response.json({ error: e.message }, { status: 422 });
    console.error("describe", e);
    return Response.json({ error: `כתיבת התיאור לא הצליחה. (${(e instanceof Error ? e.message : String(e)).slice(0, 100)})` }, { status: 500 });
  }
}
