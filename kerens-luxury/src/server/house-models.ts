import "server-only";
/**
 * KEREN'S House Models from the official registry (house_models_registry.json, ids KR-HM-…).
 *
 * - The registry id is the model's permanent id. An existing model is never renamed or recreated.
 * - Reference photos are kept byte for byte in KV, one record each in house_model_refs.
 * - status "anchor" = the original identity reference from the registry: never replaced, never changed.
 *   "candidate" = a supplementary view that is not approved: it never replaces an anchor and is not an
 *   identity master until Ben / Keren approve it. Nothing here publishes anything.
 */
import { createHash } from "node:crypto";
import { getEnv } from "./env";
import { all, first, run, now, newId } from "./db";
import { ConnectError, LIMITS, checkImportUrl, getModel, listModels, logConnect, safeFetch, storeImageBytes, type HouseModel } from "./connect";
import { brand } from "@/config/brand";

export const REGISTRY_ID = /^KR-HM-[A-Z]{2,12}$/;
export const REF_KINDS = ["face", "body", "cover", "runway", "view", "sheet"] as const;
export type RefKind = (typeof REF_KINDS)[number];
export type RefStatus = "anchor" | "candidate" | "approved" | "rejected";
export interface ModelRef {
  id: string; model_id: string; kind: RefKind; label: string; src: string; sha256: string; bytes: number; w: number; h: number;
  mime: string; status: RefStatus; source: string; note: string; created_at: string; decided_at: string;
}
/** One reference the registry asks for: a file in the package (path) or a remote file (url). */
export interface PlanItem { kind: RefKind; label: string; status: "anchor" | "candidate"; path?: string; url?: string; sha256?: string }
export type Entry = Record<string, unknown> & { id: string; name_he: string; name_en: string };
export interface Rules { registry_version: string; brand: string; production_rules_en: string[]; identity_lock_rule: string; model_ids: string[]; imported_at: string }

const RULES_KEY = "house_models_rules";
const s = (x: unknown) => (typeof x === "string" ? x.trim() : "");
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const abs = (p: string) => (p.startsWith("/") ? `${brand.siteUrl}${p}` : p);
const parse = <T>(x: string, d: T): T => { try { return x ? (JSON.parse(x) as T) : d; } catch { return d; } };

export const entryOf = (m: Pick<HouseModel, "id"> & { registry?: string }) => parse<Entry | null>(m.registry ?? "", null);
export async function getRules() {
  const r = await first<{ value: string }>("SELECT value FROM settings WHERE key = ?", RULES_KEY);
  return parse<Rules | null>(r?.value ?? "", null);
}

/* ───────────── What the registry asks for ───────────── */
const VIEW_LABEL: Record<string, string> = {
  face_neutral: "Face, neutral", face_smile: "Face, smiling", full_body_front: "Full body, front",
  full_body_45deg: "Full body, 45°", full_body_side: "Full body, side", full_body_back: "Full body, back",
};
const viewLabel = (path: string) => {
  const k = (path.split("/").pop() ?? "").replace(/\.[a-z]+$/i, "").replace(/^\d+_/, "");
  return VIEW_LABEL[k] ?? k.replace(/_/g, " ");
};

export function refPlan(e: Entry): PlanItem[] {
  const out: PlanItem[] = [];
  const add = (x: PlanItem | null) => { if (x) out.push(x); };
  const file = (key: string, kind: RefKind, label: string, status: PlanItem["status"], sum?: unknown) =>
    s(e[key]) ? { kind, label, status, path: s(e[key]), ...(s(sum) ? { sha256: s(sum).toLowerCase() } : {}) } : null;
  const url = (key: string, kind: RefKind, label: string, status: PlanItem["status"]) => (s(e[key]) ? { kind, label, status, url: s(e[key]) } : null);
  add(file("original_cover_reference", "cover", "Original cover — the authority for her face", "anchor"));
  add(file("full_body_anchor", "body", "Full-body master", "anchor", e.full_body_sha256));
  add(file("face_anchor", "face", "Face crop of the full-body master", "anchor"));
  add(url("face_anchor_url", "face", "Original runway face — the authority for her face", "anchor"));
  add(url("full_body_anchor_url", "body", "Full-body reference", "anchor"));
  add(url("original_runway_frame_url", "runway", "Original runway frame", "anchor"));
  add(file("candidate_sheet", "sheet", "Six-view identity sheet (candidate)", "candidate", e.candidate_sheet_sha256));
  add(url("candidate_sheet_url", "sheet", "Six-view identity sheet (candidate)", "candidate"));
  for (const v of Array.isArray(e.candidate_views) ? e.candidate_views : []) if (s(v)) out.push({ kind: "view", label: `${viewLabel(s(v))} (candidate)`, status: "candidate", path: s(v) });
  return out;
}
const sourceOf = (p: PlanItem) => p.path ?? p.url ?? "";

