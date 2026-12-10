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

/** Free slots from `now` (Israel local "YYYY-MM-DDTHH:MM") for `days` days, minus booked ones; at least 2 hours ahead. */
export function freeSlots(rules: FittingRules, now: string, booked: string[], days = 21) {
  const taken = new Set(booked);
  const today = now.slice(0, 10);
  const nowMin = toMin(now.slice(11, 16));
  const out: { date: string; times: string[] }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDaysISO(today, i);
    if (!rules.days.includes(new Date(`${date}T00:00:00Z`).getUTCDay())) continue;
    const times: string[] = [];
    for (const [a, b] of rules.ranges) {
      for (let m = a; m + rules.slot <= b; m += rules.slot) {
        if (i === 0 && m < nowMin + 120) continue;
        const at = `${date}T${hhmm(m)}`;
        if (!taken.has(at)) times.push(hhmm(m));
      }
    }
    if (times.length) out.push({ date, times });
  }
  return out;
}
export const slotRangeEnd = (now: string, days = 21) => addDaysISO(now.slice(0, 10), days + 1);
