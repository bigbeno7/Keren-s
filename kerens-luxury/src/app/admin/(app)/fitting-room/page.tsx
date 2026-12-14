import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { adminList, tryonSettings, KEEP_DAYS } from "@/server/tryon";
import { listItems } from "@/server/repo";
import { Card, PageTitle } from "@/components/admin/ui";
import { waTo } from "@/components/admin/wa";

export const metadata = { title: "תא המדידה" };

const when = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Who used the fitting room and what she tried on. Photos are private and deleted after KEEP_DAYS. */
export default async function FittingRoomAdmin() {
  await requireAdmin();
  const [{ sessions, images, usedToday }, cfg, items] = await Promise.all([adminList(), tryonSettings(), listItems()]);
  const title = Object.fromEntries(items.map((i) => [i.id, i.title]));
  return (
    <>
      <PageTitle title="תא המדידה" sub={`${cfg.on ? "פתוח באתר" : "סגור ללקוחות (רק את יכולה לנסות)"} · היום ${usedToday} מתוך ${cfg.daily} הדמיות`} />
      <p className="mb-4 text-[0.88rem] text-taupe">
        התמונות נמחקות אוטומטית אחרי {KEEP_DAYS} יום. הגדרות ומגבלות: <Link href="/admin/settings" className="underline underline-offset-4">הגדרות</Link> · <Link href="/fitting-room" className="underline underline-offset-4">לתא המדידה באתר</Link>
      </p>
      {sessions.length === 0 && <p className="text-taupe">עוד אף אחת לא נכנסה.</p>}
      <ul className="space-y-3">
        {sessions.map((s) => {
          const mine = images.filter((i) => i.session_id === s.id);
          const wa = waTo(s.phone, `היי ${s.name.split(" ")[0]}, כאן קרן מ-KEREN'S 🤍 ראיתי שמדדת אצלנו בתא המדידה — אשמח לעזור. רוצה לקבוע מדידה אמיתית בשואורום?`);
          return (
            <li key={s.id}>
              <Card className="space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[1.02rem]">{s.name}</span>
                  <span className="text-[0.82rem] text-taupe">{when(s.last_at)}</span>
                </div>
                <p className="text-[0.88rem] text-mocha">
                  {wa ? <a href={wa} target="_blank" rel="noopener" className="underline underline-offset-4" dir="ltr">{s.phone}</a> : <bdi dir="ltr">{s.phone}</bdi>}
                  {" · "}גובה {s.height} · מידה {s.usual_size} · {s.images} הדמיות{s.marketing ? " · מאשרת עדכונים" : ""}
                </p>
                {mine.length > 0 && (
                  <ul className="grid grid-cols-3 gap-2">
                    {mine.map((i) => (
                      <li key={i.id}>
                        <a href={`/api/fit/img/${i.id}`} target="_blank" rel="noopener" className="block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/fit/img/${i.id}`} alt="" className="aspect-[4/5] w-full rounded-lg object-cover" loading="lazy" />
                        </a>
                        <span className="mt-0.5 block truncate text-[0.72rem] text-taupe">{(JSON.parse(i.item_ids) as string[]).map((x) => title[x] ?? x).join(" + ")}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