/* ───────────── Registry import ───────────── */
export function parseRegistry(raw: unknown) {
  const r = (typeof raw === "string" ? parse<unknown>(raw, null) : raw) as Record<string, unknown> | null;
  if (!r || !Array.isArray(r.models) || !r.models.length) throw new ConnectError("bad_registry", "הקובץ house_models_registry.json לא תקין (אין רשימת models).");
  const seen = new Set<string>();
  const models = r.models.map((x, i) => {
    const e = x as Entry;
    const id = s(e?.id).toUpperCase();
    if (!REGISTRY_ID.test(id)) throw new ConnectError("bad_registry", `מזהה לא תקין ברשומה ${i + 1}: ${s(e?.id) || "חסר"}`);
    if (seen.has(id)) throw new ConnectError("bad_registry", `המזהה ${id} מופיע פעמיים.`);
    seen.add(id);
    if (!s(e.name_he) || !s(e.name_en)) throw new ConnectError("bad_registry", `ל-${id} חסר שם בעברית או באנגלית.`);
    return { ...e, id, name_he: s(e.name_he), name_en: s(e.name_en) } as Entry;
  });
  const rules: Rules = {
    registry_version: s(r.registry_version), brand: s(r.brand),
    production_rules_en: Array.isArray(r.production_rules_en) ? r.production_rules_en.map(s).filter(Boolean) : [],
    identity_lock_rule: s(r.identity_lock_rule), model_ids: models.map((m) => m.id), imported_at: now(),
  };
  return { models, rules };
}

export type ImportResult = { id: string; name: string; result: "created" | "updated" | "unchanged" | "conflict"; message: string; plan: PlanItem[] };

/**
 * Creates each registry model under its permanent id. An existing model keeps its name and identity:
 * a different name or a new identity_version is reported as a conflict and nothing of it is changed.
 */
export async function importRegistry(raw: unknown): Promise<{ version: string; models: ImportResult[] }> {
  const { models, rules } = parseRegistry(raw);
  const out: ImportResult[] = [];
  for (const e of models) {
    const plan = refPlan(e);
    const row = await first<{ id: string; name: string; name_en: string; registry: string }>("SELECT id, name, name_en, registry FROM house_models WHERE id = ?", e.id);
    if (!row) {
      await run(
        "INSERT INTO house_models (id, name, name_en, face, body, refs, notes, registry, active, created_at, updated_at) VALUES (?, ?, ?, '', '', '[]', ?, ?, 1, ?, ?)",
        e.id, e.name_he, e.name_en, s(e.notes).slice(0, 2000), JSON.stringify(e), now(), now(),
      );
      out.push({ id: e.id, name: e.name_he, result: "created", message: "נוצרה", plan });
      continue;
    }
    const prev = parse<Entry | null>(row.registry, null);
    if (row.name !== e.name_he || (row.name_en && row.name_en !== e.name_en)) {
      out.push({ id: e.id, name: row.name, result: "conflict", message: `קיימת כבר בשם "${row.name}${row.name_en ? ` / ${row.name_en}` : ""}". לא שונתה.`, plan: [] });
      continue;
    }
    if (prev && s(prev.identity_version) && s(prev.identity_version) !== s(e.identity_version)) {
      out.push({ id: e.id, name: row.name, result: "conflict", message: `גרסת זהות ${s(prev.identity_version)} קיימת; גרסה ${s(e.identity_version)} דורשת אישור מפורש. לא שונתה.`, plan: [] });
      continue;
    }
    const anchorKeys = ["full_body_anchor", "face_anchor", "full_body_sha256", "original_cover_reference", "face_anchor_url", "full_body_anchor_url", "original_runway_frame_url"];
    const moved = prev ? anchorKeys.filter((k) => s(prev[k]) !== s(e[k])) : [];
    if (moved.length) {
      out.push({ id: e.id, name: row.name, result: "conflict", message: `הרישום משנה עוגן קיים (${moved.join(", ")}). העוגנים אינם מוחלפים ללא אישור מפורש וגרסה חדשה. לא שונתה.`, plan: [] });
      continue;
    }
    if (prev && JSON.stringify(prev) === JSON.stringify(e)) { out.push({ id: e.id, name: row.name, result: "unchanged", message: "קיימת, ללא שינוי", plan }); continue; }
    await run("UPDATE house_models SET name_en = ?, notes = ?, registry = ?, updated_at = ? WHERE id = ?", e.name_en, s(e.notes).slice(0, 2000), JSON.stringify(e), now(), e.id);
    out.push({ id: e.id, name: row.name, result: "updated", message: "קיימת; פרטי הרישום עודכנו (השם והזהות לא שונו)", plan });
  }
  await run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", RULES_KEY, JSON.stringify(rules));
  await logConnect("admin", "house_models_registry", "", true, { version: rules.registry_version, models: out.map((m) => `${m.id}:${m.result}`) });
  return { version: rules.registry_version, models: out };
}

