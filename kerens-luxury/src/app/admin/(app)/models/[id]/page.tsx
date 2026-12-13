import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { getModel } from "@/server/connect";
import { entryOf, listRefs, type ModelRef } from "@/server/house-models";
import { Card, Chip, PageTitle } from "@/components/admin/ui";
import { ModelForm } from "@/components/admin/ModelForm";
import { RefDecision } from "@/components/admin/RefDecision";

export const metadata = { title: "דוגמנית" };

const STATUS: Record<string, { he: string; tone: string }> = {
  anchor: { he: "עוגן · קבוע", tone: "bg-espresso text-ivory" },
  approved: { he: "מאושר", tone: "bg-[#e3e9dd] text-[#3d5230]" },
  candidate: { he: "מועמד – לא מאושר", tone: "bg-[#f3e3c3] text-[#6b4a12]" },
  rejected: { he: "נדחה", tone: "bg-cream text-taupe" },
};
const KIND: Record<string, string> = { face: "פנים", body: "גוף מלא", cover: "קאבר מקורי", runway: "פריים מקורי מהמסלול", view: "זווית", sheet: "גיליון זהות" };

function Refs({ title, refs }: { title: string; refs: ModelRef[] }) {
  if (!refs.length) return null;
  return (
    <Card>
      <p className="mb-3 text-[0.95rem]">{title}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {refs.map((r) => (
          <li key={r.id} className="text-[0.8rem]">
            <a href={r.src} target="_blank" rel="noreferrer" className="relative block aspect-[4/5] overflow-hidden rounded-lg bg-cream">
              <img src={`${r.src}?w=640`} alt={r.label} className="h-full w-full object-cover object-top" />
            </a>
            <div className="mt-1 flex flex-wrap gap-1"><Chip tone={STATUS[r.status]?.tone ?? ""}>{STATUS[r.status]?.he ?? r.status}</Chip><Chip tone="bg-cream text-mocha">{KIND[r.kind] ?? r.kind}</Chip></div>
            <p className="mt-0.5 leading-snug">{r.label}</p>
            <p dir="ltr" className="text-right text-taupe">{r.w}×{r.h} · {Math.round(r.bytes / 1024)} KB · sha {r.sha256.slice(0, 10)}…</p>
            {r.status !== "anchor" && <RefDecision id={r.id} status={r.status} />}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function ModelPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (id === "new") return (<><PageTitle title="דוגמנית חדשה" sub="House Models" /><ModelForm /></>);
  const m = await getModel(id);
  if (!m) notFound();
  const e = entryOf(m);
  if (!e) return (<><PageTitle title={m.name} sub={`House Models · ${m.id}`} /><ModelForm model={m} /></>);

  const refs = await listRefs(m.id);
  const txt = (k: string) => (typeof e[k] === "string" ? (e[k] as string) : "");
  return (
    <>
      <PageTitle title={`${m.name} · ${m.name_en}`} sub={`House Models · ${m.id}`} />
      <div className="space-y-4 pb-10">
        <Card className="space-y-2 text-[0.9rem]">
          <p className="text-[0.85rem] text-taupe">מזהה קבוע: <bdi dir="ltr">{m.id}</bdi> · גרסת זהות {txt("identity_version")}{txt("role") === "cover_model" ? " · דוגמנית הקאבר הראשית" : ""}</p>
          {txt("description_he") && <p>{txt("description_he")}</p>}
          {txt("editorial_direction_he") && <p className="text-mocha">{txt("editorial_direction_he")}</p>}
          {txt("identity_priority") && <p dir="ltr" className="text-left text-[0.82rem] text-taupe">{txt("identity_priority")}</p>}
          <p className="rounded-lg bg-cream/70 px-3 py-2 text-[0.82rem] text-mocha">
            הפרופיל נוצר מהרישום הרשמי. השם, המזהה ותמונות העוגן נעולים ואינם מוחלפים. תמונות מועמדות לא משמשות כמקור זהות עד שמאשרים אותן כאן.
          </p>
        </Card>
        <Refs title="תמונות עוגן — מקור הזהות הקבוע" refs={refs.filter((r) => r.status === "anchor")} />
        <Refs title="רפרנסים מאושרים" refs={refs.filter((r) => r.status === "approved")} />
        <Refs title="תמונות מועמדות — ממתינות לאישור" refs={refs.filter((r) => r.status === "candidate")} />
        <Refs title="נדחו" refs={refs.filter((r) => r.status === "rejected")} />
        {!refs.length && <Card><p className="text-[0.9rem] text-taupe">עוד לא נשמרו תמונות. מייבאים את חבילת הדוגמניות מעמוד House Models.</p></Card>}
      </div>
    </>
  );
}
