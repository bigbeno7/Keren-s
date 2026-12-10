"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseInquiry, type InquiryDraft } from "@/lib/inquiry";
import { validHours } from "@/lib/slots";
import { requireAdmin, signIn, signOut, changePassword } from "@/server/auth";
import { deletePhoto } from "@/server/media";
import { checkMeta, SocialError } from "@/server/social";
import {
  saveItem, setItemSet, getItem, saveCustomer, createRental, updateRental, getRental, conflicts, setSetting,
  findCustomerByPhone, setSecretSetting, getInternal, saveLead, getLead, setLeadStatus, setLeadFitting, cancelLeadFitting, getCustomer, openLeadForCustomer, addSubscriber, removeSubscriber, isEmail, type LeadStatus, type ItemInput, type CustomerInput, type RentalStatus, type PaymentStatus, type SettingKey, SETTING_KEYS,
} from "@/server/repo";

export type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const int = (v: FormDataEntryValue | null) => Math.max(0, Math.round(Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0));
const str = (v: FormDataEntryValue | null, max = 2000) => String(v ?? "").trim().slice(0, max);
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/* ───────────── Auth ───────────── */
export async function loginAction(_: unknown, fd: FormData): Promise<Result> {
  const r = await signIn(str(fd.get("password"), 200));
  if (!r.ok) return r;
  redirect("/admin");
}
export async function logoutAction() {
  await signOut();
  redirect("/admin/login");
}

/* ───────────── Items ───────────── */
export async function saveItemAction(id: string | null, fd: FormData): Promise<Result<string>> {
  await requireAdmin();
  const paths = (k: string) => { try { return (JSON.parse(str(fd.get(k), 20000)) as string[]).filter((s) => /^\/media\/p\/[a-z0-9]+$/.test(s)); } catch { return []; } };
  const images = paths("images");
  const info_images = paths("info_images").slice(0, 12);
  const v: ItemInput = {
    title: str(fd.get("title"), 200),
    designer: str(fd.get("designer"), 100),
    category: str(fd.get("category"), 40),
    size: str(fd.get("size"), 40),
    color: str(fd.get("color"), 60),
    rental_price: int(fd.get("rental_price")),
    value: int(fd.get("value")),
    condition: str(fd.get("condition"), 40),
    description: str(fd.get("description"), 3000),
    images,
    info_images,
    status: (["draft", "published", "archived"].includes(str(fd.get("status"))) ? str(fd.get("status")) : "draft") as ItemInput["status"],
  };
  if (!v.title) return { ok: false, error: "חסר שם לפריט" };
  if (v.status === "published" && !v.images.length) return { ok: false, error: "כדי לפרסם צריך לפחות תמונה אחת" };
  if (v.status === "published" && !v.rental_price) return { ok: false, error: "כדי לפרסם צריך מחיר השכרה" };
  // Remove photos that were taken off the item.
  if (id) {
    const before = await getItem(id);
    const kept = [...v.images, ...v.info_images];
    const removed = [...(before?.images ?? []), ...(before?.info_images ?? [])].filter((p) => !kept.includes(p));
    await Promise.all(removed.map(deletePhoto));
  }
  const nid = await saveItem(id, v);
  // Other pieces of the same outfit (suit/set). Absent field = leave the set as it is.
  const setRaw = fd.get("set_members");
  if (typeof setRaw === "string") {
    let members: string[] = [];
    try { members = (JSON.parse(setRaw) as unknown[]).filter((x): x is string => typeof x === "string" && /^[a-z0-9]{4,20}$/.test(x)).slice(0, 8); } catch { /* ignore */ }
    await setItemSet(nid, members, int(fd.get("set_price")));
  }
  revalidatePath("/", "layout");
  return { ok: true, data: nid };
}