/* ───────────── References ───────────── */
export const listRefs = (modelId: string) =>
  all<ModelRef>("SELECT * FROM house_model_refs WHERE model_id = ? ORDER BY CASE status WHEN 'anchor' THEN 0 WHEN 'approved' THEN 1 WHEN 'candidate' THEN 2 ELSE 3 END, created_at", modelId);

export type RefResult = { result: "stored" | "exists"; ref: ModelRef };

/** Stores one reference photo byte for byte. The registry checksum, when given, must match. An anchor is never replaced. */
export async function addModelRef(modelId: string, bytes: Uint8Array<ArrayBuffer>, meta: { kind: string; label: string; status: string; source: string; sha256?: string }): Promise<RefResult> {
  const model = await getModel(modelId);
  if (!model) throw new ConnectError("model_not_found", `אין דוגמנית ${modelId}.`, 404);
  const kind = REF_KINDS.find((k) => k === meta.kind);
  if (!kind) throw new ConnectError("bad_kind", "סוג רפרנס לא תקין.");
  const status = meta.status === "anchor" ? "anchor" : meta.status === "candidate" ? "candidate" : null;
  if (!status) throw new ConnectError("bad_status", "רפרנס חדש נשמר כעוגן או כמועמד בלבד.");
  const sum = sha(bytes);
  const want = s(meta.sha256).toLowerCase();
  if (want && want !== sum) throw new ConnectError("checksum_mismatch", `ה-checksum לא תואם לרישום (${meta.source}). הקובץ לא נשמר.`, 409);
  const twin = await first<ModelRef>("SELECT * FROM house_model_refs WHERE model_id = ? AND sha256 = ?", model.id, sum);
  if (twin) return { result: "exists", ref: twin };
  if (status === "anchor") {
    // One file per registry anchor: a different file for the same anchor is refused, never swapped in.
    const same = await first<ModelRef>("SELECT * FROM house_model_refs WHERE model_id = ? AND status = 'anchor' AND source = ?", model.id, s(meta.source));
    if (same) throw new ConnectError("anchor_conflict", `לעוגן ${meta.source} כבר שמור קובץ אחר. העוגן לא מוחלף.`, 409);
  }
  const stored = await storeImageBytes(bytes);
  const ref: ModelRef = {
    id: `ref_${newId(12)}`, model_id: model.id, kind, label: s(meta.label).slice(0, 120), src: stored.src, sha256: sum, bytes: stored.bytes,
    w: stored.w, h: stored.h, mime: stored.mime, status, source: s(meta.source).slice(0, 500), note: "", created_at: now(), decided_at: "",
  };
  try {
    await run(
      "INSERT INTO house_model_refs (id, model_id, kind, label, src, sha256, bytes, w, h, mime, status, source, note, created_at, decided_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, '')",
      ref.id, ref.model_id, ref.kind, ref.label, ref.src, ref.sha256, ref.bytes, ref.w, ref.h, ref.mime, ref.status, ref.source, ref.created_at,
    );
  } catch (e) {
    await stored.drop().catch(() => {});
    const again = await first<ModelRef>("SELECT * FROM house_model_refs WHERE model_id = ? AND sha256 = ?", model.id, sum);
    if (again) return { result: "exists", ref: again };
    throw e;
  }
  // The model's main face / full-body photo: the first anchor of that kind (never overwritten).
  if (status === "anchor" && (kind === "face" || kind === "body")) {
    await run(`UPDATE house_models SET ${kind} = ?, updated_at = ? WHERE id = ? AND ${kind} = ''`, ref.src, now(), model.id);
  }
  await logConnect("admin", "house_model_ref", "", true, { model: model.id, kind, status, sha256: sum, source: ref.source });
  return { result: "stored", ref };
}

