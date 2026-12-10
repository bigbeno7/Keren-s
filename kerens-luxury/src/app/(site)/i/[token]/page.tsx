import type { Metadata } from "next";
import Link from "next/link";
import { getLeadByToken } from "@/server/repo";
import { fittingSlots } from "@/app/(site)/actions";
import { PersonalView } from "@/components/PersonalView";
import { brand } from "@/config/brand";

// A private page per inquiry: never indexed, never cached.
export const metadata: Metadata = { title: "המדידה שלך", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PersonalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const l = await getLeadByToken(token);
  if (!l || !l.customer) {
    return (
      <div className="px-6 pt-[calc(64px+34px+4rem)] pb-24 text-center md:pt-[calc(76px+34px+6rem)]">
        <h1 className="display text-[2.2rem]">הקישור לא נמצא</h1>
        <p className="mt-3 text-mocha">אולי הוא הועתק חלקית. אפשר לכתוב לקרן בוואטסאפ, או לקבוע מדידה כאן:</p>
        <Link href="/fitting" className="btn-primary mt-8 inline-flex">קביעת מדידה</Link>
      </div>
    );
  }
  const slots = l.status === "new" || l.status === "fitting" ? await fittingSlots(token) : [];
  return (
    <PersonalView
      token={token}
      firstName={l.customer.name.split(" ")[0]}
      name={l.customer.name}
      phone={l.customer.phone}
      status={l.status}
      fittingAt={l.status === "fitting" ? l.fitting_at : ""}
      eventDate={l.event_date}
      wanted={l.wanted}
      slots={slots}
      whatsapp={brand.whatsappIntl}
    />
  );
}
