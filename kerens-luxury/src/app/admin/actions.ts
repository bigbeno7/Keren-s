"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseInquiry, type InquiryDraft } from "@/lib/inquiry";
import { validHours, parseRules, shiftAt, isBlocked, toMin } from "@/lib/slots";
import { formatFitting, nowIL, fittingMessage, rescheduleMessage, cancelMessage, closedDayMessage } from "@/lib/fitting";
import { addDays, formatDate, todayIL } from "@/lib/rental";
import { brand } from "@/config/brand";
import { requireAdmin, signIn, signOut, changePassword } from "@/server/auth";
import { checkMeta, SocialError } from "@/server/social";
import { sendAlert } from "@/server/alerts";
import {
  saveItem, setItemSet, setRemovedImages, setRealImages, rentalsForItem, getItem, saveCustomer, conflicts, setSetting, getSettings, normPhone, ensureLeadToken,
  findCustomerByPhone, otherCustomerWithPhone, customerHistory, mergeCustomers, deleteCustomer, setSecretSetting, getInternal, saveLead, getLead, getCustomer, openLeadForCustomer, addSubscriber, removeSubscriber, isEmail,
  patchLead, appendLeadNote, fittingsOverlapping, addFittingBlock, removeFittingBlock, listFittingBlocks, fittingsOn, getRentalByRef, setItemVideo, cleanVideo,
  type LeadStatus, type ItemInput, type CustomerInput, type SettingKey, SETTING_KEYS, type LeadFull,
} from "@/server/repo";

/**
 * `confirm`: the action stopped to ask ("לקבוע בכל זאת?") — call again with force.
 * `dup`: an existing record the error points to (customer / open inquiry).
 */
export type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string; confirm?: boolean; dup?: { id: string; name: string; phone?: string } };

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
  // Photos taken off the item are never deleted (originals are kept): they move to "removed",
  // where Keren can bring them back. Those she removed before the first save count too.
  const before = id ? await getItem(id) : null;
  if (id && !before) return { ok: false, error: "הפריט לא נמצא" };
  const kept = new Set([...v.images, ...v.info_images]);
  const removed = [...new Set([...paths("removed_images"), ...(before?.removed_images ?? []), ...(before?.images ?? []), ...(before?.info_images ?? [])])].filter((p) => !kept.has(p));
  // Archiving / unpublishing a piece that is booked: it would drop out of the rental form and the site.
  if (before && v.status !== before.status && v.status !== "published") {
    const active = (await rentalsForItem(before.id)).filter((r) => r.status === "picked_up" || (["request", "confirmed"].includes(r.status) && r.return_date >= todayIL()));
    if (active.length && fd.get("force") !== "1") {
      const r = active[0];
      return { ok: false, confirm: true, error: `לפריט יש ${active.length === 1 ? "השכרה פעילה" : `${active.length} השכרות פעילות`}: #${r.number}, ${formatDate(r.pickup_date)}–${formatDate(r.return_date)}. ההשכרה נשארת, אבל הפריט ${v.status === "archived" ? "יעבור לארכיון ו" : ""}לא יופיע באתר.` };
    }
  }
  const nid = await saveItem(id, v);
  await setRemovedImages(nid, removed);
  if (fd.get("real_images") !== null) await setRealImages(nid, paths("real_images").filter((p) => v.images.includes(p)));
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
  // A first WhatsApp message often has no name yet: the phone stands in until she tells it.
  if (!v.name && normPhone(v.phone).length >= 9) v.name = phoneName(v.phone);
  if (!v.name) return { ok: false, error: "חסר שם או טלפון" };
  if (v.phone) {
    // New card or an edit: one phone, one customer (pasted messages and site requests find her by it).
    const dup = id ? await otherCustomerWithPhone(v.phone, id) : await findCustomerByPhone(v.phone);
    if (dup) return { ok: false, error: `כבר קיימת לקוחה עם הטלפון הזה: ${dup.name}`, dup: { id: dup.id, name: dup.name, phone: dup.phone } };
  }
  if (v.email && !isEmail(v.email.trim())) return { ok: false, error: "כתובת האימייל לא תקינה" };
  const nid = await saveCustomer(id, v);
  // Only with her explicit yes (Keren ticks it after asking).
  if (fd.get("consent") === "1" && v.email) await addSubscriber({ email: v.email, name: v.name, phone: v.phone, customer_id: nid, source: "נוספה באדמין" });
  revalidatePath("/admin", "layout");
  return { ok: true, data: nid };
}

