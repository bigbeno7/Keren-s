/**
 * Anonymous counters: how many visits, from which source, which pieces were looked at.
 * Nothing identifies the visitor: no cookie, no id, no address. The source of the visit is kept in
 * this tab only (sessionStorage) so later clicks count under it.
 */
export type HitKind = "visit" | "item" | "whatsapp" | "request";
export const SOURCES = ["instagram", "tiktok", "facebook", "google", "whatsapp", "other", "direct"] as const;
export type Source = (typeof SOURCES)[number];
const KEY = "kerens:src";

/** Where this visit came from: ?utm_source= first, then the referring site. */
export function sourceOf(search: string, referrer: string, ownHost: string): Source {
  const utm = (new URLSearchParams(search).get("utm_source") ?? "").toLowerCase();
  let host = "";
  try { host = referrer ? new URL(referrer).hostname.toLowerCase() : ""; } catch { /* odd referrer */ }
  if (host === ownHost) host = "";
  const from = utm || host;
  if (!from) return "direct";
  if (/instagram|^ig$/.test(from)) return "instagram";
  if (/tiktok/.test(from)) return "tiktok";
  if (/facebook|^fb$|(^|\.)fb\./.test(from)) return "facebook";
  if (/whatsapp|wa\.me/.test(from)) return "whatsapp";
  if (/google/.test(from)) return "google";
  return "other";
}

export function hit(kind: HitKind, item = "") {
  try {
    let source = sessionStorage.getItem(KEY);
    if (!source) {
      source = sourceOf(location.search, document.referrer, location.hostname);
      sessionStorage.setItem(KEY, source);
    }
    const body = JSON.stringify({ kind, source, item });
    if (!navigator.sendBeacon?.("/api/hit", body)) void fetch("/api/hit", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch { /* storage blocked: not counted */ }
}

/** True once per tab: a visit is counted once, however many pages she opens. */
export function firstInTab() {
  try { return !sessionStorage.getItem(KEY); } catch { return false; }
}
