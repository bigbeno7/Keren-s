import "server-only";
import { normPhone } from "@/lib/search";
import { all, first, run, now, newId, db } from "./db";
import { FITTING_DEFAULTS } from "@/lib/slots";
import { contractFingerprint, snapshotFingerprint, type ContractState } from "@/lib/contract";

/* ───────────── Types ───────────── */
export type ItemStatus = "draft" | "published" | "archived";
export interface Item {
  id: string;
  title: string;
  designer: string;
  category: string;
  size: string;
  color: string;
  rental_price: number;
  value: number;
  condition: string;
  description: string;
  images: string[];
  /** Reference photos (labels, care tags, close-ups) — read by the AI, never shown on the site */
  info_images: string[];
  /** Photos taken off the item (newest first). Kept in storage so Keren can bring them back. */
  removed_images: string[];
  /** Which of `images` are real photos of the piece, as marked by Keren (the others are illustrations). */
  real_images: string[];
  /** Pieces that make one outfit (suit: jacket + skirt…) share a set_id; each piece still rents on its own. */
  set_id: string;
  /** A short video of the piece (stored in parts, see server/media.ts), with a still frame as poster. */
  video: ItemVideo | null;
  /** Media Connect: house model chosen for the next photos / video of the piece ('' = none). */
  house_model?: string;
  status: ItemStatus;
  created_at: string;
  updated_at: string;
}
/** A video of the piece. `published` false = preview only (admin), not shown on the site yet. */
export interface ItemVideo { src: string; poster: string; w: number; h: number; published: boolean; source?: string }
type ItemRow = Omit<Item, "images" | "info_images" | "removed_images" | "real_images" | "set_id" | "video"> & { images: string; real_images?: string; info_images?: string; removed_images?: string; set_id?: string; video?: string };
/** Only our own stored files; numbers clamped. Anything else → null. */
export function cleanVideo(x: unknown): ItemVideo | null {
  const v = x as Partial<ItemVideo> | null;
  if (!v || typeof v.src !== "string" || !/^\/media\/v\/[a-z0-9]+$/.test(v.src)) return null;
  const n = (k: unknown) => Math.max(0, Math.min(8000, Math.round(Number(k) || 0)));
  return {
    src: v.src,
    poster: typeof v.poster === "string" && /^\/media\/p\/[a-z0-9]+$/.test(v.poster) ? v.poster : "",
    w: n(v.w),
    h: n(v.h),
    published: v.published === true,
    ...(typeof v.source === "string" && v.source ? { source: v.source.slice(0, 300) } : {}),
  };
}
function parseVideo(raw?: string): ItemVideo | null {
  try {
    return cleanVideo(raw ? JSON.parse(raw) : null);
  } catch { return null; }
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  created_at: string;
  /** How she wants her contract: whatsapp | sms | email ('' = not asked yet). */
  contract_via?: string;
}

export type RentalStatus = "request" | "confirmed" | "picked_up" | "returned" | "cancelled";
/** partial = some money came in, not all of it */
export type PaymentStatus = "unpaid" | "requested" | "partial" | "paid";
export interface Rental {
  id: string;
  number: number;
  customer_id: string;
  event_date: string;
  pickup_date: string;
  return_date: string;
  status: RentalStatus;
  payment_status: PaymentStatus;
  total: number;
  paid: number;
  deposit_held: number;
  /** Status before it was cancelled — lets Keren restore it */
  prev_status?: string;
  source: string;
  notes: string;
  created_at: string;
  updated_at: string;
  /* How the total was built (0 on rentals made before this was recorded). */
  extra_days: number;
  extra_day_fee: number;
  set_discount: number;
  /** Manual change to the price: negative = discount, positive = extra charge */
  adjustment: number;
  adjustment_note: string;
  /** Security hold amount; -1 = not set (then it is the total, per the draft terms) */
  deposit_amount: number;
  /** Store credit used to pay for this rental */
  credit_used: number;
  picked_up_at: string;
  returned_at: string;
  hold_method: string;
  hold_released_at: string;
  /** Part of the hold Keren took for charges */
  hold_captured: number;
  /** Paper contract signed in the showroom */
  contract_signed_at: string;
  cancelled_at: string;
  cancelled_by: string;
  cancel_reason: string;
  cancel_outcome: string;
  refund_amount: number;
  /** Site requests: id made in the customer's browser (in her WhatsApp message as "מס׳ בקשה") */
  ref: string;
}
export interface RentalLine {
  rental_id: string;
  item_id: string;
  /** What she pays for this piece (after the set discount) */
  price: number;
  /** The piece's own price at booking (0 on old rentals) */
  list_price: number;
  condition_out: string;
  notes_out: string;
  condition_in: string;
  notes_in: string;
}
/** The hold amount: the one Keren set, or the rental total (draft terms: "בגובה סכום ההשכרה"). */
export const depositOf = (r: Pick<Rental, "deposit_amount" | "total">) => (r.deposit_amount >= 0 ? r.deposit_amount : r.total);
export interface RentalFull extends Rental {
  customer: Customer | null;
  lines: (RentalLine & { item: Item | null })[];
  /** Sum of live extra charges (zipper, damage…) */
  charges: number;
  /** The latest contract and whether it still matches the rental */
  contract: { state: ContractState; token: string; signed_at: string; signed_name: string; created_at: string };
}

/** Fingerprint of the rental as it is now — compared with the one frozen in its contract. */
export function rentalFingerprint(r: Rental, lines: RentalLine[]) {
  return contractFingerprint({
    event_date: r.event_date, pickup_date: r.pickup_date, return_date: r.return_date,
    lines: lines.map((l) => ({ item_id: l.item_id, title: "", size: "", list_price: l.list_price, price: l.price, condition_out: l.condition_out, notes_out: l.notes_out })),
    set_discount: r.set_discount, extra_days: r.extra_days, extra_day_fee: r.extra_day_fee,
    adjustment: r.adjustment, adjustment_note: r.adjustment_note, total: r.total, credit_used: r.credit_used, deposit: depositOf(r),
  });
}