/** Downloads a remote reference (e.g. Naomi's fal files). On failure nothing is stored and nothing is substituted. */
export async function addModelRefFromUrl(modelId: string, item: PlanItem): Promise<RefResult> {
  if (!item.url) throw new ConnectError("no_url", "חסר קישור.");
  const u = await checkImportUrl(item.url);
  const res = await safeFetch(u, "image/*,application/octet-stream");
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > LIMITS.imageBytes) throw new ConnectError("too_large", "הקובץ גדול מדי.", 413);
  const bytes = new Uint8Array(await res.arrayBuffer());
  return addModelRef(modelId, bytes, { kind: item.kind, label: item.label, status: item.status, source: item.url, sha256: item.sha256 });
}

/** Ben / Keren approve or reject a candidate view. Anchors cannot be changed here. */
export async function decideRef(refId: string, decision: "approved" | "rejected" | "candidate") {
  const ref = await first<ModelRef>("SELECT * FROM house_model_refs WHERE id = ?", refId);
  if (!ref) throw new ConnectError("ref_not_found", "הרפרנס לא נמצא.", 404);
  if (ref.status === "anchor") throw new ConnectError("anchor_locked", "תמונת עוגן אינה משתנה.");
  await run("UPDATE house_model_refs SET status = ?, decided_at = ? WHERE id = ?", decision, decision === "candidate" ? "" : now(), refId);
  await logConnect("admin", "house_model_ref_decision", "", true, { model: ref.model_id, ref: refId, decision });
  return ref.model_id;
}

/* ───────────── Health check ───────────── */
export interface ModelHealth { id: string; name: string; ok: boolean; errors: string[]; warnings: string[]; anchors: number; candidates: number; approved: number; checked_files: number }

