import "server-only";
import { all, first, run, now, newId, db } from "./db";

/**
 * The money, history and paperwork around a rental: payments ledger, extra charges, events,
 * contracts, condition photos, store credit and item blocks. Everything here is append-only or
 * soft-removed (removed_at / voided_at), so the history of a rental can always be explained.
 */

type Stmt = D1PreparedStatement;

/* ───────────── History ───────────── */
export interface RentalEvent { id: string; rental_id: string; kind: string; text: string; created_at: string }
export async function eventStmt(rentalId: string, kind: string, text: string, at = now()): Promise<Stmt> {
  const d = await db();
  return d.prepare("INSERT INTO rental_events (id, rental_id, kind, text, created_at) VALUES (?,?,?,?,?)").bind(newId(12), rentalId, kind, text.slice(0, 500), at);
}
export async function logEvent(rentalId: string, kind: string, text: string) {
  await (await eventStmt(rentalId, kind, text)).run();
}
export const listEvents = (rentalId: string) =>
  all<RentalEvent>("SELECT * FROM rental_events WHERE rental_id = ? ORDER BY created_at DESC, rowid DESC", rentalId);

/* ───────────── Payments ledger ───────────── */
export type PaymentKind = "advance" | "payment" | "refund" | "damage" | "deposit_hold" | "deposit_release";
export type PaymentMethod = "bit" | "paybox" | "cash" | "card" | "transfer" | "credit" | "";
export interface RentalPayment {
  id: string; rental_id: string; amount: number; kind: PaymentKind; method: PaymentMethod; note: string; origin: string; created_at: string; removed_at: string;
}
export const listPayments = (rentalId: string) =>
  all<RentalPayment>("SELECT * FROM rental_payments WHERE rental_id = ? ORDER BY created_at, rowid", rentalId);

export async function paymentStmt(rentalId: string, p: { amount: number; kind: PaymentKind; method: PaymentMethod; note?: string; origin?: string }, at = now()): Promise<Stmt> {
  const d = await db();
  return d.prepare("INSERT INTO rental_payments (id, rental_id, amount, kind, method, note, origin, created_at) VALUES (?,?,?,?,?,?,?,?)")
    .bind(newId(12), rentalId, Math.round(p.amount), p.kind, p.method, (p.note ?? "").slice(0, 300), p.origin ?? "", at);
}

/**
 * Re-derives rentals.paid from the ledger (money rows only, not the hold), and the payment status:
 * paid in full / partly paid / unpaid (keeping "requested" while nothing came in).
 */
export async function syncPaidStmt(rentalId: string): Promise<Stmt> {
  const d = await db();
  const P = `(SELECT COALESCE(SUM(amount), 0) FROM rental_payments WHERE rental_id = rentals.id AND removed_at = '' AND kind NOT IN ('deposit_hold','deposit_release'))`;
  const C = `(SELECT COALESCE(SUM(amount), 0) FROM rental_charges WHERE rental_id = rentals.id AND removed_at = '')`;
  return d.prepare(
    `UPDATE rentals SET paid = ${P},
       payment_status = CASE
         WHEN ${P} > 0 AND ${P} >= total + ${C} - credit_used THEN 'paid'
         WHEN total + ${C} - credit_used <= 0 THEN 'paid'
         WHEN ${P} > 0 THEN 'partial'
         WHEN payment_status = 'requested' THEN 'requested'
         ELSE 'unpaid' END,
       updated_at = ?
     WHERE id = ?`,
  ).bind(now(), rentalId);
}
export async function removePaymentStmt(id: string, rentalId: string): Promise<Stmt> {
  const d = await db();
  return d.prepare("UPDATE rental_payments SET removed_at = ? WHERE id = ? AND rental_id = ? AND removed_at = ''").bind(now(), id, rentalId);
}
export const getPayment = (id: string) => first<RentalPayment>("SELECT * FROM rental_payments WHERE id = ?", id);

/* ───────────── Extra charges ───────────── */
export interface RentalCharge {
  id: string; rental_id: string; item_id: string; kind: string; amount: number; note: string; origin: string; created_at: string; removed_at: string;
}
export const listCharges = (rentalId: string) =>
  all<RentalCharge>("SELECT * FROM rental_charges WHERE rental_id = ? AND removed_at = '' ORDER BY created_at, rowid", rentalId);