const toItem = (r: ItemRow): Item => ({ ...r, set_id: r.set_id ?? "", video: parseVideo(r.video), images: safeJSON(r.images), info_images: safeJSON(r.info_images ?? "[]"), removed_images: safeJSON(r.removed_images ?? "[]"), real_images: safeJSON(r.real_images ?? "[]") });
function safeJSON(s: string): string[] {
  try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; }
}

/* ───────────── Items ───────────── */
export async function listItems(status?: ItemStatus) {
  const rows = status
    ? await all<ItemRow>("SELECT * FROM items WHERE status = ? ORDER BY created_at DESC", status)
    : await all<ItemRow>("SELECT * FROM items WHERE status != 'archived' ORDER BY created_at DESC");
  return rows.map(toItem);
}
export async function listAllItems() {
  return (await all<ItemRow>("SELECT * FROM items ORDER BY created_at DESC")).map(toItem);
}
export async function getItem(id: string) {
  const r = await first<ItemRow>("SELECT * FROM items WHERE id = ?", id);
  return r ? toItem(r) : null;
}
export type ItemInput = Omit<Item, "id" | "created_at" | "updated_at" | "set_id" | "removed_images" | "real_images" | "video" | "house_model">;
/** The item's video (its own action: saved at once, not with the item form). Old video files stay in storage. */
export async function setItemVideo(id: string, v: ItemVideo | null) {
  await run("UPDATE items SET video = ?, updated_at = ? WHERE id = ?", v ? JSON.stringify(v) : "", now(), id);
}

/** Make `id` + `members` one set (empty `members` → take `id` out of its set). Sets left with one piece dissolve. */
/** Full-outfit price of each set (0 / missing = no special price). */
export async function setPrices(): Promise<Record<string, number>> {
  const rows = await all<{ id: string; price: number }>("SELECT id, price FROM item_sets");
  return Object.fromEntries(rows.map((r) => [r.id, r.price]));
}

