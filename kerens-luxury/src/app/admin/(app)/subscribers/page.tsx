import { requireAdmin } from "@/server/auth";
import { Download } from "lucide-react";
import { listSubscribers } from "@/server/repo";
import { Card, Empty, PageTitle, btnGhost } from "@/components/admin/ui";
import { RemoveSubscriber } from "@/components/admin/RemoveSubscriber";
import { formatDate } from "@/lib/rental";
import { cn } from "@/lib/format";

export const metadata = { title: "רשימת תפוצה" };

export default async function SubscribersPage() {
  await requireAdmin();
  const subs = await listSubscribers();
  return (
    <>
      <PageTitle title="רשימת תפוצה" sub={`${subs.length} כתובות · רק מי שאישרה לקבל עדכונים`} />
      {subs.length > 0 && (
        <a href="/admin/api/subscribers" className={cn(btnGhost, "mb-4 w-full")}><Download strokeWidth={1.4} className="h-4 w-4" /> הורדה כקובץ (Excel / Mailchimp)</a>
      )}
      {subs.length === 0 ? (
        <Empty title="הרשימה עוד ריקה">
          <p>כתובות נוספות כאן כשלקוחה נרשמת למכתב החודשי באתר, מסמנת הסכמה בטופס המדידה, או כשמסמנים הסכמה בכרטיס הלקוחה.</p>
        </Empty>
      ) : (
        <ul className="space-y-2">
          {subs.map((s) => (
            <li key={s.email}>
              <Card className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <bdi dir="ltr" className="truncate text-[0.95rem]">{s.email}</bdi>
                  <RemoveSubscriber email={s.email} />
                </div>
                <p className="mt-0.5 text-[0.85rem] text-taupe">{[s.name, s.source, formatDate(s.consent_at.slice(0, 10))].filter(Boolean).join(" · ")}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-[0.82rem] text-taupe">לפי החוק, שולחים דיוור רק למי שהסכימה, ובכל מייל צריך קישור להסרה. כלי דיוור כמו Mailchimp או Brevo מוסיפים אותו לבד. מי שביקשה להסיר: לוחצים &quot;הסרה&quot; גם כאן.</p>
    </>
  );
}
