import { brand } from "@/config/brand";
import { formatDate } from "./rental";

/** Fittings are stored as Israel local time "YYYY-MM-DDTHH:MM". */
export const splitFitting = (at: string) => ({ date: at.slice(0, 10), time: at.slice(11, 16) });

export function formatFitting(at: string) {
  if (!at) return "";
  const { date, time } = splitFitting(at);
  return `${formatDate(date)} · ${time}`;
}

/** "Add to Google Calendar" link for a one-hour fitting in the showroom. */
export function fittingCalendarLink(at: string, name: string, details: string) {
  const { date, time } = splitFitting(at);
  const [h, m] = time.split(":").map(Number);
  const start = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m));
  const end = new Date(start.getTime() + 60 * 60_000);
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").slice(0, 15); // floating local time, read in ctz
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `מדידה · ${name}`,
    dates: `${stamp(start)}/${stamp(end)}`,
    ctz: "Asia/Jerusalem",
    details,
    location: `${brand.name} · ${brand.cityEn}`,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** WhatsApp text confirming the fitting to the customer. */
export function fittingMessage(firstName: string, at: string) {
  return `היי ${firstName} 🤍 מחכה לך למדידה ב${formatFitting(at)} בשואורום של ${brand.name} ביד בנימין. אם משהו משתנה, רק תכתבי לי. קרן`;
}

/** Now in Israel as "YYYY-MM-DDTHH:MM", comparable with stored fitting times. */
export function nowIL() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
