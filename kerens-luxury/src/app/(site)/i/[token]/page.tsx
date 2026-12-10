import type { Metadata } from "next";
import Link from "next/link";
import { getLeadByToken, getRental } from "@/server/repo";
import { fittingSlots, selfChangeState } from "@/app/(site)/actions";
import { formatDate } from "@/lib/rental";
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
  const open = l.status === "new" || l.status === "fitting";
  const fittingAt = l.status === "fitting" ? l.fitting_at : "";
  const [slots, change, r] = await Promise.all([
    open ? fittingSlots(token) : Promise.resolve([]),
    selfChangeState(fittingAt),
    l.rental_id ? getRental(l.rental_id) : Promise.resolve(null),
  ]);
  // What happened to the request she sent (instead of a fixed sentence).
  const request = r && r.customer_id === l.customer_id ? {
    request: "הבקשה שלך אצל קרן ומחכה לאישור. היא תחזור אלייך בוואטסאפ.",
    confirmed: `ההשכרה שלך מאושרת 🤍 איסוף ב${formatDate(r.pickup_date)}, החזרה ב${formatDate(r.return_date)}.`,
    picked_up: `הפריטים אצלך. החזרה ב${formatDate(r.return_date)}.`,
    returned: "הפריטים הוחזרו. תודה שבחרת בנו 🤍",
    cancelled: "הבקשה בוטלה. אפשר לבחור פריט אחר או לקבוע מדידה, או לכתוב לקרן.",
  }[r.status] : "";
  // Her name as she typed it on the site — never the name saved on file for that phone.
  const name = l.contact_name || l.customer.name;
  return (
    <PersonalView
      token={token}
      firstName={name.split(" ")[0]}
      name={name}
      phone={l.contact_name ? "" : l.customer.phone}
      status={l.status}
      fittingAt={fittingAt}
      past={change.past}
      locked={change.locked}
      cutoffHours={change.hours}
      request={request}
      eventDate={l.event_date}
      wanted={l.wanted}
      slots={slots}
      whatsapp={brand.whatsappIntl}
    />
  );
}
