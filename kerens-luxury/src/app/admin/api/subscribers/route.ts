import { isAdmin } from "@/server/auth";
import { listSubscribers } from "@/server/repo";

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** GET → the mailing list as CSV (UTF-8 with BOM so Excel shows Hebrew), for Mailchimp / Brevo / Excel. */
export async function GET() {
  if (!(await isAdmin())) return new Response("צריך להתחבר", { status: 401 });
  const rows = await listSubscribers();
  const csv = [
    "email,name,phone,source,consent_date",
    ...rows.map((r) => [r.email, r.name, r.phone, r.source, r.consent_at.slice(0, 10)].map(cell).join(",")),
  ].join("\r\n");
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
  return new Response("﻿" + csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="kerens-mailing-list-${date}.csv"`,
      "cache-control": "no-store",
    },
  });
}
