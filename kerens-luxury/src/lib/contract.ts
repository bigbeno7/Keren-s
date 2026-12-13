import { rental as terms } from "@/config/brand";
import { TERMS_VERSION, termsSections, type TermsSection } from "./terms";

/**
 * The rental contract the customer signs on her phone (/c/<token>). A contract is a frozen
 * snapshot: later edits to the rental never change what she signed. When the rental changes in a
 * way that matters (dates, pieces, prices, condition at handover, hold), its fingerprint no longer
 * matches and the contract needs signing again.
 * DRAFT: the wording is pending Keren's confirmation and her lawyer's review.
 */

export const conditionOutHe: Record<string, string> = { excellent: "מצוין", good: "טוב", flaw: "פגם קיים" };
export const conditionInHe: Record<string, string> = {
  ok: "תקין", cleaning: "לניקוי", stain: "כתם", damage: "נזק", missing: "חסר חלק", zipper: "רוכסן",
};
/** Item condition (catalog) → the handover chip it starts on. */
export const conditionOutFromItem = (c: string) => (c === "very-good" || c === "vintage" ? "good" : "excellent");

export interface ContractLineInput {
  item_id: string;
  title: string;
  size: string;
  list_price: number;
  price: number;
  condition_out: string;
  notes_out: string;
  /** Replacement value (loss, theft, damage beyond repair). Absent in contracts issued before 2026-12-13. */
  value?: number;
}
export interface ContractInput {
  number: number;
  customer: { name: string; phone: string };
  event_date: string;
  pickup_date: string;
  return_date: string;
  lines: ContractLineInput[];
  set_discount: number;
  extra_days: number;
  extra_day_fee: number;
  adjustment: number;
  adjustment_note: string;
  total: number;
  credit_used: number;
  deposit: number;
  charges: { kind: string; amount: number; note: string }[];
}

export interface ContractSnapshot extends ContractInput {
  version: string;
  /** Contracts issued before the final wording carry true */
  draft: boolean;
  return_window: string;
  full: number;
  extras: number;
  terms: TermsSection[];
  fp: string;
}

/**
 * The handover condition the customer has to agree to: only a recorded flaw or a note. A clean
 * handover ("excellent" / "good", no note) adds nothing to what she signed before pickup, so it does
 * not send the contract back for signing.
 */
const conditionKey = (condition: string, notes: string) => (condition === "flaw" || notes.trim() ? [condition, notes.trim()] : "");

/** Short hash of what the customer agrees to (FNV-1a over a stable JSON). */
export function contractFingerprint(c: Omit<ContractInput, "number" | "customer" | "charges">) {
  const key = JSON.stringify([
    c.event_date, c.pickup_date, c.return_date,
    [...c.lines].sort((a, b) => a.item_id.localeCompare(b.item_id)).map((l) => [l.item_id, l.price, conditionKey(l.condition_out ?? "", l.notes_out ?? "")]),
    c.total, c.credit_used, c.deposit, c.adjustment,
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

export function buildContractSnapshot(c: ContractInput): ContractSnapshot {
  const full = c.lines.reduce((s, l) => s + (l.list_price || l.price), 0);
  return {
    ...c,
    version: TERMS_VERSION,
    draft: false,
    return_window: terms.returnWindowHe,
    full,
    extras: c.extra_days * c.extra_day_fee * c.lines.length,
    terms: termsSections(),
    fp: contractFingerprint(c),
  };
}

/**
 * Fingerprint of a stored contract, recomputed from its snapshot (not the hash saved with it), so
 * contracts issued under an older fingerprint rule are compared by the same rule as the rental.
 */
export function snapshotFingerprint(snapshot: string) {
  try {
    const s = JSON.parse(snapshot) as Partial<ContractSnapshot>;
    if (!s.lines || !s.event_date) return s.fp ?? "";
    return contractFingerprint(s as ContractSnapshot);
  } catch {
    return "";
  }
}

/** Name check for signing: same letters, ignoring spaces, punctuation and Hebrew/Latin case. */
export function namesMatch(typed: string, onFile: string) {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}]/gu, "");
  const a = norm(typed), b = norm(onFile);
  if (a.length < 2 || !b) return false;
  if (a === b || (a.length >= 4 && (a.includes(b) || b.includes(a)))) return true;
  // First name + family name in either order, or just the full first name when that is all we have.
  const words = (s: string) => s.toLowerCase().split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, "")).filter(Boolean);
  const ta = words(typed), tb = words(onFile);
  return (tb.length > 0 && tb.every((w) => ta.includes(w))) || (ta.length >= 2 && ta.every((w) => tb.includes(w)));
}

export type ContractState = "none" | "pending" | "signed" | "paper" | "stale_pending" | "stale_signed";
export const contractStateHe: Record<ContractState, { he: string; tone: string }> = {
  none: { he: "חוזה: לא נשלח", tone: "bg-linen text-mocha" },
  pending: { he: "חוזה: ממתין לחתימה", tone: "bg-[#f3e3c3] text-[#6b4a12]" },
  signed: { he: "חוזה: נחתם ✓", tone: "bg-[#e3e9dd] text-[#3d5230]" },
  paper: { he: "חוזה נייר נחתם ✓", tone: "bg-[#e3e9dd] text-[#3d5230]" },
  stale_pending: { he: "חוזה: לא מעודכן — להפיק מחדש", tone: "bg-[#f4dcd3] text-[#7a3a24]" },
  stale_signed: { he: "חוזה: דורש חתימה מחדש", tone: "bg-[#f4dcd3] text-[#7a3a24]" },
};
