/** Shared text search for the admin (client and server safe). */

/** Digits only; +972 / 972 becomes a leading 0 — the way phones are stored. */
export const normPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  if (d.startsWith("972")) return "0" + d.slice(3);
  return d;
};

const fold = (s: string) => s.toLowerCase().replace(/[֑-ׇ]/g, "").replace(/\s+/g, " ").trim();

/**
 * Does a customer match the search box? Name by every typed word (any order), phone by digits
 * (with or without +972). A name-only query never matches on phone.
 */
export function matchCustomer(c: { name: string; phone: string }, q: string) {
  const t = fold(q);
  if (!t) return true;
  const digits = normPhone(q);
  if (digits.length >= 2 && /^[\d\s+()-]+$/.test(q.trim())) return normPhone(c.phone).includes(digits);
  const name = fold(c.name);
  return t.split(" ").every((w) => name.includes(w));
}

/** The first matches for a search box, or the newest few when it is empty. */
export function searchCustomers<T extends { name: string; phone: string }>(list: T[], q: string, max = 8) {
  return q.trim() ? list.filter((c) => matchCustomer(c, q)).slice(0, max) : list.slice(0, 6);
}