export async function setItemSet(id: string, members: string[], price = 0) {
  const ids = [...new Set(members.filter((m) => m !== id))];
  const me = await getItem(id);
  if (!me) return;
  if (!ids.length) {
    if (me.set_id) await run("UPDATE items SET set_id = '' WHERE id = ?", id);
  } else {
    const others = (await Promise.all(ids.map(getItem))).filter(Boolean) as Item[];
    const sid = me.set_id || others.find((o) => o.set_id)?.set_id || `s${newId(8)}`;
    const all = [id, ...others.map((o) => o.id)];
    await run(`UPDATE items SET set_id = '' WHERE set_id = ? AND id NOT IN (${all.map(() => "?").join(",")})`, sid, ...all);
    await run(`UPDATE items SET set_id = ? WHERE id IN (${all.map(() => "?").join(",")})`, sid, ...all);
    await run("INSERT INTO item_sets (id, price) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET price = excluded.price", sid, Math.max(0, Math.round(price)));
  }
  await run("UPDATE items SET set_id = '' WHERE set_id != '' AND set_id IN (SELECT set_id FROM items WHERE set_id != '' GROUP BY set_id HAVING COUNT(*) = 1)");
}
/** Photos taken off an item: remembered (never deleted from storage) so they can be restored. */
export async function setRemovedImages(id: string, paths: string[]) {
  await run("UPDATE items SET removed_images = ? WHERE id = ?", JSON.stringify(paths.slice(0, 60)), id);
}
/** The photos Keren marked as real photos of the piece. */
export async function setRealImages(id: string, paths: string[]) {
  await run("UPDATE items SET real_images = ? WHERE id = ?", JSON.stringify(paths.slice(0, 60)), id);
}
export async function saveItem(id: string | null, v: ItemInput) {
  const t = now();
  if (id) {
    await run(
      `UPDATE items SET title=?, designer=?, category=?, size=?, color=?, rental_price=?, value=?, condition=?, description=?, images=?, info_images=?, status=?, updated_at=? WHERE id=?`,
      v.title, v.designer, v.category, v.size, v.color, v.rental_price, v.value, v.condition, v.description, JSON.stringify(v.images), JSON.stringify(v.info_images), v.status, t, id,
    );
    return id;
  }
  const nid = newId(8);
  await run(
    `INSERT INTO items (id, title, designer, category, size, color, rental_price, value, condition, description, images, info_images, status, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    nid, v.title, v.designer, v.category, v.size, v.color, v.rental_price, v.value, v.condition, v.description, JSON.stringify(v.images), JSON.stringify(v.info_images), v.status, t, t,
  );
  return nid;
}

/* ───────────── Customers ───────────── */
export { normPhone };
export async function listCustomers(q = "") {
  const like = `%${q.trim()}%`;
  return q.trim()
    ? all<Customer>("SELECT * FROM customers WHERE name LIKE ? OR phone LIKE ? ORDER BY name", like, `%${normPhone(q) || q}%`)
    : all<Customer>("SELECT * FROM customers ORDER BY created_at DESC");
}
export async function getCustomer(id: string) {
  return first<Customer>("SELECT * FROM customers WHERE id = ?", id);
}
export async function findCustomerByPhone(phone: string) {
  const p = normPhone(phone);
  return p ? first<Customer>("SELECT * FROM customers WHERE phone = ?", p) : null;
}
/** Another customer with this phone (editing must not create a second one). */
export async function otherCustomerWithPhone(phone: string, exceptId: string) {
  const p = normPhone(phone);
  return p ? first<Customer>("SELECT * FROM customers WHERE phone = ? AND id != ?", p, exceptId) : null;
}
/** What hangs on a customer card — a card with history is merged, never deleted. */
export async function customerHistory(id: string) {
  const r = await first<{ rentals: number; leads: number; credits: number }>(
    `SELECT (SELECT COUNT(*) FROM rentals WHERE customer_id = ?1) AS rentals,
            (SELECT COUNT(*) FROM leads WHERE customer_id = ?1) AS leads,
            (SELECT COUNT(*) FROM customer_credits WHERE customer_id = ?1) AS credits`, id,
  );
  return r ?? { rentals: 0, leads: 0, credits: 0 };
}
/**
 * Duplicate cards: everything of `dropId` (rentals, inquiries, credit, mailing list) moves to
 * `keepId`; missing phone / e-mail are taken over and the notes joined; then the duplicate goes.
 * One batch, so it happens entirely or not at all.
 */
export async function mergeCustomers(keepId: string, dropId: string) {
  const [keep, drop] = await Promise.all([getCustomer(keepId), getCustomer(dropId)]);
  if (!keep || !drop || keep.id === drop.id) return false;
  const notes = [keep.notes, drop.notes && `(מהכרטיס של ${drop.name}) ${drop.notes}`].filter(Boolean).join("\n").slice(0, 2000);
  const d = await db();
  await d.batch([
    d.prepare("UPDATE rentals SET customer_id = ? WHERE customer_id = ?").bind(keepId, dropId),
    d.prepare("UPDATE leads SET customer_id = ? WHERE customer_id = ?").bind(keepId, dropId),
    d.prepare("UPDATE customer_credits SET customer_id = ? WHERE customer_id = ?").bind(keepId, dropId),
    d.prepare("UPDATE subscribers SET customer_id = ? WHERE customer_id = ?").bind(keepId, dropId),
    d.prepare("UPDATE customers SET phone = ?, email = ?, notes = ? WHERE id = ?").bind(keep.phone || drop.phone, keep.email || drop.email, notes, keepId),
    d.prepare("DELETE FROM customers WHERE id = ?").bind(dropId),
  ]);
  return true;
}
/** Only a card with no history (a typo, a test). */
export async function deleteCustomer(id: string) {
  await run("UPDATE subscribers SET customer_id = '' WHERE customer_id = ?", id);
  await run("DELETE FROM customers WHERE id = ?", id);
}
export type CustomerInput = Pick<Customer, "name" | "phone" | "email" | "notes">;
export async function saveCustomer(id: string | null, v: CustomerInput) {
  const phone = normPhone(v.phone);
  if (id) {
    await run("UPDATE customers SET name=?, phone=?, email=?, notes=? WHERE id=?", v.name, phone, v.email, v.notes, id);
    return id;
  }
  const nid = newId(8);
  await run("INSERT INTO customers (id, name, phone, email, notes, created_at) VALUES (?,?,?,?,?,?)", nid, v.name, phone, v.email, v.notes, now());
  return nid;
}

/* ───────────── Rentals ───────────── */
async function hydrate(rows: Rental[]): Promise<RentalFull[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => "?").join(",");
  const lines = await all<RentalLine>(`SELECT * FROM rental_items WHERE rental_id IN (${ph})`, ...ids);
  const itemIds = [...new Set(lines.map((l) => l.item_id))];
  const items = itemIds.length
    ? (await all<ItemRow>(`SELECT * FROM items WHERE id IN (${itemIds.map(() => "?").join(",")})`, ...itemIds)).map(toItem)
    : [];
  const custIds = [...new Set(rows.map((r) => r.customer_id))];
  const [custs, charges, contracts] = await Promise.all([
    all<Customer>(`SELECT * FROM customers WHERE id IN (${custIds.map(() => "?").join(",")})`, ...custIds),
    all<{ rental_id: string; s: number }>(`SELECT rental_id, SUM(amount) AS s FROM rental_charges WHERE removed_at = '' AND rental_id IN (${ph}) GROUP BY rental_id`, ...ids),
    // Latest contract per rental (the one not superseded).
    all<{ rental_id: string; token: string; signed_at: string; signed_name: string; created_at: string; snapshot: string }>(
      `SELECT rental_id, token, signed_at, signed_name, created_at, snapshot FROM rental_contracts WHERE superseded_at = '' AND rental_id IN (${ph})`, ...ids,
    ),
  ]);
  return rows.map((r) => {
    const myLines = lines.filter((l) => l.rental_id === r.id);
    const c = contracts.find((x) => x.rental_id === r.id);
    let state: ContractState = r.contract_signed_at ? "paper" : "none";
    if (c) {
      const fresh = snapshotFingerprint(c.snapshot) === rentalFingerprint(r, myLines);
      state = c.signed_at ? (fresh ? "signed" : "stale_signed") : (fresh ? "pending" : "stale_pending");
      if (r.contract_signed_at && state !== "signed") state = "paper";
    }
    return {
      ...r,
      customer: custs.find((x) => x.id === r.customer_id) ?? null,
      lines: myLines.map((l) => ({ ...l, item: items.find((i) => i.id === l.item_id) ?? null })),
      charges: charges.find((x) => x.rental_id === r.id)?.s ?? 0,
      contract: { state, token: c?.token ?? "", signed_at: c?.signed_at ?? "", signed_name: c?.signed_name ?? "", created_at: c?.created_at ?? "" },
    };
  });
}

export async function listRentals(filter: "active" | "request" | "done" | "all" = "active", q = "") {
  const where = {
    active: "status IN ('confirmed','picked_up')",
    request: "status = 'request'",
    done: "status IN ('returned','cancelled')",
    all: "1=1",
  }[filter];
  const order = filter === "done" ? "event_date DESC" : "pickup_date ASC";
  const t = q.trim().replace(/^#/, "");
  if (!t) return hydrate(await all<Rental>(`SELECT * FROM rentals WHERE ${where} ORDER BY ${order} LIMIT 200`));
  // Search: customer name or phone, rental number, or a piece's title / designer — in every status.
  const like = `%${t}%`;
  const digits = normPhone(t);
  return hydrate(await all<Rental>(
    `SELECT r.* FROM rentals r LEFT JOIN customers c ON c.id = r.customer_id
     WHERE c.name LIKE ?1 OR (?2 != '' AND c.phone LIKE '%' || ?2 || '%') OR CAST(r.number AS TEXT) = ?3
        OR EXISTS (SELECT 1 FROM rental_items ri JOIN items i ON i.id = ri.item_id WHERE ri.rental_id = r.id AND (i.title LIKE ?1 OR i.designer LIKE ?1))
     ORDER BY r.event_date DESC LIMIT 100`,
    like, digits.length >= 3 ? digits : "", t,
  ));
}
/** Each piece's next (or current) booking: pieces with the customer first, then by pickup date. */
export async function nextBookingByItem(today: string) {
  const rows = await all<{ item_id: string; number: number; pickup_date: string; return_date: string; status: RentalStatus }>(
    `SELECT ri.item_id, r.number, r.pickup_date, r.return_date, r.status FROM rental_items ri JOIN rentals r ON r.id = ri.rental_id
     WHERE r.status = 'picked_up' OR (r.status IN ('request','confirmed') AND r.return_date >= ?)
     ORDER BY CASE r.status WHEN 'picked_up' THEN 0 ELSE 1 END, r.pickup_date`, today,
  );
  const out: Record<string, (typeof rows)[number]> = {};
  for (const r of rows) out[r.item_id] ??= r;
  return out;
}
/** Last rental event or inquiry per customer ("YYYY-MM-DD"), for the customers list. */
export async function lastActivityByCustomer() {
  const rows = await all<{ customer_id: string; d: string }>(
    `SELECT customer_id, MAX(d) AS d FROM (
       SELECT customer_id, event_date AS d FROM rentals WHERE status != 'cancelled'
       UNION ALL SELECT customer_id, substr(created_at, 1, 10) AS d FROM leads
     ) GROUP BY customer_id`,
  );
  return Object.fromEntries(rows.map((r) => [r.customer_id, r.d]));
}
export async function rentalsForCustomer(customerId: string) {
  return hydrate(await all<Rental>("SELECT * FROM rentals WHERE customer_id = ? ORDER BY event_date DESC", customerId));
}
export async function rentalsForItem(itemId: string) {
  return hydrate(await all<Rental>(
    "SELECT r.* FROM rentals r JOIN rental_items ri ON ri.rental_id = r.id WHERE ri.item_id = ? AND r.status != 'cancelled' ORDER BY r.event_date DESC",
    itemId,
  ));
}
export async function getRental(id: string) {
  const r = await first<Rental>("SELECT * FROM rentals WHERE id = ?", id);
  return r ? (await hydrate([r]))[0] : null;
}

export interface Clash { item_id: string; rental_id: string; number: number; pickup_date: string; reason: string }
/**
 * What holds any of these items over [pickup, return] (inclusive): other rentals, and item blocks
 * (cleaner, repair…; number = 0 and reason set).
 */
export async function conflicts(itemIds: string[], pickup: string, ret: string, exceptRental?: string): Promise<Clash[]> {
  if (!itemIds.length) return [];
  const ph = itemIds.map(() => "?").join(",");
  return all<Clash>(
    `SELECT ri.item_id, r.id AS rental_id, r.number, r.pickup_date, '' AS reason FROM rental_items ri JOIN rentals r ON r.id = ri.rental_id
     WHERE ri.item_id IN (${ph})
       AND r.status IN ('request','confirmed','picked_up')
       AND r.pickup_date <= ? AND r.return_date >= ? AND r.id != ?
     UNION ALL
     SELECT item_id, rental_id, 0 AS number, from_date AS pickup_date, reason FROM item_blocks
     WHERE item_id IN (${ph}) AND removed_at = '' AND from_date <= ? AND to_date >= ?`,
    ...itemIds, ret, pickup, exceptRental ?? "", ...itemIds, ret, pickup,
  );
}

/** Dates (pickup..return) on which an item is held — rentals and blocks. */
export async function heldRanges(itemId: string) {
  return all<{ pickup_date: string; return_date: string }>(
    `SELECT r.pickup_date, r.return_date FROM rentals r JOIN rental_items ri ON ri.rental_id = r.id
     WHERE ri.item_id = ? AND r.status IN ('request','confirmed','picked_up') AND r.return_date >= date('now')
     UNION ALL
     SELECT from_date, to_date FROM item_blocks WHERE item_id = ? AND removed_at = '' AND to_date >= date('now')`,
    itemId, itemId,
  );
}

export interface RentalInput {
  customer_id: string;
  event_date: string;
  pickup_date: string;
  return_date: string;
  status: RentalStatus;
  total: number;
  notes: string;
  source?: string;
  lines: { item_id: string; price: number; list_price?: number }[];
  extra_days?: number;
  extra_day_fee?: number;
  set_discount?: number;
  adjustment?: number;
  adjustment_note?: string;
  deposit_amount?: number;
  credit_used?: number;
  /** Site request id from the browser (unique) */
  ref?: string;
}

/**
 * Creates the rental only if none of its items is held over its dates (checked inside the same
 * INSERT, so two devices booking the same dress at the same moment cannot both win).
 * Returns null when the dates were taken meanwhile.
 */
export async function createRental(v: RentalInput): Promise<{ id: string; number: number; existed?: boolean } | null> {
  const d = await db();
  const t = now();
  const ids = v.lines.map((l) => l.item_id);
  const ph = ids.map(() => "?").join(",");
  for (let attempt = 0; attempt < 4; attempt++) {
    const id = newId(10);
    const n = (await first<{ n: number }>("SELECT COALESCE(MAX(number), 1000) + 1 AS n FROM rentals"))!.n + attempt;
    try {
      const res = await d.batch([
        d.prepare(
          `INSERT INTO rentals (id, number, customer_id, event_date, pickup_date, return_date, status, payment_status, total, paid, deposit_held, source, notes, created_at, updated_at,
             extra_days, extra_day_fee, set_discount, adjustment, adjustment_note, deposit_amount, credit_used, ref)
           SELECT ?,?,?,?,?,?,?,'unpaid',?,0,0,?,?,?,?, ?,?,?,?,?,?,?,?
           WHERE NOT EXISTS (
             SELECT 1 FROM rental_items ri JOIN rentals r ON r.id = ri.rental_id
             WHERE ri.item_id IN (${ph}) AND r.status IN ('request','confirmed','picked_up') AND r.pickup_date <= ? AND r.return_date >= ?
           ) AND NOT EXISTS (
             SELECT 1 FROM item_blocks WHERE item_id IN (${ph}) AND removed_at = '' AND from_date <= ? AND to_date >= ?
           )`,
        ).bind(
          id, n, v.customer_id, v.event_date, v.pickup_date, v.return_date, v.status, v.total, v.source ?? "admin", v.notes, t, t,
          v.extra_days ?? 0, v.extra_day_fee ?? 0, v.set_discount ?? 0, v.adjustment ?? 0, v.adjustment_note ?? "", v.deposit_amount ?? -1, v.credit_used ?? 0, v.ref ?? "",
          ...ids, v.return_date, v.pickup_date, ...ids, v.return_date, v.pickup_date,
        ),
        ...v.lines.map((l) => d.prepare(
          "INSERT INTO rental_items (rental_id, item_id, price, list_price) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM rentals WHERE id = ?)",
        ).bind(id, l.item_id, l.price, l.list_price ?? l.price, id)),
      ]);
      if (!res[0].meta.changes) return null;
      return { id, number: n };
    } catch (e) {
      // The same site request sent twice at the same moment → the first one stands.
      if (v.ref && /rentals\.ref/i.test(String(e))) {
        const same = await getRentalByRef(v.ref);
        if (same) return { id: same.id, number: same.number, existed: true };
      }
      // Same number taken by a booking at the same moment → try the next one.
      if (attempt < 3 && /UNIQUE/i.test(String(e))) continue;
      throw e;
    }
  }
  return null;
}

/** A site request by the id her browser made (a second tap, or the ref in her WhatsApp message). */
export async function getRentalByRef(ref: string) {
  return ref ? first<Rental>("SELECT * FROM rentals WHERE ref = ?", ref) : null;
}
/** Site requests still waiting for Keren from this phone (limits pranks holding the calendar). */
export async function openRequestsForPhone(phone: string) {
  return (await first<{ n: number }>(
    "SELECT COUNT(*) AS n FROM rentals r JOIN customers c ON c.id = r.customer_id WHERE r.status = 'request' AND c.phone = ?", normPhone(phone),
  ))?.n ?? 0;
}

/** Columns Keren's actions may change on a rental. */
export type RentalPatch = Partial<Pick<Rental,
  "status" | "payment_status" | "paid" | "deposit_held" | "notes" | "total" | "prev_status" | "event_date" | "pickup_date" | "return_date"
  | "extra_days" | "extra_day_fee" | "set_discount" | "adjustment" | "adjustment_note" | "deposit_amount" | "credit_used"
  | "picked_up_at" | "returned_at" | "hold_method" | "hold_released_at" | "hold_captured" | "contract_signed_at"
  | "cancelled_at" | "cancelled_by" | "cancel_reason" | "cancel_outcome" | "refund_amount">>;
export async function updateRental(id: string, patch: RentalPatch) {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (!keys.length) return;
  await run(`UPDATE rentals SET ${keys.map((k) => `${k}=?`).join(", ")}, updated_at=? WHERE id=?`, ...keys.map((k) => patch[k]), now(), id);
}

/* ───────────── Leads (inquiries + fitting appointments) ───────────── */
/** new = in contact · fitting = fitting booked · won = became a rental · lost = not going ahead */
export type LeadStatus = "new" | "fitting" | "won" | "lost";
export interface Lead {
  id: string;
  customer_id: string;
  status: LeadStatus;
  /** "YYYY-MM-DD" or "" */
  event_date: string;
  /** What she is looking for, in her words */
  wanted: string;
  source: string;
  /** Israel local time "YYYY-MM-DDTHH:MM", or "" */
  fitting_at: string;
  /** Pieces to prepare for the fitting */
  items: string[];
  rental_id: string;
  notes: string;
  /** Secret for the customer's personal page /i/<token> */
  token: string;
  /** Last thing she did on her page (shown to Keren), and when */
  customer_action: string;
  customer_action_at: string;
  /** When Keren last opened the inquiry */
  seen_at: string;
  /** How the fitting went: 'came' | 'no_show' | '' */
  outcome: string;
  lost_reason: string;
  /** "YYYY-MM-DD": get back to her on this day ('' = none) */
  follow_up_at: string;
  reminded_at: string;
  link_sent_at: string;
  /** First time she opened her personal link */
  opened_at: string;
  /** Last change Keren made that the customer should hear about, the ready WhatsApp text, and when she was told. */
  keren_event: string;
  keren_event_at: string;
  keren_event_msg: string;
  notified_at: string;
  /** Name typed on the website form (shown on her page instead of the stored customer name) */
  contact_name: string;
  created_at: string;
  updated_at: string;
}
type LeadRow = Omit<Lead, "items"> & { items: string };
/** Something for Keren to look at: a new inquiry she has not opened, or the customer did something since. */
export const leadIsUnseen = (l: Pick<Lead, "status" | "seen_at" | "customer_action_at">) =>
  (l.status === "new" && !l.seen_at) || (!!l.customer_action_at && l.customer_action_at > l.seen_at);
export interface LeadFull extends Lead {
  customer: Customer | null;
  pieces: Item[];
}

async function hydrateLeads(rows: LeadRow[]): Promise<LeadFull[]> {
  if (!rows.length) return [];
  const leads = rows.map((r) => ({ ...r, items: safeJSON(r.items) }));
  const custIds = [...new Set(leads.map((l) => l.customer_id))];
  const itemIds = [...new Set(leads.flatMap((l) => l.items))];
  const [custs, items] = await Promise.all([
    all<Customer>(`SELECT * FROM customers WHERE id IN (${custIds.map(() => "?").join(",")})`, ...custIds),
    itemIds.length ? all<ItemRow>(`SELECT * FROM items WHERE id IN (${itemIds.map(() => "?").join(",")})`, ...itemIds).then((r) => r.map(toItem)) : Promise.resolve([] as Item[]),
  ]);
  return leads.map((l) => ({
    ...l,
    customer: custs.find((c) => c.id === l.customer_id) ?? null,
    pieces: l.items.map((id) => items.find((i) => i.id === id)).filter((i): i is Item => !!i),
  }));
}

export type LeadFilter = "open" | "unseen" | "soon" | "decide" | "follow" | "closed";
/** SQL for each filter on the inquiries page. `now` = Israel local "YYYY-MM-DDTHH:MM". */
function leadWhere(f: LeadFilter, now: string): [string, unknown[]] {
  const today = now.slice(0, 10);
  switch (f) {
    case "unseen": return ["((status = 'new' AND seen_at = '') OR (customer_action_at != '' AND customer_action_at > seen_at))", []];
    case "soon": return ["status = 'fitting' AND fitting_at >= ?", [now]];
    case "decide": return ["status = 'fitting' AND fitting_at < ?", [now]];
    case "follow": return [FOLLOW_SQL, [today, followCutoff()]];
    case "closed": return ["status IN ('won','lost')", []];
    default: return ["status IN ('new','fitting')", []];
  }
}
/**
 * Inquiries to get back to: a follow-up date that came, or the link went out 2+ days ago and
 * she did nothing on it since.
 */
const FOLLOW_SQL = `status = 'new' AND ((follow_up_at != '' AND follow_up_at <= ?)
  OR (follow_up_at = '' AND link_sent_at != '' AND link_sent_at < ? AND (customer_action_at = '' OR customer_action_at < link_sent_at OR customer_action = 'פתחה את הקישור')))`;
/** Two days ago as stored timestamps are (UTC ISO). */
const followCutoff = () => new Date(Date.now() - 2 * 86_400_000).toISOString();

export async function listLeads(filter: LeadFilter = "open", now = "") {
  const [where, params] = leadWhere(filter, now);
  const order = filter === "closed" ? "updated_at DESC"
    // Booked fittings first (soonest first), then inquiries still in contact (newest first).
    : "status = 'new', fitting_at, created_at DESC";
  return hydrateLeads(await all<LeadRow>(`SELECT * FROM leads WHERE ${where} ORDER BY ${order} LIMIT 200`, ...params));
}
export async function countLeads(now: string) {
  const fs: LeadFilter[] = ["open", "unseen", "soon", "decide", "follow"];
  const sql = fs.map((f) => `(SELECT COUNT(*) FROM leads WHERE ${leadWhere(f, now)[0]}) AS ${f}`).join(", ");
  const params = fs.flatMap((f) => leadWhere(f, now)[1]);
  return (await first<Record<string, number>>(`SELECT ${sql}`, ...params)) ?? {};
}
/** Fields Keren's actions may change on an inquiry. */
export type LeadPatch = Partial<Pick<Lead,
  "status" | "fitting_at" | "rental_id" | "notes" | "outcome" | "lost_reason" | "follow_up_at" | "reminded_at" | "link_sent_at"
  | "keren_event" | "keren_event_at" | "keren_event_msg" | "notified_at" | "event_date" | "wanted" | "items">>;
export async function patchLead(id: string, patch: LeadPatch) {
  const keys = Object.keys(patch) as (keyof LeadPatch)[];
  if (!keys.length) return;
  await run(
    `UPDATE leads SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
    ...keys.map((k) => (k === "items" ? JSON.stringify(patch.items) : patch[k])), now(), id,
  );
}
/** Appends a dated line to the inquiry notes (history Keren can read). */
export async function appendLeadNote(id: string, line: string) {
  const stamp = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric" }).format(new Date());
  await run(
    "UPDATE leads SET notes = CASE WHEN notes = '' THEN ? ELSE notes || char(10) || ? END, updated_at = ? WHERE id = ?",
    `${stamp} · ${line}`, `${stamp} · ${line}`, now(), id,
  );
}
/** The inquiry a rental came from (if any). */
export async function leadForRental(rentalId: string) {
  const r = await first<LeadRow>("SELECT * FROM leads WHERE rental_id = ? ORDER BY updated_at DESC LIMIT 1", rentalId);
  return r ? (await hydrateLeads([r]))[0] : null;
}
export async function leadsForCustomer(customerId: string) {
  return hydrateLeads(await all<LeadRow>("SELECT * FROM leads WHERE customer_id = ? ORDER BY created_at DESC", customerId));
}
export async function getLead(id: string) {
  const r = await first<LeadRow>("SELECT * FROM leads WHERE id = ?", id);
  return r ? (await hydrateLeads([r]))[0] : null;
}
export type LeadInput = Pick<Lead, "customer_id" | "event_date" | "wanted" | "source" | "fitting_at" | "items" | "notes" | "status">;
export async function saveLead(id: string | null, v: LeadInput) {
  const t = now();
  if (id) {
    await run(
      "UPDATE leads SET customer_id=?, event_date=?, wanted=?, source=?, fitting_at=?, items=?, notes=?, status=?, updated_at=? WHERE id=?",
      v.customer_id, v.event_date, v.wanted, v.source, v.fitting_at, JSON.stringify(v.items), v.notes, v.status, t, id,
    );
    return id;
  }
  return insertLead(newId(8), v);
}
/** New inquiry under a given id (the website makes the id in the browser, so WhatsApp can open at once). */
export async function insertLead(nid: string, v: LeadInput, contactName = "") {
  const t = now();
  await run(
    "INSERT INTO leads (id, customer_id, status, event_date, wanted, source, fitting_at, items, rental_id, notes, token, contact_name, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,'',?,?,?,?,?)",
    nid, v.customer_id, v.status, v.event_date, v.wanted, v.source, v.fitting_at, JSON.stringify(v.items), v.notes, newId(16), contactName, t, t,
  );
  return nid;
}
/** Marker in the notes when a site inquiry was merged into an older open one (its ref still finds it). */
export const refAlias = (ref: string) => `[פנייה ${ref}]`;
/** An inquiry by its id, or by the ref of a site inquiry that was merged into it. */
export async function getLeadByRef(ref: string) {
  const r = await first<LeadRow>("SELECT * FROM leads WHERE id = ? OR instr(notes, ?) > 0 LIMIT 1", ref, refAlias(ref));
  return r ? (await hydrateLeads([r]))[0] : null;
}
/** First time she opens her link (one line for Keren; later visits change nothing). */
export async function markLeadOpened(id: string) {
  const t = now();
  await run(
    "UPDATE leads SET opened_at = ?, customer_action = CASE WHEN customer_action = '' THEN 'פתחה את הקישור' ELSE customer_action END, customer_action_at = CASE WHEN customer_action = '' THEN ? ELSE customer_action_at END WHERE id = ? AND opened_at = ''",
    t, t, id,
  );
}
export async function setLeadStatus(id: string, status: LeadStatus, rentalId?: string) {
  if (rentalId !== undefined) await run("UPDATE leads SET status=?, rental_id=?, updated_at=? WHERE id=?", status, rentalId, now(), id);
  else await run("UPDATE leads SET status=?, updated_at=? WHERE id=?", status, now(), id);
}