async function kvSha(src: string) {
  const env = await getEnv();
  const key = src.replace(/^\/media\//, "");
  const [full, thumb] = await Promise.all([env.MEDIA.get(key, "arrayBuffer"), env.MEDIA.get(`${key}-t`, "arrayBuffer")]);
  return { sum: full ? sha(new Uint8Array(full)) : null, bytes: full?.byteLength ?? 0, thumb: !!thumb };
}

export async function healthCheck(): Promise<{ ok: boolean; version: string; expected: number; models: ModelHealth[] }> {
  const rules = await getRules();
  const ids = rules?.model_ids ?? [];
  const models: ModelHealth[] = [];
  for (const id of ids) {
    const h: ModelHealth = { id, name: "", ok: false, errors: [], warnings: [], anchors: 0, candidates: 0, approved: 0, checked_files: 0 };
    models.push(h);
    const m = await first<{ id: string; name: string; name_en: string; face: string; body: string; registry: string; active: number }>("SELECT * FROM house_models WHERE id = ?", id);
    if (!m) { h.errors.push("הפרופיל לא קיים"); continue; }
    h.name = m.name;
    const e = parse<Entry | null>(m.registry, null);
    if (!e) { h.errors.push("אין רשומת registry"); continue; }
    if (e.name_he !== m.name || e.name_en !== m.name_en) h.errors.push("השם לא תואם לרישום");
    if (!m.active) h.warnings.push("הפרופיל לא פעיל (לא יופיע ב-list_house_models)");
    const refs = await listRefs(id);
    h.anchors = refs.filter((r) => r.status === "anchor").length;
    h.candidates = refs.filter((r) => r.status === "candidate").length;
    h.approved = refs.filter((r) => r.status === "approved").length;
    for (const p of refPlan(e)) {
      const r = refs.find((x) => x.source === sourceOf(p));
      const what = `${p.label} (${p.path ?? "קישור"})`;
      if (!r) { (p.status === "anchor" ? h.errors : h.warnings).push(`חסר: ${what}`); continue; }
      if (p.status === "anchor" && r.status !== "anchor") h.errors.push(`${what}: נשמר בסטטוס ${r.status} ולא כעוגן`);
      if (p.sha256 && p.sha256 !== r.sha256) h.errors.push(`${what}: checksum לא תואם לרישום`);
    }
    for (const r of refs) {
      const k = await kvSha(r.src);
      h.checked_files++;
      if (!k.sum) { h.errors.push(`הקובץ ${r.label} חסר באחסון`); continue; }
      if (k.sum !== r.sha256 || k.bytes !== r.bytes) h.errors.push(`הקובץ ${r.label} באחסון שונה מהמקור (checksum)`);
      if (!k.thumb) h.warnings.push(`חסר עותק קטן ל-${r.label}`);
    }
    const faceRef = refs.find((r) => r.src === m.face && r.status === "anchor");
    const bodyRef = refs.find((r) => r.src === m.body && r.status === "anchor");
    if (!faceRef) h.errors.push("תמונת הפנים הראשית אינה עוגן שמור");
    if (!bodyRef) h.errors.push("תמונת הגוף הראשית אינה עוגן שמור");
    h.ok = h.errors.length === 0;
  }
  if (!ids.length) return { ok: false, version: "", expected: 0, models };
  await logConnect("admin", "house_models_health", "", models.every((m) => m.ok), models.map((m) => `${m.id}:${m.ok ? "ok" : m.errors.length}`));
  return { ok: models.every((m) => m.ok), version: rules?.registry_version ?? "", expected: ids.length, models };
}

/* ───────────── What ChatGPT / Claude see ───────────── */
const USAGE =
  "To show an item on this model: fetch EVERY image in identity_references (face, full body; for Ella also the original cover, which is the authority for her face; for Naomi the original runway face) and pass them to the generation together with the item's own photos. " +
  "Keep her identity, face, complexion, hair and body proportions exactly. The garment comes only from the item's photos, never from the clothing in these references. " +
  "candidate_references are NOT approved: never use one as an identity master or instead of an identity reference. If any identity reference cannot be opened, STOP for this model; never use a lookalike or another model. " +
  "Do not rename, recreate or change this model. Imports are previews only; nothing is published without Ben / Keren.";
const EXTERNAL = ["fal_entity_id", "fal_handle", "candidate_sheet_fal_asset_id", "chatgpt_saved_reference_name", "chatgpt_saved_reference_id", "source_file_id"];
const TEXT = ["role", "identity_version", "description_he", "editorial_direction_he", "visual_identity_en", "identity_priority", "additional_views_status", "candidate_note"];

const refView = (r: ModelRef) => ({ url: abs(r.src), kind: r.kind, label: r.label, status: r.status, sha256: r.sha256, width: r.w, height: r.h, bytes: r.bytes, mime: r.mime });

export function houseModelView(m: HouseModel & { name_en?: string; registry?: string }, refs: ModelRef[]) {
  const e = entryOf(m);
  if (!e) {
    // A model made by hand in the admin (HM-…): its photos are its references.
    const urls = [m.face, m.body, ...m.refs].filter(Boolean);
    return {
      id: m.id, name: m.name, name_he: m.name, name_en: m.name_en || null, active: m.active, notes: m.notes, registry: false,
      face_url: m.face ? abs(m.face) : null, body_url: m.body ? abs(m.body) : null, reference_urls: urls.map(abs),
      identity_references: urls.map((u) => ({ url: abs(u), kind: u === m.face ? "face" : u === m.body ? "body" : "view", status: "approved" })),
      candidate_references: [], usage: USAGE,
    };
  }
  const ident = refs.filter((r) => r.status === "anchor" || r.status === "approved");
  const cand = refs.filter((r) => r.status === "candidate");
  const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => s(e[k])).map((k) => [k, s(e[k])]));
  return {
    id: m.id, name: m.name, name_he: e.name_he, name_en: e.name_en, active: m.active, registry: true,
    identity_status: s(e.status) || null,
    ...pick(TEXT), notes: m.notes,
    external_references: pick(EXTERNAL),
    face_url: m.face ? abs(m.face) : null, body_url: m.body ? abs(m.body) : null,
    identity_references: ident.map(refView),
    candidate_references: cand.map((r) => ({ ...refView(r), use: "Not approved: never an identity master." })),
    reference_urls: ident.map((r) => abs(r.src)),
    usage: USAGE,
  };
}