/* ───────────── Customers ───────────── */
export async function saveCustomerAction(id: string | null, fd: FormData): Promise<Result<string>> {
  await requireAdmin();
  const v: CustomerInput = {
    name: str(fd.get("name"), 120),
    phone: str(fd.get("phone"), 30),
    email: str(fd.get("email"), 120),
    notes: str(fd.get("notes"), 2000),
  };
  if (!v.name) return { ok: false, error: "חסר שם" };
  if (!id && v.phone) {
    const dup = await findCustomerByPhone(v.phone);
    if (dup) return { ok: false, error: `כבר קיימת לקוחה עם הטלפון הזה: ${dup.name}` };
  }
  if (v.email && !isEmail(v.email.trim())) return { ok: false, error: "כתובת האימייל לא תקינה" };
  const nid = await saveCustomer(id, v);
  // Only with her explicit yes (Keren ticks it after asking).
  if (fd.get("consent") === "1" && v.email) await addSubscriber({ email: v.email, name: v.name, phone: v.phone, customer_id: nid, source: "נוספה באדמין" });
  revalidatePath("/admin", "layout");
  return { ok: true, data: nid };
}

/* ───────────── Rentals ───────────── */
export async function checkConflictsAction(itemIds: string[], pickup: string, ret: string, exceptRental?: string) {
  await requireAdmin();
  if (!isDate(pickup) || !isDate(ret)) return [];
  return conflicts(itemIds, pickup, ret, exceptRental);
}

export async function createRentalAction(input: {
  customer_id: string;
  event_date: string;
  pickup_date: string;
  return_date: string;
  lines: { item_id: string; price: number }[];
  total: number;
  notes: string;
  /** The inquiry this rental came from — marked as closed with this rental. */
  lead_id?: string;
}): Promise<Result<string>> {
  await requireAdmin();
  const { customer_id, event_date, pickup_date, return_date } = input;
  if (!customer_id) return { ok: false, error: "בחרי לקוחה" };
  if (!input.lines.length) return { ok: false, error: "בחרי לפחות פריט אחד" };
  if (![event_date, pickup_date, return_date].every(isDate)) return { ok: false, error: "תאריכים לא תקינים" };
  if (pickup_date > return_date) return { ok: false, error: "תאריך האיסוף אחרי תאריך ההחזרה" };
  const c = await conflicts(input.lines.map((l) => l.item_id), pickup_date, return_date);
  if (c.length) return { ok: false, error: `חלק מהפריטים כבר משוריינים בתאריכים האלה (השכרה #${c[0].number})` };
  const { id } = await createRental({
    customer_id, event_date, pickup_date, return_date,
    status: "confirmed",
    total: Math.max(0, Math.round(input.total)),
    notes: input.notes.slice(0, 2000),
    lines: input.lines.map((l) => ({ item_id: l.item_id, price: Math.max(0, Math.round(l.price)) })),
  });
  if (input.lead_id) {
    const lead = await getLead(input.lead_id);
    if (lead && lead.customer_id === customer_id) await setLeadStatus(lead.id, "won", id);
  }
  revalidatePath("/", "layout");
  return { ok: true, data: id };
}

/* ───────────── Leads (inquiries + fittings) ───────────── */
const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

export async function saveLeadAction(id: string | null, fd: FormData): Promise<Result<string>> {
  await requireAdmin();
  const customer_id = str(fd.get("customer_id"), 40);
  if (!customer_id || !(await getCustomer(customer_id))) return { ok: false, error: "בחרי לקוחה" };
  const event_date = str(fd.get("event_date"), 10);
  if (event_date && !isDate(event_date)) return { ok: false, error: "תאריך האירוע לא תקין" };
  const fDate = str(fd.get("fitting_date"), 10);
  const fTime = str(fd.get("fitting_time"), 5);
  if (fDate && !isDate(fDate)) return { ok: false, error: "תאריך המדידה לא תקין" };
  if (fTime && !isTime(fTime)) return { ok: false, error: "שעת המדידה לא תקינה" };
  if (fTime && !fDate) return { ok: false, error: "חסר תאריך למדידה" };
  if (fDate && !fTime) return { ok: false, error: "חסרה שעה למדידה" };
  const fitting_at = fDate ? `${fDate}T${fTime}` : "";
  let items: string[] = [];
  try { items = (JSON.parse(str(fd.get("items"), 2000)) as unknown[]).filter((x): x is string => typeof x === "string" && /^[a-z0-9]{4,20}$/.test(x)).slice(0, 12); } catch { /* none */ }
  const before = id ? await getLead(id) : null;
  if (id && !before) return { ok: false, error: "הפנייה לא נמצאה" };
  // A booked time makes it a fitting; clearing the time puts it back in contact. Closed leads stay closed.
  let status: LeadStatus = before?.status ?? "new";
  if (status === "new" || status === "fitting") status = fitting_at ? "fitting" : "new";
  const nid = await saveLead(id, {
    customer_id, event_date, fitting_at, items, status,
    wanted: str(fd.get("wanted"), 1000),
    source: str(fd.get("source"), 40),
    notes: str(fd.get("notes"), 2000),
  });
  revalidatePath("/admin", "layout");
  return { ok: true, data: nid };
}

