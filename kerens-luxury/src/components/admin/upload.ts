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

export async function studioImage(path: string, mode: string, notes = "", facts = ""): Promise<{ blob: Blob; editorial: Editorial | null }> {
  const r = await fetch("/admin/api/studio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, mode, notes, facts }) });
  if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) throw await fail(r);
  let editorial: Editorial | null = null;
  const h = r.headers.get("x-editorial");
  if (h) {
    try {
      editorial = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(h), (c) => c.charCodeAt(0))));
    } catch { /* note is optional */ }
  }
  return { blob: await r.blob(), editorial };
}

export async function transcribeAudio(audio: Blob): Promise<string> {
  const r = await fetch("/admin/api/transcribe", { method: "POST", headers: { "Content-Type": audio.type || "audio/webm" }, body: audio });
  if (!r.ok) throw await fail(r);
  return ((await r.json()) as { text: string }).text;
}
