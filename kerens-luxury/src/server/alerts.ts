import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { brand } from "@/config/brand";
import { getInternal } from "./repo";

/**
 * A short email to Keren when something new waits for her in the admin app.
 * It says only what kind of thing happened: no names, phones or details, so nothing private sits in
 * a mailbox. Sent through Cloudflare Email Routing (binding EMAIL in wrangler.jsonc), which delivers
 * only to an address verified in the Cloudflare account. The address itself is kept in the database
 * (Settings → התראות), never in the repo. No address or no binding = no email, and nothing breaks.
 */
export type AlertKind = "request" | "inquiry" | "booked" | "cancelled" | "lend" | "test";

const TEXT: Record<AlertKind, { subject: string; line: string; path: string }> = {
  request: { subject: "בקשת השכרה חדשה באתר", line: "לקוחה שלחה בקשת השכרה מהאתר.", path: "/admin/rentals" },
  inquiry: { subject: "פנייה חדשה מהאתר", line: "לקוחה מילאה את טופס המדידה באתר.", path: "/admin/leads" },
  booked: { subject: "נקבעה מדידה", line: "לקוחה בחרה מועד למדידה או שינתה אותו.", path: "/admin/leads" },
  cancelled: { subject: "מדידה בוטלה", line: "לקוחה ביטלה את המדידה שלה. המועד התפנה.", path: "/admin/leads" },
  lend: { subject: "הצעה חדשה ב״השכירי דרכנו״", line: "מישהי מציעה פריט להשכרה.", path: "/admin/leads" },
  test: { subject: "בדיקת התראות", line: "ההתראות עובדות. מכאן תקבלי מייל על כל פנייה חדשה מהאתר.", path: "/admin" },
};

export async function sendAlert(kind: AlertKind): Promise<{ ok: true } | { ok: false; error: string }> {
  const to = await getInternal("alert_email");
  if (!to) return { ok: false, error: "עוד לא הוגדרה כתובת להתראות" };
  const { env } = await getCloudflareContext({ async: true });
  const mail = (env as CloudflareEnv).EMAIL;
  if (!mail) return { ok: false, error: "שליחת המייל עוד לא מחוברת בשרת" };
  const t = TEXT[kind];
  try {
    await mail.send({
      from: { name: brand.nameAscii, email: `alerts@${new URL(brand.siteUrl).hostname}` },
      to,
      subject: `${brand.nameAscii}: ${t.subject}`,
      text: `${t.line}\n\nלפרטים ולתשובה: ${brand.siteUrl}${t.path}\n`,
    });
    return { ok: true };
  } catch (e) {
    console.error("alert not sent", kind, e instanceof Error ? e.message : "");
    return { ok: false, error: "המייל לא נשלח. כנראה הכתובת עוד לא אושרה ב-Cloudflare (Email Routing)." };
  }
}

/** Fire and forget: the visitor never waits for the email, and a failed email never fails her request. */
export async function alertKeren(kind: AlertKind) {
  const job = sendAlert(kind).then(() => undefined, () => undefined);
  try {
    (await getCloudflareContext({ async: true })).ctx.waitUntil(job);
  } catch {
    await job; // no Workers context (local build)
  }
}