export async function chargeStmt(rentalId: string, c: { item_id?: string; kind: string; amount: number; note?: string; origin?: string }, at = now()): Promise<Stmt> {
  const d = await db();
  return d.prepare("INSERT INTO rental_charges (id, rental_id, item_id, kind, amount, note, origin, created_at) VALUES (?,?,?,?,?,?,?,?)")
    .bind(newId(12), rentalId, c.item_id ?? "", c.kind, Math.max(0, Math.round(c.amount)), (c.note ?? "").slice(0, 300), c.origin ?? "", at);
}

/* ───────────── Contracts ───────────── */
export interface RentalContract {
  id: string; rental_id: string; token: string; version: string; snapshot: string; created_at: string;
  signed_at: string; signed_name: string; signed_ip: string; signed_ua: string; superseded_at: string;
}
export const listContracts = (rentalId: string) =>
  all<RentalContract>("SELECT * FROM rental_contracts WHERE rental_id = ? ORDER BY created_at DESC", rentalId);
export async function currentContract(rentalId: string) {
  return first<RentalContract>("SELECT * FROM rental_contracts WHERE rental_id = ? AND superseded_at = '' ORDER BY created_at DESC LIMIT 1", rentalId);
}
/** Issues a new contract; any earlier one (signed or not) stays on record but is superseded. */
export async function createContract(rentalId: string, version: string, snapshot: object) {
  const d = await db();
  const t = now();
  const token = newId(20);
  await d.batch([
    d.prepare("UPDATE rental_contracts SET superseded_at = ? WHERE rental_id = ? AND superseded_at = ''").bind(t, rentalId),
    d.prepare("INSERT INTO rental_contracts (id, rental_id, token, version, snapshot, created_at) VALUES (?,?,?,?,?,?)")
      .bind(newId(12), rentalId, token, version, JSON.stringify(snapshot), t),
  ]);
  return token;
}
export async function getContractByToken(token: string) {
  if (!/^[a-z0-9]{20}$/.test(token)) return null;
  return first<RentalContract>("SELECT * FROM rental_contracts WHERE token = ?", token);
}
/** Signs only a live, unsigned contract (one statement, so a double tap cannot sign twice). */
export async function signContract(token: string, name: string, ip: string, ua: string) {
  const r = await run(
    "UPDATE rental_contracts SET signed_at = ?, signed_name = ?, signed_ip = ?, signed_ua = ? WHERE token = ? AND signed_at = '' AND superseded_at = ''",
    now(), name.slice(0, 120), ip.slice(0, 64), ua.slice(0, 300), token,
  );
  return (r.meta.changes ?? 0) > 0;
}

/* ───────────── Condition photos ───────────── */
export interface RentalPhoto { id: string; rental_id: string; item_id: string; stage: "pickup" | "return"; url: string; note: string; created_at: string }
export const listPhotos = (rentalId: string) =>
  all<RentalPhoto>("SELECT * FROM rental_photos WHERE rental_id = ? ORDER BY created_at", rentalId);
export async function addPhoto(rentalId: string, itemId: string, stage: "pickup" | "return" | "contract", url: string) {
  await run("INSERT INTO rental_photos (id, rental_id, item_id, stage, url, note, created_at) VALUES (?,?,?,?,?,'',?)", newId(12), rentalId, itemId, stage, url, now());
}