/** Pasted WhatsApp text → inquiry fields; finds the inquiry/customer if they are already in the system. */
export async function parseInquiryAction(text: string): Promise<Result<{
  existingLead?: string;
  customer?: { id: string; name: string; phone: string; email: string };
  openLead?: string;
  itemId?: string;
  draft: InquiryDraft;
}>> {
  await requireAdmin();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
  const draft = parseInquiry(String(text ?? ""), today);
  if (draft.ref && (await getLead(draft.ref))) return { ok: true, data: { existingLead: draft.ref, draft } };
  const c = draft.phone ? await findCustomerByPhone(draft.phone) : null;
  const open = c ? await openLeadForCustomer(c.id) : null;
  const item = draft.item ? await getItem(draft.item.slice(3).toLowerCase()) : null;
  return {
    ok: true,
    data: {
      draft,
      customer: c ? { id: c.id, name: c.name, phone: c.phone, email: c.email } : undefined,
      openLead: open?.id,
      itemId: item?.id,
    },
  };
}

/** Book the fitting straight from the inquiry page. */
export async function setFittingAction(id: string, date: string, time: string): Promise<Result> {
  await requireAdmin();
  if (!isDate(date)) return { ok: false, error: "בחרי תאריך" };
  if (!isTime(time)) return { ok: false, error: "בחרי שעה" };
  const lead = await getLead(id);
  if (!lead) return { ok: false, error: "הפנייה לא נמצאה" };
  if (lead.status === "won" || lead.status === "lost") return { ok: false, error: "הפנייה כבר סגורה" };
  await setLeadFitting(id, `${date}T${time}`);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** She can't make it: the fitting is cancelled, the inquiry stays open (book again, or close it). */
export async function cancelFittingAction(id: string): Promise<Result> {
  await requireAdmin();
  const lead = await getLead(id);
  if (!lead || lead.status !== "fitting") return { ok: false, error: "אין מדידה לבטל" };
  await cancelLeadFitting(id);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function removeSubscriberAction(email: string): Promise<Result> {
  await requireAdmin();
  await removeSubscriber(email);
  revalidatePath("/admin/subscribers");
  return { ok: true };
}

export async function setLeadStatusAction(id: string, status: "lost" | "open"): Promise<Result> {
  await requireAdmin();
  const lead = await getLead(id);
  if (!lead) return { ok: false, error: "הפנייה לא נמצאה" };
  if (lead.status === "won") return { ok: false, error: "הפנייה כבר הפכה להשכרה" };
  await setLeadStatus(id, status === "lost" ? "lost" : lead.fitting_at ? "fitting" : "new");
  revalidatePath("/admin", "layout");
  return { ok: true };
}

const STATUSES: RentalStatus[] = ["request", "confirmed", "picked_up", "returned", "cancelled"];
const PAYMENTS: PaymentStatus[] = ["unpaid", "requested", "paid"];

export async function updateRentalAction(
  id: string,
  patch: { status?: RentalStatus; payment_status?: PaymentStatus; paid?: number; deposit_held?: boolean; notes?: string; total?: number },
): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  const p: Parameters<typeof updateRental>[1] = {};
  if (patch.status && STATUSES.includes(patch.status)) {
    // Confirming a website request: make sure nothing else took those dates meanwhile.
    // …and the same when undoing a cancel / return, since those dates were freed for others.
    const reopening = (r.status === "cancelled" || r.status === "returned") && patch.status !== "cancelled" && patch.status !== "returned";
    if ((r.status === "request" && patch.status === "confirmed") || reopening) {
      const c = await conflicts(r.lines.map((l) => l.item_id), r.pickup_date, r.return_date, r.id);
      if (c.length) return { ok: false, error: `אי אפשר — בינתיים נקבעה השכרה #${c[0].number} על אותם פריטים ותאריכים` };
    }
    if (patch.status === "cancelled" && r.status !== "cancelled") p.prev_status = r.status;
    p.status = patch.status;
  }
  if (patch.payment_status && PAYMENTS.includes(patch.payment_status)) p.payment_status = patch.payment_status;
  if (typeof patch.paid === "number") p.paid = Math.max(0, Math.round(patch.paid));
  if (typeof patch.total === "number") p.total = Math.max(0, Math.round(patch.total));
  if (typeof patch.deposit_held === "boolean") p.deposit_held = patch.deposit_held ? 1 : 0;
  if (typeof patch.notes === "string") p.notes = patch.notes.slice(0, 2000);
  await updateRental(id, p);
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ───────────── Settings ───────────── */
export async function saveSettingsAction(fd: FormData): Promise<Result> {
  await requireAdmin();
  for (const k of SETTING_KEYS) {
    const v = fd.get(k);
    if (v === null) continue;
    let s = str(v, 1000);
    if (k === "payment_link" && s && !/^https:\/\//.test(s)) return { ok: false, error: "קישור התשלום צריך להתחיל ב-https://" };
    if (k === "samples_on") s = s === "1" ? "1" : "0";
    if (k === "fitting_days") s = s.split(",").filter((d) => /^[0-6]$/.test(d)).join(",");
    if (k === "fitting_hours" && s && !validHours(s)) return { ok: false, error: "שעות המדידה צריכות להיות בצורה 10:00-14:00, 17:00-20:00" };
    if (k === "fitting_slot") s = String(Math.min(180, Math.max(15, Math.round(Number(s) || 60))));
    if ((k === "hero_image" || k === "hero_image_mobile") && s && !/^\/media\/p\/[a-z0-9]+$/.test(s)) return { ok: false, error: "תמונת השער לא נשמרה כמו שצריך. נסי להעלות שוב." };
    await setSetting(k as SettingKey, s);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function changePasswordAction(fd: FormData): Promise<Result> {
  await requireAdmin();
  const next = str(fd.get("next"), 200);
  if (next !== str(fd.get("confirm"), 200)) return { ok: false, error: "הסיסמאות החדשות לא זהות" };
  return changePassword(str(fd.get("current"), 200), next);
}

/* ───────────── OpenAI key ───────────── */
export async function saveOpenAIKeyAction(fd: FormData): Promise<Result> {
  await requireAdmin();
  const key = str(fd.get("openai_key"), 300).replace(/\s+/g, "");
  if (fd.get("clear") === "1") { await setSecretSetting("openai_key", ""); return { ok: true }; }
  if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(key)) return { ok: false, error: "המפתח צריך להתחיל ב-sk- (מ-platform.openai.com → API keys)" };
  await setSecretSetting("openai_key", key);
  revalidatePath("/admin/settings");
  return { ok: true };
}

/* ───────────── Meta (Instagram + Facebook) ───────────── */
export async function saveMetaAction(fd: FormData): Promise<Result<{ pageName: string; igUser: string }>> {
  await requireAdmin();
  if (fd.get("clear") === "1") {
    await Promise.all([setSecretSetting("meta_token", ""), setSecretSetting("meta_page_id", ""), setSecretSetting("meta_ig_id", "")]);
    revalidatePath("/admin/settings");
    return { ok: true, data: { pageName: "", igUser: "" } };
  }
  const pageId = str(fd.get("page_id"), 40).replace(/\D/g, "");
  const newToken = str(fd.get("token"), 1000).replace(/\s+/g, "");
  const token = newToken || (await getInternal("meta_token"));
  if (!pageId) return { ok: false, error: "חסר מזהה עמוד הפייסבוק (Page ID)" };
  if (!token) return { ok: false, error: "חסר טוקן גישה" };
  try {
    const c = await checkMeta(token, pageId);
    await Promise.all([setSecretSetting("meta_token", token), setSecretSetting("meta_page_id", pageId), setSecretSetting("meta_ig_id", c.igId)]);
    revalidatePath("/admin/settings");
    return { ok: true, data: { pageName: c.pageName, igUser: c.igUser } };
  } catch (e) {
    return { ok: false, error: e instanceof SocialError ? e.message : "הבדיקה מול Meta נכשלה. נסי שוב." };
  }
}
