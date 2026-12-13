import Link from "next/link";
import Image from "next/image";
import { requireAdmin } from "@/server/auth";
import { listModels } from "@/server/connect";
import { all } from "@/server/db";
import { AddButton, Card, Chip, Empty, PageTitle } from "@/components/admin/ui";
import { HouseModelsImport } from "@/components/admin/HouseModelsImport";

export const metadata = { title: "House Models" };

export default async function ModelsPage() {
  await requireAdmin();
  const [models, uses, refRows] = await Promise.all([
    listModels(),
    all<{ model_id: string; n: number }>("SELECT model_id, COUNT(*) AS n FROM media_assets WHERE model_id != '' AND status != 'rejected' GROUP BY model_id"),
    all<{ model_id: string; status: string; n: number }>("SELECT model_id, status, COUNT(*) AS n FROM house_model_refs WHERE status != 'rejected' GROUP BY model_id, status"),
  ]);
  const refCount = (id: string, st?: string) => refRows.filter((r) => r.model_id === id && (!st || r.status === st)).reduce((a, r) => a + r.n, 0);
  const used = Object.fromEntries(uses.map((u) => [u.model_id, u.n]));
  return (
    <>
      <PageTitle title="House Models" sub="נבחרת הדוגמניות הקבועה של KEREN'S (דמויות AI)" action={<AddButton href="/admin/models/new" label="דוגמנית" />} />
      <p className="mb-4 text-[0.88rem] leading-relaxed text-taupe">
        לכל דוגמנית יש מזהה קבוע (KR-HM-…), תמונת פנים, תמונת גוף מלא ותמונות רפרנס. ChatGPT ו-Claude רואים אותן דרך Media Connect, כדי שכל תמונה וסרטון של אותה דוגמנית ייראו כמו אותה אישה.
      </p>
      <HouseModelsImport />
      {models.length === 0 ? (
        <Empty title="עוד אין דוגמניות">מוסיפים דוגמנית עם שם, תמונת פנים ותמונת גוף מלא.</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {models.map((m) => (
            <li key={m.id}>
              <Link href={`/admin/models/${m.id}`}>
                <Card className="overflow-hidden p-0">
                  <div className="relative aspect-[4/5] bg-cream">
                    {(m.face || m.body) && <Image src={`${m.face || m.body}?w=640`} alt="" fill sizes="50vw" className="object-cover" unoptimized />}
                  </div>
                  <div className="p-3">
                    <p className="text-[0.98rem]">{m.name}{m.name_en ? <span className="text-taupe"> · {m.name_en}</span> : null}</p>
                    <p dir="ltr" className="text-right text-[0.78rem] text-taupe">{m.id}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {!m.active && <Chip tone="bg-cream text-taupe">לא פעילה</Chip>}
                      {m.registry ? (
                        <>
                          <Chip tone="bg-cream text-mocha">{refCount(m.id, "anchor")} עוגנים</Chip>
                          {refCount(m.id, "candidate") > 0 && <Chip tone="bg-[#f3e3c3] text-[#6b4a12]">{refCount(m.id, "candidate")} מועמדות</Chip>}
                        </>
                      ) : (
                        <Chip tone="bg-cream text-mocha">{m.refs.length + (m.face ? 1 : 0) + (m.body ? 1 : 0)} תמונות</Chip>
                      )}
                      {used[m.id] ? <Chip tone="bg-[#e3e9dd] text-[#3d5230]">{used[m.id]} מדיה</Chip> : null}
                    </div>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/admin/connect" className="mt-6 block text-center text-[0.9rem] text-taupe underline underline-offset-4">Media Connect — החיבור ל-ChatGPT ול-Claude</Link>
    </>
  );
}