/** Two cards of the same woman: `dropId`'s history moves to `keepId`, then `dropId` is deleted. */
export async function mergeCustomersAction(keepId: string, dropId: string): Promise<Result<string>> {
  await requireAdmin();
  if (!(await mergeCustomers(keepId, dropId))) return { ok: false, error: "לא נמצאו שתי לקוחות שונות לאיחוד" };
  revalidatePath("/admin", "layout");
  return { ok: true, data: keepId };
}
export async function deleteCustomerAction(id: string): Promise<Result> {
  await requireAdmin();
  const h = await customerHistory(id);
  if (h.rentals || h.leads || h.credits) return { ok: false, error: "יש לה היסטוריה (השכרות, פניות או זיכוי), ולכן לא מוחקים. אם זה כרטיס כפול — איחוד עם הכרטיס השני." };
  await deleteCustomer(id);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/* ───────────── Rentals ───────────── */
export async function checkConflictsAction(itemIds: string[], pickup: string, ret: string, exceptRental?: string) {
  await requireAdmin();
  if (!isDate(pickup) || !isDate(ret)) return [];
  return conflicts(itemIds, pickup, ret, exceptRental);
}

/* ───────────── Leads (inquiries + fittings) ───────────── */
const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
/** "0501234567" → "050-1234567": the name of a customer known only by her number. */
const phoneName = (p: string) => { const d = normPhone(p); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3)}` : d; };
const linkFor = async (leadId: string) => `${brand.siteUrl}/i/${await ensureLeadToken(leadId)}`;
const firstName = (l: Pick<LeadFull, "customer" | "contact_name">) => (l.contact_name || l.customer?.name || "").split(" ")[0];

/**
 * Another booked fitting overlapping `at` (Keren's own bookings may be off the grid, e.g. 10:30),
 * or a closed day / hours. Returns a Hebrew warning, or "".
 */
async function fittingClash(at: string, exceptLead: string) {
  const settings = await getSettings();
  const { slot } = parseRules(settings);
  const other = await fittingsOverlapping(shiftAt(at, -slot), shiftAt(at, slot), exceptLead);
  if (other.length) return `ב${formatFitting(other[0].fitting_at)} כבר קבועה מדידה ל${other[0].name || "לקוחה אחרת"}.`;
  const blocks = await listFittingBlocks(at.slice(0, 10), at.slice(0, 10));
  if (isBlocked(at, slot, blocks)) return `סימנת את ${formatDate(at.slice(0, 10))} כסגור למדידות${blocks[0]?.note ? ` (${blocks[0].note})` : ""}.`;
  return "";
}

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
  // One open inquiry per customer: a second one means two links, two fittings, two replies.
  if (!id && fd.get("allow_second") !== "1") {
    const open = await openLeadForCustomer(customer_id);
    if (open) return { ok: false, error: `יש לה כבר פנייה פתוחה (מ-${formatDate(open.created_at.slice(0, 10))}).`, dup: { id: open.id, name: open.customer?.name ?? "" } };
  }
  // A booked time makes it a fitting; clearing the time puts it back in contact. Closed leads stay closed.
  let status: LeadStatus = before?.status ?? "new";
  if (status === "new" || status === "fitting") status = fitting_at ? "fitting" : "new";
  const timeChanged = !!fitting_at && fitting_at !== (before?.status === "fitting" ? before.fitting_at : "");
  if (timeChanged && status === "fitting" && fd.get("force") !== "1") {
    const clash = await fittingClash(fitting_at, id ?? "");
    if (clash) return { ok: false, error: `${clash} לקבוע בכל זאת?`, confirm: true };
  }
  const nid = await saveLead(id, {
    customer_id, event_date, fitting_at, items, status,
    wanted: str(fd.get("wanted"), 1000),
    source: str(fd.get("source"), 40),
    notes: str(fd.get("notes"), 2000),
  });
  if (timeChanged && status === "fitting") await kerenMoved(nid, before?.status === "fitting" ? before.fitting_at : "", fitting_at);
  revalidatePath("/admin", "layout");
  return { ok: true, data: nid };
}

/** Records Keren's change of the fitting and the WhatsApp text that tells the customer. */
async function kerenMoved(id: string, oldAt: string, newAt: string) {
  const l = await getLead(id);
  if (!l) return;
  const first = firstName(l);
  const link = await linkFor(id);
  const event = oldAt ? `קרן העבירה את המדידה מ${formatFitting(oldAt)} ל${formatFitting(newAt)}` : `קרן קבעה מדידה ל${formatFitting(newAt)}`;
  await patchLead(id, {
    keren_event: event, keren_event_at: new Date().toISOString(),
    keren_event_msg: oldAt ? rescheduleMessage(first, oldAt, newAt, link) : fittingMessage(first, newAt),
    reminded_at: "", outcome: "",
  });
  await appendLeadNote(id, event);
}

/** A whole inquiry in one tap: just her phone (her name comes later, from her link or the site form). */
export async function quickLeadAction(phoneRaw: string, sourceRaw: string): Promise<Result<string>> {
  await requireAdmin();
  const phone = normPhone(String(phoneRaw ?? ""));
  if (!/^0\d{8,9}$/.test(phone)) return { ok: false, error: "מספר הטלפון לא תקין" };
  const source = str(sourceRaw, 40) || "וואטסאפ";
  const existing = await findCustomerByPhone(phone);
  if (existing) {
    const open = await openLeadForCustomer(existing.id);
    if (open) return { ok: false, error: `${existing.name} כבר רשומה, ויש לה פנייה פתוחה.`, dup: { id: open.id, name: existing.name } };
  }
  const customerId = existing?.id ?? (await saveCustomer(null, { name: phoneName(phone), phone, email: "", notes: "" }));
  const nid = await saveLead(null, {
    customer_id: customerId, status: "new", source, event_date: "", wanted: "", fitting_at: "", items: [], notes: "",
  });
  revalidatePath("/admin", "layout");
  return { ok: true, data: nid };
}

/** Pasted WhatsApp text → inquiry fields; finds the inquiry/customer if they are already in the system. */
export async function parseInquiryAction(text: string): Promise<Result<{
  existingLead?: string;
  existingRental?: string;
  customer?: { id: string; name: string; phone: string; email: string };
  openLead?: string;
  itemId?: string;
  draft: InquiryDraft;
}>> {
  await requireAdmin();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
  const draft = parseInquiry(String(text ?? ""), today);
  if (draft.ref && (await getLead(draft.ref))) return { ok: true, data: { existingLead: draft.ref, draft } };
  // The website bag's message ("מס׳ בקשה: …") → the rental request it saved.
  if (draft.requestRef) {
    const r = await getRentalByRef(draft.requestRef);
    if (r) return { ok: true, data: { existingRental: r.id, draft } };
  }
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

/** Book (or move) the fitting straight from the inquiry page. Warns on a clash; `force` books anyway. */
export async function setFittingAction(id: string, date: string, time: string, force = false): Promise<Result> {
  await requireAdmin();
  if (!isDate(date)) return { ok: false, error: "בחרי תאריך" };
  if (!isTime(time)) return { ok: false, error: "בחרי שעה" };
  const lead = await getLead(id);
  if (!lead) return { ok: false, error: "הפנייה לא נמצאה" };
  if (lead.status === "won" || lead.status === "lost") return { ok: false, error: "הפנייה כבר סגורה" };
  const at = `${date}T${time}`;
  const oldAt = lead.status === "fitting" ? lead.fitting_at : "";
  if (at === oldAt) return { ok: true };
  if (!force) {
    const clash = await fittingClash(at, id);
    if (clash) return { ok: false, error: `${clash} לקבוע בכל זאת?`, confirm: true };
  }
  await patchLead(id, { fitting_at: at, status: "fitting", follow_up_at: "" });
  await kerenMoved(id, oldAt, at);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** She can't make it: the fitting is cancelled, the inquiry stays open (book again, or close it). */
export async function cancelFittingAction(id: string): Promise<Result> {
  await requireAdmin();
  const lead = await getLead(id);
  if (!lead || lead.status !== "fitting") return { ok: false, error: "אין מדידה לבטל" };
  const event = `קרן ביטלה את המדידה של ${formatFitting(lead.fitting_at)}`;
  await patchLead(id, {
    fitting_at: "", status: "new", reminded_at: "",
    keren_event: event, keren_event_at: new Date().toISOString(), keren_event_msg: cancelMessage(firstName(lead)),
  });
  await appendLeadNote(id, event);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** A WhatsApp message to the customer was opened: reminder / link / the update about Keren's change. */
export async function markLeadMessageAction(id: string, what: "reminder" | "link" | "update" | "followup"): Promise<Result> {
  await requireAdmin();
  const lead = await getLead(id);
  if (!lead) return { ok: false, error: "הפנייה לא נמצאה" };
  const t = new Date().toISOString();
  if (what === "reminder") await patchLead(id, { reminded_at: t });
  else if (what === "link") await patchLead(id, { link_sent_at: t, notified_at: t });
  else if (what === "update") await patchLead(id, { notified_at: t });
  else {
    // Follow-up sent: ask again in 3 days if still nothing.
    await patchLead(id, { link_sent_at: t, follow_up_at: addDays(todayIL(), 3) });
    await appendLeadNote(id, "נשלחה הודעת המשך");
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/**
 * How the fitting went.
 *  rented → on to a new rental (the rental closes the inquiry as won)
 *  thinking → back in contact, with a day to get back to her
 *  not_relevant → closed, with the reason
 *  no_show → back in contact, fitting cleared (the message offers a new time)
 */
export async function fittingOutcomeAction(id: string, outcome: "rented" | "thinking" | "not_relevant" | "no_show", opts: { followUp?: string; reason?: string } = {}): Promise<Result> {
  await requireAdmin();
  const l = await getLead(id);
  if (!l) return { ok: false, error: "הפנייה לא נמצאה" };
  if (l.status === "won") return { ok: false, error: "הפנייה כבר הפכה להשכרה" };
  const when = l.fitting_at ? formatFitting(l.fitting_at) : "";
  if (outcome === "rented") {
    await patchLead(id, { outcome: "came" });
    redirect(`/admin/rentals/new?lead=${id}`);
  }
  if (outcome === "thinking") {
    const fu = isDate(String(opts.followUp ?? "")) ? String(opts.followUp) : addDays(todayIL(), 3);
    await patchLead(id, { status: "new", outcome: l.fitting_at ? "came" : l.outcome, follow_up_at: fu });
    await appendLeadNote(id, `${when ? `הגיעה למדידה (${when}), ` : ""}חושבת · לחזור אליה ב${formatDate(fu)}`);
  } else if (outcome === "not_relevant") {
    const reason = str(opts.reason ?? "", 120) || "אחר";
    await patchLead(id, { status: "lost", outcome: l.status === "fitting" && l.fitting_at < nowIL() ? "came" : l.outcome, lost_reason: reason, follow_up_at: "" });
    await appendLeadNote(id, `נסגרה כלא רלוונטית: ${reason}`);
  } else if (outcome === "no_show") {
    await patchLead(id, { status: "new", outcome: "no_show", fitting_at: "", reminded_at: "", follow_up_at: addDays(todayIL(), 1) });
    await appendLeadNote(id, `לא הגיעה למדידה${when ? ` (${when})` : ""}`);
  } else return { ok: false, error: "בחרי מה הוחלט" };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Get back to her on a day (or clear it). */
export async function setFollowUpAction(id: string, date: string): Promise<Result> {
  await requireAdmin();
  if (date && !isDate(date)) return { ok: false, error: "תאריך לא תקין" };
  await patchLead(id, { follow_up_at: date });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Same customer, two open inquiries: keep `intoId`, move the details over, close this one as a duplicate. */
export async function mergeLeadAction(id: string, intoId: string): Promise<Result<string>> {
  await requireAdmin();
  const [a, b] = await Promise.all([getLead(id), getLead(intoId)]);
  if (!a || !b || a.id === b.id) return { ok: false, error: "הפנייה לא נמצאה" };
  if (a.customer_id !== b.customer_id) return { ok: false, error: "אפשר למזג רק פניות של אותה לקוחה" };
  if (b.status !== "new" && b.status !== "fitting") return { ok: false, error: "הפנייה שאליה ממזגים כבר סגורה" };
  const moveFitting = a.status === "fitting" && b.status !== "fitting";
  await patchLead(b.id, {
    event_date: b.event_date || a.event_date,
    wanted: [b.wanted, a.wanted].filter((x, i, all) => x && all.indexOf(x) === i).join(" · ").slice(0, 1000),
    items: [...new Set([...b.items, ...a.items])].slice(0, 12),
    notes: [b.notes, a.notes && `מפנייה כפולה: ${a.notes}`].filter(Boolean).join("\n").slice(0, 4000),
    ...(moveFitting ? { fitting_at: a.fitting_at, status: "fitting" as const } : {}),
  });
  await patchLead(a.id, { status: "lost", lost_reason: "כפילות", fitting_at: moveFitting ? "" : a.fitting_at, follow_up_at: "" });
  await appendLeadNote(a.id, "מוזגה לפנייה אחרת (כפילות)");
  revalidatePath("/admin", "layout");
  return { ok: true, data: b.id };
}

/* ───────────── Closed days / hours for fittings ───────────── */
export interface AffectedFitting { leadId: string; name: string; at: string; wa: string }
/** Fittings already booked on a closed day/hours, with a ready WhatsApp text to offer another time. */
async function affectedBy(date: string, start: string, end: string): Promise<AffectedFitting[]> {
  const { slot } = parseRules(await getSettings());
  const on = await fittingsOn(date);
  const now = nowIL();
  const hit = on.filter((l) => l.fitting_at > now && isBlocked(l.fitting_at, slot, [{ date, start, end }]));
  return Promise.all(hit.map(async (l) => ({
    leadId: l.id, name: l.customer?.name ?? "", at: l.fitting_at,
    wa: l.customer?.phone ? waLink(l.customer.phone, closedDayMessage(firstName(l), l.fitting_at, await linkFor(l.id))) : "",
  })));
}
const waLink = (phone: string, text: string) => {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) d = "972" + d.slice(1);
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : "";
};

export async function addFittingBlockAction(v: { date: string; start?: string; end?: string; note?: string }): Promise<Result<AffectedFitting[]>> {
  await requireAdmin();
  const date = str(v.date, 10);
  const start = str(v.start ?? "", 5);
  const end = str(v.end ?? "", 5);
  if (!isDate(date)) return { ok: false, error: "בחרי תאריך" };
  if (date < todayIL()) return { ok: false, error: "התאריך כבר עבר" };
  if ((start || end) && !(isTime(start) && isTime(end) && toMin(start) < toMin(end))) return { ok: false, error: "שעות לא תקינות (משעה… עד שעה…), או השאירי ריק לכל היום" };
  await addFittingBlock({ date, start, end, note: str(v.note ?? "", 120) });
  revalidatePath("/", "layout");
  return { ok: true, data: await affectedBy(date, start, end) };
}
export async function removeFittingBlockAction(id: string): Promise<Result> {
  await requireAdmin();
  await removeFittingBlock(str(id, 20));
  revalidatePath("/", "layout");
  return { ok: true };
}
/** Fittings booked on a closed day (shown under the list of closed days). */
export async function fittingsOnBlockAction(date: string, start: string, end: string): Promise<AffectedFitting[]> {
  await requireAdmin();
  return isDate(date) ? affectedBy(date, start, end) : [];
}

export async function removeSubscriberAction(email: string): Promise<Result> {
  await requireAdmin();
  await removeSubscriber(email);
  revalidatePath("/admin/subscribers");
  return { ok: true };
}

export async function setLeadStatusAction(id: string, status: "lost" | "open", reason = ""): Promise<Result> {
  await requireAdmin();
  const lead = await getLead(id);
  if (!lead) return { ok: false, error: "הפנייה לא נמצאה" };
  if (lead.status === "won") return { ok: false, error: "הפנייה כבר הפכה להשכרה" };
  if (status === "lost") {
    const why = str(reason, 120);
    await patchLead(id, { status: "lost", lost_reason: why, follow_up_at: "" });
    await appendLeadNote(id, `נסגרה כלא רלוונטית${why ? `: ${why}` : ""}`);
  } else {
    // Reopened: a fitting that already passed is not booked any more.
    const keep = !!lead.fitting_at && lead.fitting_at > nowIL();
    await patchLead(id, { status: keep ? "fitting" : "new", fitting_at: keep ? lead.fitting_at : "", lost_reason: "" });
  }
  revalidatePath("/admin", "layout");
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
    if (k === "fitting_change_hours") s = String(Math.min(48, Math.max(0, Math.round(Number(s.replace(/[^\d]/g, "")) || 0))));
    if (k === "advance_amount") {
      s = s.replace(/\s+/g, "");
      if (s && !/^(\d{1,6}|\d{1,3}%)$/.test(s)) return { ok: false, error: "מקדמה: סכום (למשל 500) או אחוז (למשל 30%)" };
    }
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

/* ───────────── Alerts ───────────── */
export async function saveAlertEmailAction(fd: FormData): Promise<Result> {
  await requireAdmin();
  const email = str(fd.get("alert_email"), 120).toLowerCase();
  if (email && !isEmail(email)) return { ok: false, error: "כתובת האימייל לא תקינה" };
  await setSecretSetting("alert_email", email);
  revalidatePath("/admin/settings");
  return { ok: true };
}
export async function testAlertAction(): Promise<Result> {
  await requireAdmin();
  return sendAlert("test");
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

/* ───────────── Item video ───────────── */
/** Attach (or with null, take off) the item's video. A new video is always a preview until Keren publishes it. */
export async function setItemVideoAction(id: string, video: unknown): Promise<Result> {
  await requireAdmin();
  const item = await getItem(id);
  if (!item) return { ok: false, error: "הפריט לא נמצא" };
  const v = video === null ? null : cleanVideo(video);
  if (video !== null && !v) return { ok: false, error: "הסרטון לא תקין" };
  await setItemVideo(id, v ? { ...v, published: false } : null);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Show the video on the site (or hide it back to preview). */
export async function publishItemVideoAction(id: string, published: boolean): Promise<Result> {
  await requireAdmin();
  const item = await getItem(id);
  if (!item?.video) return { ok: false, error: "לפריט אין סרטון" };
  await setItemVideo(id, { ...item.video, published });
  revalidatePath("/", "layout");
  return { ok: true };
}
