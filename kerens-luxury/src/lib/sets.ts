/**
 * Full-outfit pricing. Pieces of one suit/set can be rented alone at their own price; when every
 * piece of a set is in the same request and the set has a lower "full outfit" price, that price is
 * spread across its pieces (proportionally, whole shekels). Shared by the site, the bag and the server.
 */
export interface SetLine {
  id: string;
  price: number;
  /** Set key (empty = not part of a set) */
  set: string;
  /** How many pieces the full set has */
  setSize: number;
  /** Full-outfit price (0 = no special price) */
  setPrice: number;
}

export function applySetPrices<T extends SetLine>(lines: T[]): (T & { final: number })[] {
  const out = lines.map((l) => ({ ...l, final: l.price }));
  const groups = new Map<string, typeof out>();
  for (const l of out) if (l.set && l.setPrice > 0) groups.set(l.set, [...(groups.get(l.set) ?? []), l]);
  for (const g of groups.values()) {
    if (g.length < g[0].setSize) continue;
    const sum = g.reduce((s, l) => s + l.price, 0);
    const target = g[0].setPrice;
    if (!(target > 0 && target < sum)) continue;
    let left = target;
    g.forEach((l, i) => {
      l.final = i === g.length - 1 ? left : Math.round((l.price * target) / sum);
      left -= l.final;
    });
  }
  return out;
}

export const setSavings = (lines: { price: number; final: number }[]) => lines.reduce((s, l) => s + l.price - l.final, 0);

/**
 * How many pieces each set has — the one rule used by the admin form, the site and the server:
 * every piece that is not archived counts (a draft piece is still part of the outfit, so the
 * full-outfit price needs it too).
 */
export function setSizes(items: { set_id: string; status?: string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) if (i.set_id && i.status !== "archived") out[i.set_id] = (out[i.set_id] ?? 0) + 1;
  return out;
}