/* ───────────── Store credit ───────────── */
export interface CustomerCredit {
  id: string; customer_id: string; amount: number; source_rental_id: string; expires_at: string; note: string; voided_at: string; created_at: string;
  /** amount − live uses */
  left: number;
}
/** Credits of a customer with what is left on each (voided ones excluded). */
export async function creditsFor(customerId: string) {
  return all<CustomerCredit>(
    `SELECT c.*, c.amount - COALESCE((SELECT SUM(u.amount) FROM credit_uses u WHERE u.credit_id = c.id AND u.voided_at = ''), 0) AS left
     FROM customer_credits c WHERE c.customer_id = ? AND c.voided_at = '' ORDER BY c.expires_at`,
    customerId,
  );
}
/** Credit she can use today: not voided, not expired, something left. */
export async function activeCredits(customerId: string, today: string) {
  return (await creditsFor(customerId)).filter((c) => c.expires_at >= today && c.left > 0);
}
export async function creditBalance(customerId: string, today: string) {
  const list = await activeCredits(customerId, today);
  return { total: list.reduce((s, c) => s + c.left, 0), expires: list[0]?.expires_at ?? "" };
}
/** Credit used on this rental (live uses). */
export async function creditUsedOn(rentalId: string) {
  return (await first<{ s: number }>("SELECT COALESCE(SUM(amount), 0) AS s FROM credit_uses WHERE rental_id = ? AND voided_at = ''", rentalId))?.s ?? 0;
}
/**
 * Statements that make this rental use `amount` of the customer's credit: earlier uses on the
 * rental are voided, then the credits closest to expiry are used first.
 */
export async function redeemCreditStmts(customerId: string, rentalId: string, amount: number, today: string, at = now()): Promise<Stmt[]> {
  const d = await db();
  const out: Stmt[] = [d.prepare("UPDATE credit_uses SET voided_at = ? WHERE rental_id = ? AND voided_at = ''").bind(at, rentalId)];
  if (amount <= 0) return out;
  // What is available once this rental's own uses are given back.
  const list = await all<{ id: string; left: number }>(
    `SELECT c.id, c.amount - COALESCE((SELECT SUM(u.amount) FROM credit_uses u WHERE u.credit_id = c.id AND u.voided_at = '' AND u.rental_id != ?), 0) AS left
     FROM customer_credits c WHERE c.customer_id = ? AND c.voided_at = '' AND c.expires_at >= ? ORDER BY c.expires_at`,
    rentalId, customerId, today,
  );
  let need = amount;
  for (const c of list) {
    if (need <= 0) break;
    const use = Math.min(need, c.left);
    if (use <= 0) continue;
    out.push(d.prepare("INSERT INTO credit_uses (id, credit_id, rental_id, amount, created_at) VALUES (?,?,?,?,?)").bind(newId(12), c.id, rentalId, use, at));
    need -= use;
  }
  return out;
}
export async function availableCreditFor(customerId: string, rentalId: string, today: string) {
  return (await first<{ s: number }>(
    `SELECT COALESCE(SUM(c.amount - COALESCE((SELECT SUM(u.amount) FROM credit_uses u WHERE u.credit_id = c.id AND u.voided_at = '' AND u.rental_id != ?), 0)), 0) AS s
     FROM customer_credits c WHERE c.customer_id = ? AND c.voided_at = '' AND c.expires_at >= ?`,
    rentalId, customerId, today,
  ))?.s ?? 0;
}
/** Credits about to expire (dashboard). */
export async function creditsExpiring(today: string, until: string) {
  return all<CustomerCredit & { name: string }>(
    `SELECT c.*, cu.name, c.amount - COALESCE((SELECT SUM(u.amount) FROM credit_uses u WHERE u.credit_id = c.id AND u.voided_at = ''), 0) AS left
     FROM customer_credits c JOIN customers cu ON cu.id = c.customer_id
     WHERE c.voided_at = '' AND c.expires_at BETWEEN ? AND ? ORDER BY c.expires_at`,
    today, until,
  ).then((l) => l.filter((c) => c.left > 0));
}

/* ───────────── Item blocks (cleaner, repair…) ───────────── */
export const OPEN_END = "9999-12-31";
export interface ItemBlock { id: string; item_id: string; from_date: string; to_date: string; reason: string; note: string; rental_id: string; created_at: string; removed_at: string }
export const listBlocks = (itemId: string) =>
  all<ItemBlock>("SELECT * FROM item_blocks WHERE item_id = ? AND removed_at = '' ORDER BY from_date DESC", itemId);
