import "server-only";
import { all, run, newId, now } from "./db";
import { getInternal } from "./repo";
import { brand } from "@/config/brand";

/**
 * Posting to the shop's Facebook Page and Instagram professional account through the
 * Meta Graph API, with a long-lived token saved in Settings (D1, never sent to the browser).
 * Images are passed by public URL (https://kerensluxury.com/media/...), as the API requires.
 */
const GRAPH = "https://graph.facebook.com/v24.0";

export class SocialError extends Error {}

export async function metaConfig() {
  const [token, pageId, igId] = await Promise.all([getInternal("meta_token"), getInternal("meta_page_id"), getInternal("meta_ig_id")]);
  return { token: token.trim(), pageId: pageId.trim(), igId: igId.trim() };
}

async function graph<T>(path: string, token: string, params: Record<string, string> = {}, method: "GET" | "POST" = "POST"): Promise<T> {
  const body = new URLSearchParams({ ...params, access_token: token });
  const res = method === "GET"
    ? await fetch(`${GRAPH}/${path}?${body}`)
    : await fetch(`${GRAPH}/${path}`, { method: "POST", body });
  const j = (await res.json().catch(() => null)) as (T & { error?: { message?: string; code?: number; error_user_msg?: string } }) | null;
  if (!res.ok || !j || j.error) {
    const e = j?.error;
    if (e?.code === 190) throw new SocialError("החיבור ל-Meta פג או לא תקין. צריך להדביק טוקן חדש בהגדרות.");
    if (e?.code === 10 || e?.code === 200) throw new SocialError(`חסרה הרשאה בטוקן של Meta: ${e.message ?? ""}`);
    throw new SocialError(`Meta: ${e?.error_user_msg || e?.message || `HTTP ${res.status}`}`);
  }
  return j;
}

/** Checks the token and finds the Instagram account linked to the Page. */
export async function checkMeta(token: string, pageId: string) {
  const p = await graph<{ name: string; instagram_business_account?: { id: string; username?: string } }>(
    pageId, token, { fields: "name,instagram_business_account{id,username}" }, "GET",
  );
  return { pageName: p.name, igId: p.instagram_business_account?.id ?? "", igUser: p.instagram_business_account?.username ?? "" };
}

/** Facebook wants a Page token; if a user/system-user token was saved, exchange it. */
async function pageToken(token: string, pageId: string) {
  try {
    const p = await graph<{ access_token?: string }>(pageId, token, { fields: "access_token" }, "GET");
    return p.access_token || token;
  } catch {
    return token;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitReady(id: string, token: string) {
  for (let i = 0; i < 10; i++) {
    const s = await graph<{ status_code?: string }>(id, token, { fields: "status_code" }, "GET");
    if (!s.status_code || s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new SocialError("אינסטגרם לא הצליחו לעבד את התמונה.");
    await sleep(1500);
  }
}

export async function publishInstagram(urls: string[], caption: string) {
  const { token, igId } = await metaConfig();
  if (!token || !igId) throw new SocialError("אינסטגרם לא מחובר. חברו בהגדרות.");
  let creation: string;
  if (urls.length === 1) {
    creation = (await graph<{ id: string }>(`${igId}/media`, token, { image_url: urls[0], caption })).id;
  } else {
    const children: string[] = [];
    for (const u of urls.slice(0, 10)) children.push((await graph<{ id: string }>(`${igId}/media`, token, { image_url: u, is_carousel_item: "true" })).id);
    for (const c of children) await waitReady(c, token);
    creation = (await graph<{ id: string }>(`${igId}/media`, token, { media_type: "CAROUSEL", children: children.join(","), caption })).id;
  }
  await waitReady(creation, token);
  const { id } = await graph<{ id: string }>(`${igId}/media_publish`, token, { creation_id: creation });
  const perm = await graph<{ permalink?: string }>(id, token, { fields: "permalink" }, "GET").catch(() => ({ permalink: "" }));
  return { id, permalink: perm.permalink ?? "" };
}

export async function publishFacebook(urls: string[], caption: string) {
  const cfg = await metaConfig();
  if (!cfg.token || !cfg.pageId) throw new SocialError("פייסבוק לא מחובר. חברו בהגדרות.");
  const token = await pageToken(cfg.token, cfg.pageId);
  let id: string;
  if (urls.length === 1) {
    const r = await graph<{ id: string; post_id?: string }>(`${cfg.pageId}/photos`, token, { url: urls[0], caption });
    id = r.post_id ?? r.id;
  } else {
    const media: string[] = [];
    for (const u of urls.slice(0, 10)) media.push((await graph<{ id: string }>(`${cfg.pageId}/photos`, token, { url: u, published: "false" })).id);
    const params: Record<string, string> = { message: caption };
    media.forEach((m, i) => (params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: m })));
    id = (await graph<{ id: string }>(`${cfg.pageId}/feed`, token, params)).id;
  }
  return { id, permalink: `https://www.facebook.com/${id}` };
}

export async function recordPost(itemId: string, network: "instagram" | "facebook", postId: string, permalink: string, caption: string) {
  await run("INSERT INTO posts (id, item_id, network, post_id, permalink, caption, created_at) VALUES (?,?,?,?,?,?,?)", newId(10), itemId, network, postId, permalink, caption, now());
}

export interface Post { id: string; item_id: string; network: "instagram" | "facebook"; post_id: string; permalink: string; created_at: string }
export async function postsForItem(itemId: string) {
  return all<Post>("SELECT id, item_id, network, post_id, permalink, created_at FROM posts WHERE item_id = ? ORDER BY created_at DESC", itemId);
}

export const itemUrl = (id: string) => `${brand.siteUrl}/product/item-${id}`;
