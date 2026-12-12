import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { connectStatus, listJobs, listLog, pendingCounts, siteId, ACTOR_HE, LIMITS } from "@/server/connect";
import { listAllItems } from "@/server/repo";
import { brand } from "@/config/brand";
import { Card, Chip, PageTitle } from "@/components/admin/ui";
import { KeyMaker } from "@/components/admin/KeyMaker";

export const metadata = { title: "Media Connect" };

const when = (iso: string) => new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });
const JOB_HE: Record<string, [string, string]> = {
  done: ["נשמר כתצוגה מקדימה", "bg-[#e3e9dd] text-[#3d5230]"],
  duplicate: ["כבר קיים", "bg-cream text-mocha"],
  failed: ["נכשל", "bg-[#f4dcd3] text-[#7a3a24]"],
  running: ["בתהליך", "bg-[#f3e3c3] text-[#6b4a12]"],
};

function Url({ label, url }: { label: string; url: string }) {
  return (
    <div>
      <p className="text-[0.82rem] text-taupe">{label}</p>
      <p dir="ltr" className="break-all rounded-lg bg-cream px-3 py-2 font-mono text-[0.8rem] select-all">{url}</p>
    </div>
  );
}

export default async function ConnectPage() {
  await requireAdmin();
  const [st, jobs, log, pending, items] = await Promise.all([connectStatus(), listJobs(undefined, 20), listLog(60), pendingCounts(), listAllItems()]);
  const title = (id: string) => items.find((i) => i.id === id)?.title ?? siteId(id);
  const waiting = Object.entries(pending);
  const base = `${brand.siteUrl}/api/connect`;
  return (
    <>
      <PageTitle title="Media Connect" sub="החיבור המאובטח של ChatGPT ו-Claude למדיה של הפריטים" />
      <div className="space-y-4 pb-10">
        <Card>
          <p className="mb-2 text-[0.95rem]">מה החיבור מאפשר</p>
          <ul className="list-disc space-y-1 ps-5 text-[0.88rem] text-mocha">
            <li>לקרוא את הקולקציה, פרטי הפריטים, תמונות המקור ו-House Models.</li>
            <li>לייבא תמונות וסרטונים לפי מספר פריט — תמיד כתצוגה מקדימה בלבד.</li>
            <li>לבדוק סטטוס ייבוא ולקבל קישור לתצוגה מקדימה (תקף 14 יום).</li>
          </ul>
          <p className="mt-2 text-[0.85rem] text-taupe">אין לו אפשרות לפרסם, להסתיר, למחוק, לשנות מחירים או פרטי פריט, או לראות לקוחות, השכרות ופניות. פרסום — רק כאן, אצלכם. וידאו עד {LIMITS.videoBytes / 1048576}MB, תמונה עד {LIMITS.imageBytes / 1048576}MB.</p>
        </Card>

        <Card>
          <p className="mb-3 text-[0.95rem]">מצב המפתחות (ב-Cloudflare)</p>
          <ul className="space-y-2 text-[0.9rem]">
            <li className="flex items-center justify-between"><span>ChatGPT · <bdi dir="ltr" className="text-taupe">CONNECT_KEY_CHATGPT</bdi></span><Chip tone={st.chatgpt ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-cream text-taupe"}>{st.chatgpt ? "מוגדר" : "לא מוגדר"}</Chip></li>
            <li className="flex items-center justify-between"><span>Claude · <bdi dir="ltr" className="text-taupe">CONNECT_KEY_CLAUDE</bdi></span><Chip tone={st.claude ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-cream text-taupe"}>{st.claude ? "מוגדר" : "לא מוגדר"}</Chip></li>
          </ul>
          <p className="mt-3 text-[0.82rem] text-taupe">מקורות ייבוא מותרים: {st.allowedHosts ? <bdi dir="ltr">{st.allowedHosts}</bdi> : "כל כתובת https ציבורית (כתובות פנימיות, IP וקישורים עם סיסמה נחסמים)"}.</p>
          <div className="mt-4"><KeyMaker /></div>
        </Card>

        <Card className="space-y-3">
          <p className="text-[0.95rem]">כתובות החיבור</p>
          <Url label="MCP (ChatGPT / Claude)" url={`${base}/mcp`} />
          <Url label="REST API" url={`${base}/v1`} />
          <Url label="תיאור ה-API (OpenAPI)" url={`${base}/v1/openapi.json`} />
          <p className="text-[0.82rem] text-taupe">המפתח נשלח בכותרת <bdi dir="ltr">Authorization: Bearer …</bdi>. הוראות מלאות: social-kit/media-connect.</p>
        </Card>

        {waiting.length > 0 && (
          <Card>
            <p className="mb-2 text-[0.95rem]">ממתינים לאישור</p>
            <ul className="divide-y divide-espresso/8">
              {waiting.map(([id, n]) => (
                <li key={id}><Link href={`/admin/items/${id}/media`} className="flex items-center justify-between py-2.5 text-[0.9rem]"><span>{title(id)} <bdi dir="ltr" className="text-taupe">{siteId(id)}</bdi></span><Chip tone="bg-[#f3e3c3] text-[#6b4a12]">{n}</Chip></Link></li>
              ))}
            </ul>
          </Card>
        )}

        <Card>
          <p className="mb-2 text-[0.95rem]">ייבואים אחרונים</p>
          {!jobs.length && <p className="text-[0.88rem] text-taupe">עוד לא היו ייבואים.</p>}
          <ul className="divide-y divide-espresso/8">
            {jobs.map((j) => (
              <li key={j.id} className="py-2.5 text-[0.85rem]">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/admin/items/${j.item_id}/media`} className="truncate">{title(j.item_id)} · {j.kind === "video" ? "וידאו" : "תמונה"}</Link>
                  <Chip tone={JOB_HE[j.status]?.[1] ?? ""}>{JOB_HE[j.status]?.[0] ?? j.status}</Chip>
                </div>
                <p className="text-taupe">{ACTOR_HE[j.origin] ?? j.origin} · {when(j.created_at)}{j.error && ` · ${j.error}`}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <p className="mb-2 text-[0.95rem]">יומן פעולות</p>
          {!log.length && <p className="text-[0.88rem] text-taupe">היומן ריק.</p>}
          <ul className="space-y-1.5 text-[0.8rem]">
            {log.map((l) => (
              <li key={l.id} className={l.ok ? "text-mocha" : "text-[#7a3a24]"}>
                <bdi dir="ltr">{when(l.at)}</bdi> · {ACTOR_HE[l.actor] ?? l.actor} · <bdi dir="ltr">{l.action}</bdi>{l.item_id && <> · <bdi dir="ltr">{siteId(l.item_id)}</bdi></>}{!l.ok && " · נכשל"}
              </li>
            ))}
          </ul>
        </Card>
        <Link href="/admin/models" className="block text-center text-[0.9rem] underline underline-offset-4">House Models</Link>
      </div>
    </>
  );
}
