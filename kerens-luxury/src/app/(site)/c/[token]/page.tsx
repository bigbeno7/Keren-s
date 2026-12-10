import type { Metadata } from "next";
import { getContractByToken } from "@/server/rentals";
import { getRental, rentalFingerprint } from "@/server/repo";
import { ContractView } from "@/components/ContractView";
import { ContractSign } from "@/components/ContractSign";
import { snapshotFingerprint, type ContractSnapshot } from "@/lib/contract";

// A private page per contract: never indexed, never cached.
export const metadata: Metadata = { title: "חוזה השכרה", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function Message({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-6 pt-[calc(64px+34px+4rem)] pb-24 text-center md:pt-[calc(76px+34px+6rem)]">
      <h1 className="display text-[2.2rem]">{title}</h1>
      {children && <p className="mt-3 text-mocha">{children}</p>}
    </div>
  );
}

export default async function ContractPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await getContractByToken(token);
  if (!c) return <Message title="הקישור לא נמצא">אולי הוא הועתק חלקית. אפשר לכתוב לקרן בוואטסאפ.</Message>;
  let s: ContractSnapshot;
  try { s = JSON.parse(c.snapshot) as ContractSnapshot; } catch { return <Message title="החוזה לא נמצא" />; }
  if (c.superseded_at && !c.signed_at) return <Message title="החוזה הוחלף">קרן שלחה גרסה מעודכנת של החוזה. פתחי את הקישור האחרון שקיבלת, או כתבי לקרן.</Message>;
  const r = c.signed_at ? null : await getRental(c.rental_id);
  const stale = !c.signed_at && (!r || r.status === "cancelled" || rentalFingerprint(r, r.lines) !== snapshotFingerprint(c.snapshot));
  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <article className="mx-auto max-w-2xl px-6 py-12 md:py-20">
        <ContractView s={s} signed={c.signed_at ? { at: c.signed_at, name: c.signed_name } : undefined} />
        {c.signed_at ? (
          <p className="mt-8 bg-cream px-4 py-3 text-center text-mocha">החוזה נחתם. תודה! 🤍</p>
        ) : stale ? (
          <p className="mt-8 bg-cream px-4 py-3 text-center text-mocha">פרטי ההשכרה השתנו מאז שהחוזה נשלח. בקשי מקרן קישור מעודכן.</p>
        ) : (
          <ContractSign token={token} />
        )}
      </article>
    </div>
  );
}