async function refsByModel(ids: string[]) {
  if (!ids.length) return new Map<string, ModelRef[]>();
  const rows = await all<ModelRef>(`SELECT * FROM house_model_refs WHERE status != 'rejected' AND model_id IN (${ids.map(() => "?").join(",")}) ORDER BY CASE status WHEN 'anchor' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, created_at`, ...ids);
  const map = new Map<string, ModelRef[]>();
  for (const r of rows) map.set(r.model_id, [...(map.get(r.model_id) ?? []), r]);
  return map;
}

export async function connectListModels(includeInactive: boolean) {
  const models = await listModels(!includeInactive);
  const refs = await refsByModel(models.map((m) => m.id));
  const rules = await getRules();
  return {
    registry_version: rules?.registry_version || null,
    production_rules: rules?.production_rules_en ?? [],
    identity_lock_rule: rules?.identity_lock_rule || null,
    models: models.map((m) => houseModelView(m, refs.get(m.id) ?? [])),
  };
}

/** By permanent id (KR-HM-… / HM-…) or by the exact Hebrew or English name. */
export async function resolveModel(idOrName: string) {
  const q = s(idOrName);
  if (!q) throw new ConnectError("bad_model", "Send model_id or name.");
  const byId = await getModel(q);
  if (byId) return byId;
  let hits = (await listModels(false)).filter((m) => m.name === q || (m.name_en ?? "").toLowerCase() === q.toLowerCase());
  // The official registry decides: a registry model wins over an older hand-made model of the same name.
  const official = hits.filter((m) => REGISTRY_ID.test(m.id));
  if (official.length) hits = official;
  if (hits.length > 1) throw new ConnectError("ambiguous_model", `More than one house model is called "${q}": ${hits.map((h) => h.id).join(", ")}. Use the id.`, 409);
  if (!hits.length) throw new ConnectError("model_not_found", `No house model "${q}". Do not substitute another model.`, 404);
  return hits[0];
}

export async function connectGetModel(idOrName: string) {
  const m = await resolveModel(idOrName);
  const refs = (await refsByModel([m.id])).get(m.id) ?? [];
  const rules = await getRules();
  return { ...houseModelView(m, refs), production_rules: rules?.production_rules_en ?? [], identity_lock_rule: rules?.identity_lock_rule || null };
}

/**
 * The photos that define a model's identity, for generation: anchors first (for Ella the original cover,
 * which rules her face), then approved views. Never candidates. Throws if the model or her anchors are missing.
 */
export async function identityPaths(modelId: string): Promise<{ id: string; name: string; paths: string[] }> {
  const m = await getModel(modelId);
  if (!m) throw new ConnectError("model_not_found", "הדוגמנית לא נמצאה.", 404);
  const label = m.name_en ? `${m.name_en} (${m.name})` : m.name;
  if (!entryOf(m)) {
    const paths = [m.face, m.body, ...m.refs].filter(Boolean).slice(0, 4);
    if (!paths.length) throw new ConnectError("no_refs", `לדוגמנית ${m.name} אין תמונות רפרנס.`);
    return { id: m.id, name: label, paths };
  }
  const refs = await listRefs(m.id);
  const rank: Record<string, number> = { cover: 0, face: 1, body: 2, runway: 3, view: 4, sheet: 5 };
  const anchors = refs.filter((r) => r.status === "anchor" && r.kind !== "runway").sort((a, b) => rank[a.kind] - rank[b.kind]);
  if (!anchors.some((r) => r.kind === "face" || r.kind === "cover") || !anchors.some((r) => r.kind === "body")) {
    throw new ConnectError("anchor_missing", `חסרות תמונות עוגן לדוגמנית ${m.name}. לא מפיקים בלעדיהן.`);
  }
  const approved = refs.filter((r) => r.status === "approved").sort((a, b) => rank[a.kind] - rank[b.kind]);
  return { id: m.id, name: label, paths: [...anchors, ...approved].slice(0, 4).map((r) => r.src) };
}

/** For pickers in the admin: active models with their face photo. */
export async function modelChoices() {
  return (await listModels(true)).map((m) => ({ id: m.id, name: m.name, name_en: m.name_en || "", face: m.face || m.body || "" }));
}
