import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { siteStats } from "@/server/stats";
import { Card, PageTitle } from "@/components/admin/ui";
import { cn } from "@/lib/format";

export const metadata = { title: "כניסות לאתר" };

const HE: Record<string, string> = { instagram: "אינסטגרם", tiktok: "טיקטוק", facebook: "פייסבוק", google: "גוגל", whatsapp: "וואטסאפ", other: "אתר אחר", direct: "ישירות" };

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin();
  const days = (await searchParams).days === "30" ? 30 : 7;
  const s = await siteStats(days);
  const sum = (k: "visit" | "whatsapp" | "request") => s.sources.reduce((t, x) => t + x[k], 0);
  return (
    <>
      <PageTitle title="כניסות לאתר" />
      <div className="mb-4 flex gap-2">
        {[7, 30].map((d) => (
          <Link key={d} href={`/admin/stats?days=${d}`} aria-current={d === days ? "page" : undefined} className={cn("inline-flex h-11 items-center rounded-full border px-4 text-[0.9rem]", d === days ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>{d} ימים</Link>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {([["כניסות", "visit"], ["לחיצות וואטסאפ", "whatsapp"], ["טפסים שנשלחו", "request"]] as const).map(([he, k]) => (
          <Card key={k} className="text-center"><p className="display text-[1.8rem] tabular-nums">{sum(k)}</p><p className="text-[0.8rem] text-taupe">{he}</p></Card>
        ))}
      </div>
      <h2 className="mt-7 mb-2.5 text-[1.05rem]">מאיפה הגיעו</h2>
      {s.sources.length === 0 ? <p className="text-[0.92rem] text-taupe">עוד אין נתונים לתקופה הזאת.</p> : (
        <Card>
          <table className="w-full text-[0.92rem]">
            <thead><tr className="text-[0.8rem] text-taupe"><th className="pb-2 text-start font-normal">מקור</th><th className="pb-2 font-normal">כניסות</th><th className="pb-2 font-normal">וואטסאפ</th><th className="pb-2 font-normal">טפסים</th></tr></thead>
            <tbody>
              {s.sources.map((x) => (
                <tr key={x.source} className="border-t border-espresso/8"><td className="py-2.5">{HE[x.source] ?? x.source}</td>{[x.visit, x.whatsapp, x.request].map((n, i) => <td key={i} className="py-2.5 text-center tabular-nums">{n}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {s.items.length > 0 && (
        <>
          <h2 className="mt-7 mb-2.5 text-[1.05rem]">הפריטים שהסתכלו עליהם הכי הרבה</h2>
          <ul className="space-y-2">
            {s.items.map((i) => (
              <li key={i.id}>
                <Link href={`/admin/items/${i.id}`}><Card className="flex items-center gap-3 py-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {i.image && <img src={`${i.image}?w=640`} alt="" className="h-12 w-10 rounded-md object-cover" />}
                  <span className="flex-1 text-[0.92rem]">{i.title}</span>
                  <span className="tabular-nums">{i.n}</span>
                </Card></Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-6 text-[0.82rem] leading-relaxed text-taupe">הספירה אנונימית, בלי עוגיות ובלי זיהוי של הגולשות. הכניסות שלך כשאת מחוברת לניהול לא נספרות. כדי לדעת איזה פרסום עבד, מוסיפים לקישור ‎?utm_source=instagram או ‎?utm_source=tiktok.</p>
    </>
  );
}
