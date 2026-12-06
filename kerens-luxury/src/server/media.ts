import "server-only";
import { getEnv } from "./env";
import { newId } from "./db";

const ALLOWED = ["image/jpeg", "image/webp", "image/png"];
const MAX = 8 * 1024 * 1024;

/** Stores one photo (already resized in the browser) and returns its public path. */
export async function putPhoto(file: File, kind: "full" | "thumb", baseKey?: string) {
  if (!ALLOWED.includes(file.type)) throw new Error("סוג קובץ לא נתמך");
  if (file.size > MAX) throw new Error("התמונה גדולה מדי");
  const env = await getEnv();
  const key = baseKey ?? `p/${newId(14)}`;
  const k = kind === "thumb" ? `${key}-t` : key;
  await env.MEDIA.put(k, await file.arrayBuffer(), { metadata: { type: file.type } });
  return `/media/${key}`;
}

export async function getPhoto(key: string) {
  const env = await getEnv();
  return env.MEDIA.getWithMetadata<{ type?: string }>(key, "arrayBuffer");
}

export async function deletePhoto(path: string) {
  const key = path.replace(/^\/media\//, "");
  if (!key.startsWith("p/")) return;
  const env = await getEnv();
  await Promise.all([env.MEDIA.delete(key), env.MEDIA.delete(`${key}-t`)]);
}