export async function blockStmt(b: { item_id: string; from_date: string; to_date?: string; reason: string; note?: string; rental_id?: string }, at = now()): Promise<Stmt> {
  const d = await db();
  return d.prepare("INSERT INTO item_blocks (id, item_id, from_date, to_date, reason, note, rental_id, created_at) VALUES (?,?,?,?,?,?,?,?)")
    .bind(newId(12), b.item_id, b.from_date, b.to_date || OPEN_END, b.reason, (b.note ?? "").slice(0, 300), b.rental_id ?? "", at);
}
export async function endBlock(id: string) {
  await run("UPDATE item_blocks SET removed_at = ? WHERE id = ? AND removed_at = ''", now(), id);
}
export const getBlock = (id: string) => first<ItemBlock>("SELECT * FROM item_blocks WHERE id = ?", id);
export async function setBlockEnd(id: string, toDate: string) {
  await run("UPDATE item_blocks SET to_date = ? WHERE id = ? AND removed_at = ''", toDate, id);
}
/** Live blocks on any of these items that overlap [from, to] (blocks that touch a booking). */
export async function blocksOverlapping(itemIds: string[], from: string, to: string) {
  if (!itemIds.length) return [];
  return all<ItemBlock>(
    `SELECT * FROM item_blocks WHERE item_id IN (${itemIds.map(() => "?").join(",")}) AND removed_at = '' AND from_date <= ? AND to_date >= ? ORDER BY from_date`,
    ...itemIds, to, from,
  );
}
/** Live blocks a return of this rental created (piece went to the cleaner / repair). */
export const rentalBlocks = (rentalId: string) =>
  all<ItemBlock>("SELECT * FROM item_blocks WHERE rental_id = ? AND removed_at = '' AND to_date >= date('now') ORDER BY from_date", rentalId);

/** Items still blocked (at the cleaner…) — for the dashboard (at the cleaner…) — for the dashboard. */
export async function openBlocks() {
  return all<ItemBlock & { title: string }>(
    `SELECT b.*, i.title FROM item_blocks b JOIN items i ON i.id = b.item_id WHERE b.removed_at = '' AND b.to_date >= date('now') AND b.from_date <= date('now', '+1 day') ORDER BY b.from_date`,
  );
}

/* ───────────── Who is waiting for these pieces ───────────── */
/** The next booking (other rental, not cancelled/returned) of any of these items, from a date on. */
export async function nextBookings(itemIds: string[], fromDate: string, exceptRental: string) {
  if (!itemIds.length) return [];
  return all<{ id: string; number: number; pickup_date: string; item_id: string; status: string }>(
    `SELECT r.id, r.number, r.pickup_date, ri.item_id, r.status FROM rentals r JOIN rental_items ri ON ri.rental_id = r.id
     WHERE ri.item_id IN (${itemIds.map(() => "?").join(",")}) AND r.id != ? AND r.status IN ('request','confirmed') AND r.pickup_date >= ?
     ORDER BY r.pickup_date LIMIT 5`,
    ...itemIds, exceptRental, fromDate,
  );
}
/** Rentals still holding these items past their return date (late). */
export async function lateHolders(itemIds: string[], today: string, exceptRental: string) {
  if (!itemIds.length) return [];
  return all<{ id: string; number: number; return_date: string; item_id: string }>(
    `SELECT r.id, r.number, r.return_date, ri.item_id FROM rentals r JOIN rental_items ri ON ri.rental_id = r.id
     WHERE ri.item_id IN (${itemIds.map(() => "?").join(",")}) AND r.id != ? AND r.status = 'picked_up' AND r.return_date < ?`,
    ...itemIds, exceptRental, today,
  );
}

/* ───────────── Rental lines ───────────── */
/**
 * Statements that make the rental's pieces exactly `lines`: removed pieces go, kept pieces keep
 * their handover/return notes and get the new price, new pieces are added.
 */
export async function replaceLinesStmts(rentalId: string, lines: { item_id: string; price: number; list_price: number }[]): Promise<Stmt[]> {
  const d = await db();
  const ids = lines.map((l) => l.item_id);
  return [
    d.prepare(`DELETE FROM rental_items WHERE rental_id = ? AND item_id NOT IN (${ids.map(() => "?").join(",")})`).bind(rentalId, ...ids),
    ...lines.map((l) => d.prepare(
      `INSERT INTO rental_items (rental_id, item_id, price, list_price) VALUES (?,?,?,?)
       ON CONFLICT(rental_id, item_id) DO UPDATE SET price = excluded.price, list_price = excluded.list_price`,
    ).bind(rentalId, l.item_id, l.price, l.list_price)),
  ];
}