export async function setLeadFitting(id: string, fittingAt: string) {
  await run("UPDATE leads SET fitting_at = ?, status = 'fitting', updated_at = ? WHERE id = ?", fittingAt, now(), id);
}
/** Inquiries with something new for Keren — the badge on the admin tab. */
export async function countNewLeads() {
  return (await first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM leads WHERE (status = 'new' AND seen_at = '') OR (customer_action_at != '' AND customer_action_at > seen_at)`,
  ))?.n ?? 0;
}
export async function cancelLeadFitting(id: string) {
  await run("UPDATE leads SET fitting_at = '', status = 'new', updated_at = ? WHERE id = ?", now(), id);
}
export async function markLeadSeen(id: string) {
  await run("UPDATE leads SET seen_at = ? WHERE id = ?", now(), id);
}

/* Personal link: the customer books a fitting / adds details / goes on to rent — all lands here. */
export async function ensureLeadToken(id: string) {
  const r = await first<{ token: string }>("SELECT token FROM leads WHERE id = ?", id);
  if (!r) return "";
  if (r.token) return r.token;
  const t = newId(16);
  await run("UPDATE leads SET token = ? WHERE id = ? AND token = ''", t, id);
  return (await first<{ token: string }>("SELECT token FROM leads WHERE id = ?", id))!.token;
}
export async function getLeadByToken(token: string) {
  if (!/^[a-z0-9]{16}$/.test(token)) return null;
  const r = await first<LeadRow>("SELECT * FROM leads WHERE token = ?", token);
  return r ? (await hydrateLeads([r]))[0] : null;
}
export async function recordCustomerAction(id: string, action: string, patch: { fitting_at?: string; event_date?: string; wanted?: string; status?: LeadStatus; rental_id?: string; outcome?: string; reminded_at?: string; notes?: string; contact_name?: string } = {}) {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  const t = now();
  await run(
    `UPDATE leads SET ${keys.map((k) => `${k} = ?, `).join("")}customer_action = ?, customer_action_at = ?, updated_at = ? WHERE id = ?`,
    ...keys.map((k) => patch[k]), action.slice(0, 200), t, t, id,
  );
}
/** Fitting times already booked (status fitting) in a date range — hidden from the slot picker. */
export async function bookedFittings(fromDate: string, toDate: string) {
  return (await all<{ fitting_at: string }>(
    "SELECT fitting_at FROM leads WHERE status = 'fitting' AND fitting_at >= ? AND fitting_at < ?", fromDate, toDate,
  )).map((r) => r.fitting_at);
}
/** Booked fittings (other than `exceptLead`) starting strictly between lo and hi — a clash with a fitting at the middle. */
export async function fittingsOverlapping(lo: string, hi: string, exceptLead = "") {
  return all<{ id: string; fitting_at: string; name: string }>(
    `SELECT l.id, l.fitting_at, COALESCE(c.name, '') AS name FROM leads l LEFT JOIN customers c ON c.id = l.customer_id
     WHERE l.status = 'fitting' AND l.fitting_at > ? AND l.fitting_at < ? AND l.id != ? ORDER BY l.fitting_at`,
    lo, hi, exceptLead,
  );
}
/**
 * Books her fitting only if nobody else took an overlapping time meanwhile (checked in the same
 * UPDATE, so two customers tapping the same slot at once cannot both win).
 */
export async function bookFittingIfFree(id: string, at: string, lo: string, hi: string, action: string) {
  const t = now();
  const r = await run(
    `UPDATE leads SET fitting_at = ?, status = 'fitting', outcome = '', reminded_at = '', customer_action = ?, customer_action_at = ?, updated_at = ?
     WHERE id = ? AND NOT EXISTS (SELECT 1 FROM leads o WHERE o.status = 'fitting' AND o.id != ? AND o.fitting_at > ? AND o.fitting_at < ?)`,
    at, action.slice(0, 200), t, t, id, id, lo, hi,
  );
  return !!r.meta.changes;
}

/* ───────────── Closed days / hours for fittings ───────────── */
export interface FittingBlockRow { id: string; date: string; start: string; end: string; note: string; created_at: string }
export async function listFittingBlocks(fromDate: string, toDate = "9999-12-31") {
  return all<FittingBlockRow>("SELECT * FROM fitting_blocks WHERE date >= ? AND date <= ? ORDER BY date, start", fromDate, toDate);
}
export async function addFittingBlock(v: { date: string; start: string; end: string; note: string }) {
  const id = newId(10);
  await run("INSERT INTO fitting_blocks (id, date, start, end, note, created_at) VALUES (?,?,?,?,?,?)", id, v.date, v.start, v.end, v.note, now());
  return id;
}
export async function removeFittingBlock(id: string) {
  await run("DELETE FROM fitting_blocks WHERE id = ?", id);
}
/** Booked fittings on a date (to warn Keren when she closes it). */
export async function fittingsOn(date: string) {
  return hydrateLeads(await all<LeadRow>("SELECT * FROM leads WHERE status = 'fitting' AND fitting_at >= ? AND fitting_at < ? ORDER BY fitting_at", `${date}T00:00`, `${date}T99`));
}

/** The newest inquiry of this customer that is still open, if any. */
export async function openLeadForCustomer(customerId: string) {
  const r = await first<LeadRow>("SELECT * FROM leads WHERE customer_id = ? AND status IN ('new','fitting') ORDER BY created_at DESC LIMIT 1", customerId);
  return r ? (await hydrateLeads([r]))[0] : null;
}
/** Remember how she wants her contract, and her e-mail when she chose e-mail. */
export async function setCustomerContractVia(id: string, via: string, email = "") {
  if (email) await run("UPDATE customers SET contract_via = ?, email = ? WHERE id = ?", via, email, id);
  else await run("UPDATE customers SET contract_via = ? WHERE id = ?", via, id);
}
export async function setCustomerEmailIfEmpty(id: string, email: string) {
  await run("UPDATE customers SET email = ? WHERE id = ? AND email = ''", email, id);
}

/* ───────────── Mailing list (only people who said yes) ───────────── */
export interface Subscriber {
  email: string;
  name: string;
  phone: string;
  customer_id: string;
  source: string;
  consent_at: string;
  unsubscribed_at: string;
}
export const normEmail = (e: string) => e.trim().toLowerCase();
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
/** Adds (or re-subscribes) an address; keeps the details already known. */
export async function addSubscriber(v: { email: string; name?: string; phone?: string; customer_id?: string; source: string }) {
  const email = normEmail(v.email);
  if (!isEmail(email)) return;
  await run(
    `INSERT INTO subscribers (email, name, phone, customer_id, source, consent_at, unsubscribed_at) VALUES (?,?,?,?,?,?, '')
     ON CONFLICT(email) DO UPDATE SET
       name = CASE WHEN subscribers.name = '' THEN excluded.name ELSE subscribers.name END,
       phone = CASE WHEN subscribers.phone = '' THEN excluded.phone ELSE subscribers.phone END,
       customer_id = CASE WHEN subscribers.customer_id = '' THEN excluded.customer_id ELSE subscribers.customer_id END,
       consent_at = CASE WHEN subscribers.unsubscribed_at != '' THEN excluded.consent_at ELSE subscribers.consent_at END,
       unsubscribed_at = ''`,
    email, (v.name ?? "").slice(0, 120), normPhone(v.phone ?? ""), v.customer_id ?? "", v.source.slice(0, 60), now(),
  );
}
export async function listSubscribers(includeRemoved = false) {
  return all<Subscriber>(`SELECT * FROM subscribers ${includeRemoved ? "" : "WHERE unsubscribed_at = ''"} ORDER BY consent_at DESC`);
}
export async function removeSubscriber(email: string) {
  await run("UPDATE subscribers SET unsubscribed_at = ? WHERE email = ?", now(), normEmail(email));
}

/* ───────────── Dashboard ───────────── */
export async function dashboard(today: string, tomorrow: string, weekEnd: string) {
  const [pickups, returns, requests, unpaid, counts, fittings, leads, late, noShow, holds, follow] = await Promise.all([
    all<Rental>("SELECT * FROM rentals WHERE status = 'confirmed' AND pickup_date BETWEEN ? AND ? ORDER BY pickup_date", today, tomorrow),
    all<Rental>("SELECT * FROM rentals WHERE status = 'picked_up' AND return_date BETWEEN ? AND ? ORDER BY return_date", today, tomorrow),
    all<Rental>("SELECT * FROM rentals WHERE status = 'request' ORDER BY created_at DESC"),
    all<Rental>("SELECT * FROM rentals WHERE (status IN ('confirmed','picked_up') OR (status = 'returned' AND returned_at != '')) AND payment_status != 'paid' AND total - credit_used > 0 ORDER BY pickup_date"),
    first<{ items: number; published: number; customers: number; active: number }>(
      `SELECT (SELECT COUNT(*) FROM items WHERE status != 'archived') AS items,
              (SELECT COUNT(*) FROM items WHERE status = 'published') AS published,
              (SELECT COUNT(*) FROM customers) AS customers,
              (SELECT COUNT(*) FROM rentals WHERE status IN ('confirmed','picked_up')) AS active`,
    ),
    // Booked fittings up to a week ahead — and past ones still waiting for an outcome.
    all<LeadRow>("SELECT * FROM leads WHERE status = 'fitting' AND fitting_at < ? ORDER BY fitting_at", weekEnd),
    // In contact, no fitting, and nothing to chase yet (those are in `follow`).
    all<LeadRow>(`SELECT * FROM leads WHERE status = 'new' AND NOT (${FOLLOW_SQL}) ORDER BY created_at DESC`, today, followCutoff()),
    // Still with the customer after the return date.
    all<Rental>("SELECT * FROM rentals WHERE status = 'picked_up' AND return_date < ? ORDER BY return_date", today),
    // Booked but never picked up.
    all<Rental>("SELECT * FROM rentals WHERE status = 'confirmed' AND pickup_date < ? ORDER BY pickup_date", today),
    // Returned, security hold still open.
    all<Rental>("SELECT * FROM rentals WHERE status = 'returned' AND deposit_held = 1 AND hold_released_at = '' ORDER BY return_date"),
    all<LeadRow>(`SELECT * FROM leads WHERE ${FOLLOW_SQL} ORDER BY follow_up_at, link_sent_at`, today, followCutoff()),
  ]);
  const [p, r, q, u, f, l, la, ns, h, fo] = await Promise.all([hydrate(pickups), hydrate(returns), hydrate(requests), hydrate(unpaid), hydrateLeads(fittings), hydrateLeads(leads), hydrate(late), hydrate(noShow), hydrate(holds), hydrateLeads(follow)]);
  return { pickups: p, returns: r, requests: q, unpaid: u, fittings: f, leads: l, late: la, noShow: ns, holds: h, follow: fo, counts: counts! };
}

/* ───────────── Settings ───────────── */
export const SETTING_KEYS = ["payment_link", "payment_note", "samples_on", "fitting_days", "fitting_hours", "fitting_slot", "hero_image", "hero_image_mobile", "advance_amount", "fitting_change_hours"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
export async function getSettings(): Promise<Record<SettingKey, string>> {
  const rows = await all<{ key: string; value: string }>("SELECT * FROM settings");
  const out = { payment_link: "", payment_note: "", samples_on: "0", hero_image: "", hero_image_mobile: "", advance_amount: "", fitting_change_hours: "3", ...FITTING_DEFAULTS } as Record<SettingKey, string>;
  for (const r of rows) if ((SETTING_KEYS as readonly string[]).includes(r.key)) out[r.key as SettingKey] = r.value;
  return out;
}
export async function setSetting(key: SettingKey, value: string) {
  await run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, value);
}

/** Settings that are never sent to the browser (e.g. the OpenAI key). */
export type InternalKey = "alert_email" | "openai_key" | "meta_token" | "meta_page_id" | "meta_ig_id";
export async function getInternal(key: InternalKey) {
  return (await first<{ value: string }>("SELECT value FROM settings WHERE key = ?", key))?.value ?? "";
}
export async function setSecretSetting(key: InternalKey, value: string) {
  await run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, value);
}
export async function secretHint(key: InternalKey) {
  const v = (await first<{ value: string }>("SELECT value FROM settings WHERE key = ?", key))?.value ?? "";
  return v ? `…${v.slice(-4)}` : "";
}
