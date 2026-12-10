/**
 * Fitting slots in the showroom, from Keren's settings:
 *  fitting_days  "0,1,2,3,4"            weekdays (0 = Sunday)
 *  fitting_hours "10:00-14:00,17:00-20:00"
 *  fitting_slot  "60"                    minutes per fitting
 * Times are Israel local "YYYY-MM-DDTHH:MM", the same form as leads.fitting_at.
 */
export const FITTING_DEFAULTS = { fitting_days: "0,1,2,3,4", fitting_hours: "10:00-14:00,17:00-20:00", fitting_slot: "60" };

export interface FittingRules { days: number[]; ranges: [number, number][]; slot: number }

const toMin = (t: string) => { const m = t.match(/^(\d{1,2}):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : NaN; };
const hhmm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

export function parseRules(s: { fitting_days?: string; fitting_hours?: string; fitting_slot?: string }): FittingRules {
  const days = (s.fitting_days ?? "").split(",").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  const ranges = (s.fitting_hours ?? "").split(",").map((r) => r.trim().split("-").map((x) => toMin(x.trim())))
    .filter((r): r is [number, number] => r.length === 2 && r.every(Number.isFinite) && r[0] < r[1]);
  const slot = Math.min(180, Math.max(15, Math.round(Number(s.fitting_slot) || 60)));
  return { days, ranges, slot };
}
export function validHours(s: string) {
  return s.split(",").every((r) => { const [a, b] = r.trim().split("-").map((x) => toMin(x.trim())); return Number.isFinite(a) && Number.isFinite(b) && a < b; });
}

const addDaysISO = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export interface FittingBlock { date: string; start: string; end: string }
/** Minutes [from, to) a block closes on its date; a block without hours closes the whole day. */
export const blockRange = (b: FittingBlock): [number, number] =>
  b.start && b.end ? [toMin(b.start), toMin(b.end)] : [0, 24 * 60];

/** Does a fitting at minute m (lasting `slot`) overlap any booked start time on the same day? */
export function overlapsBooked(m: number, slot: number, bookedMin: number[]) {
  return bookedMin.some((b) => b > m - slot && b < m + slot);
}

/**
 * Free slots from `now` (Israel local "YYYY-MM-DDTHH:MM") for `days` days; at least 2 hours ahead.
 * A slot is taken when any booked fitting (also an off-grid one, e.g. 10:30) overlaps it, or a
 * closed day / hours (fitting_blocks) covers part of it.
 */
export function freeSlots(rules: FittingRules, now: string, booked: string[], days = 21, blocks: FittingBlock[] = []) {
  const byDay = new Map<string, number[]>();
  for (const b of booked) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b)) continue;
    const d = b.slice(0, 10);
    byDay.set(d, [...(byDay.get(d) ?? []), toMin(b.slice(11, 16))]);
  }
  const today = now.slice(0, 10);
  const nowMin = toMin(now.slice(11, 16));
  const out: { date: string; times: string[] }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDaysISO(today, i);
    if (!rules.days.includes(new Date(`${date}T00:00:00Z`).getUTCDay())) continue;
    const closed = blocks.filter((b) => b.date === date).map(blockRange);
    const taken = byDay.get(date) ?? [];
    const times: string[] = [];
    for (const [a, b] of rules.ranges) {
      for (let m = a; m + rules.slot <= b; m += rules.slot) {
        if (i === 0 && m < nowMin + 120) continue;
        if (closed.some(([f, t]) => m < t && m + rules.slot > f)) continue;
        if (!overlapsBooked(m, rules.slot, taken)) times.push(hhmm(m));
      }
    }
    if (times.length) out.push({ date, times });
  }
  return out;
}
export const slotRangeEnd = (now: string, days = 21) => addDaysISO(now.slice(0, 10), days + 1);

/** "YYYY-MM-DDTHH:MM" ± minutes (same form; fittings never cross midnight in practice, but this handles it). */
export function shiftAt(at: string, minutes: number) {
  const d = new Date(`${at}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString().slice(0, 16);
}
/** Is the fitting at `at` inside any closed block? */
export function isBlocked(at: string, slot: number, blocks: FittingBlock[]) {
  const m = toMin(at.slice(11, 16));
  return blocks.some((b) => b.date === at.slice(0, 10) && (([f, t]) => m < t && m + slot > f)(blockRange(b)));
}
export { toMin, hhmm };
