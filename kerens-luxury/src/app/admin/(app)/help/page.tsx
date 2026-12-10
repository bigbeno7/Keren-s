import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { Card, PageTitle } from "@/components/admin/ui";
import { helpGroups, helpGuides } from "@/lib/help";

export const metadata = { title: "עזרה ומדריכים" };

export default async function HelpPage() {
  await requireAdmin();
  return (
    <>
      <PageTitle title="עזרה ומדריכים" sub="מדריך קצר לכל משימה — צעד אחר צעד" />
      {helpGroups.map((g) => (
        <section key={g.id} className="mt-6 first-of-type:mt-0">
          <h2 className="mb-2.5 text-[1.05rem]">{g.he}</h2>
          <ul className="space-y-2">
            {helpGuides.filter((h) => h.group === g.id).map((h) => (
              <li key={h.slug}>
                <Link href={`/admin/help/${h.slug}`}>
                  <Card className="flex items-center justify-between gap-3 py-3 active:bg-cream">
                    <span className="min-w-0">
                      <span className="block text-[0.98rem]">{h.title}</span>
                      <span className="block text-[0.85rem] text-taupe">{h.goal}</span>
                    </span>
                    <span aria-hidden className="shrink-0 text-taupe">←</span>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-8 text-[0.8rem] text-taupe">התמונות במדריכים צולמו בעותק בדיקה עם נתונים לדוגמה — אין בהן פרטים של לקוחות אמיתיות.</p>
    </>
  );
}
