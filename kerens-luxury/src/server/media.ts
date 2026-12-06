import "server-only";
import { getEnv } from "./env";
import { newId } from "./db";

const ALLOWED = ["image/jpeg", "image/webp", "image/png"];
const MAX = 8 * 1024 * 1024;

/** Raw bytes straight from the request body (no multipart parsing — cheap on CPU). */
export async function putPhotoBytes(bytes: ArrayBuffer, type: string, kind: "full" | "thumb", baseKey?: string) {
  if (!ALLOWED.includes(type)) throw new Error("סוג קובץ לא נתמך");
  if (!bytes.byteLength) throw new Error("התמונה ריקה");
  if (bytes.byteLength > MAX) throw new Error("התמונה גדולה מדי");
  const env = await getEnv();
  const key = baseKey ?? `p/${newId(14)}`;
  await env.MEDIA.put(kind === "thumb" ? `${key}-t` : key, bytes, { metadata: { type } });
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
