/** Client helpers for the admin photo endpoints (raw bytes, no multipart). */
async function fail(r: Response) {
  const j = (await r.json().catch(() => null)) as { error?: string } | null;
  return new Error(j?.error ?? `השרת לא הגיב כמו שצריך (קוד ${r.status}). נסי שוב.`);
}

export async function uploadPhoto(full: Blob, thumb: Blob): Promise<string> {
  const r1 = await fetch("/admin/api/photo?kind=full", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: full });
  if (!r1.ok) throw await fail(r1);
  const { path } = (await r1.json()) as { path: string };
  const r2 = await fetch(`/admin/api/photo?kind=thumb&path=${encodeURIComponent(path)}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: thumb });
  if (!r2.ok) throw await fail(r2);
  return path;
}

export interface Editorial { style: string; inspiration: string; styling: string; message: string }

export async function studioImage(path: string, mode: string, notes = "", facts = "", info: string[] = [], view = "front", refs: string[] = [], model = ""): Promise<{ blob: Blob; editorial: Editorial | null }> {
  const r = await fetch("/admin/api/studio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, mode, notes, facts, info, view, refs, model }) });
  const type = r.headers.get("content-type") ?? "";
  if (r.ok && type.startsWith("image/")) return { blob: await r.blob(), editorial: null };
  if (!r.ok || !type.includes("ndjson")) throw await fail(r);
  // Streamed answer: keep-alive newlines, then one JSON line.
  const last = (await r.text()).trim().split("\n").pop() ?? "";
  let out: { image?: string; editorial?: Editorial | null; error?: string };
  try { out = JSON.parse(last); } catch { throw new Error("החיבור נקטע לפני שהתמונה הגיעה. נסי שוב, ולהשאיר את המסך פתוח בזמן היצירה."); }
  if (out.error || !out.image) throw new Error(out.error ?? "לא התקבלה תמונה. נסי שוב.");
  const bin = Uint8Array.from(atob(out.image), (c) => c.charCodeAt(0));
  return { blob: new Blob([bin], { type: "image/jpeg" }), editorial: out.editorial ?? null };
}

export async function transcribeAudio(audio: Blob): Promise<string> {
  const r = await fetch("/admin/api/transcribe", { method: "POST", headers: { "Content-Type": audio.type || "audio/webm" }, body: audio });
  if (!r.ok) throw await fail(r);
  return ((await r.json()) as { text: string }).text;
}
