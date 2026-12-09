"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, Check, Undo2 } from "lucide-react";
import type { RentalFull, RentalStatus, PaymentStatus } from "@/server/repo";
import { updateRentalAction } from "@/app/admin/actions";
import { brand, rental as terms } from "@/config/brand";
import { formatDate } from "@/lib/rental";
import { formatPrice, cn } from "@/lib/format";
import { waTo } from "./wa";
import { PayQRButton } from "./PayQR";
import { Card, btnPrimary, btnGhost, inputCls } from "./ui";

export function RentalActions({ r, paymentLink, paymentNote }: { r: RentalFull; paymentLink: string; paymentNote: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [paid, setPaid] = useState(String(r.paid || ""));
  const first = r.customer?.name.split(" ")[0] ?? "";
  const items = r.lines.map((l) => l.item?.title).filter(Boolean).join(", ");
  const due = Math.max(0, r.total - r.paid);

  const act = (patch: Parameters<typeof updateRentalAction>[1]) =>
    start(async () => {
      setError(null);
      const res = await updateRentalAction(r.id, patch);
      if (!res.ok) setError(res.error);
      router.refresh();
    });

  const openWA = (text: string, then?: () => void) => {
    const link = r.customer?.phone ? waTo(r.customer.phone, text) : null;
    if (!link) { setError("ללקוחה אין מספר טלפון"); return; }
    window.open(link, "_blank", "noopener");
    then?.();
  };

  const payText = [
    `היי ${first}, כאן קרן מ-${brand.name} 🤍`,
    `לשריון ${items} לאירוע ב${formatDate(r.event_date)}:`,
    `סכום לתשלום: ${formatPrice(due)}`,
    paymentLink ? `${/bit(pay)?\.co\.il/.test(paymentLink) ? "לתשלום בביט" : "לתשלום"}: ${paymentLink}` : "",
    // No link and no note in Settings → pay by phone number (works in both bit and PayBox).
    paymentNote || (!paymentLink ? `אפשר לשלם בביט או בפייבוקס למספר ${brand.whatsapp} (קרן)` : ""),
    `ביטול מלא אפשרי בתוך ${terms.freeCancelHours} שעות מהשריון.`,
  ].filter(Boolean).join("\n");
  const pickupText = `היי ${first}, תזכורת: איסוף ${items} ב${formatDate(r.pickup_date)}. בעת האיסוף נלקחת מסגרת ביטחון בגובה ${formatPrice(r.total)}. מחכה לך! ${brand.name}`;
  const returnText = `היי ${first}, מקווה שהיה אירוע מושלם 🤍 תזכורת: החזרה ב${formatDate(r.return_date)} בין ${terms.returnWindowHe}. בלי לכבס — הניקוי עלינו. ${brand.name}`;

  const next: { to: RentalStatus; he: string }[] = {
    request: [{ to: "confirmed" as RentalStatus, he: "אישור ושריון" }],
    confirmed: [{ to: "picked_up" as RentalStatus, he: "הפריטים נאספו" }],
    picked_up: [{ to: "returned" as RentalStatus, he: "הפריטים הוחזרו" }],
    returned: [],
    cancelled: [],
  }[r.status];
  const closed = r.status === "returned" || r.status === "cancelled";
  // One step back, for a tap by mistake.
  const restoreTo = (["request", "confirmed", "picked_up"].includes(r.prev_status ?? "") ? r.prev_status : "confirmed") as RentalStatus;
  const back: { to: RentalStatus; he: string } | null = ({
    request: null,
    confirmed: r.source === "site" ? { to: "request" as RentalStatus, he: "ביטול האישור (חזרה לבקשה)" } : null,
    picked_up: { to: "confirmed" as RentalStatus, he: "ביטול: הפריטים עוד לא נאספו" },
    returned: { to: "picked_up" as RentalStatus, he: "ביטול: הפריטים עוד לא הוחזרו" },
    cancelled: { to: restoreTo, he: "שחזור ההשכרה" },
  } as Record<RentalStatus, { to: RentalStatus; he: string } | null>)[r.status];
  const undoBtn = back && (
    <button type="button" disabled={pending} onClick={() => act({ status: back.to })} className="flex w-full items-center justify-center gap-1.5 py-2 text-[0.92rem] text-mocha">
      <Undo2 strokeWidth={1.5} className="h-4 w-4" /> {back.he}
    </button>
  );

  return (
    <div className="space-y-4">
      {!closed && (
        <Card className="space-y-2">
          <p className="text-[0.9rem] text-mocha">סטטוס</p>
          {next.map((n) => (
            <button key={n.to} type="button" disabled={pending} onClick={() => act({ status: n.to })} className={cn(btnPrimary, "w-full")}>
              <Check className="h-4 w-4" /> {n.he}
            </button>
          ))}
          {(r.status === "confirmed" || r.status === "picked_up") && (
            <label className="flex items-center gap-3 rounded-xl bg-cream px-4 py-3 text-[0.9rem]">
              <input type="checkbox" checked={!!r.deposit_held} onChange={(e) => act({ deposit_held: e.target.checked })} className="h-5 w-5 accent-[#2a1d15]" />
              נלקחה מסגרת ביטחון ({formatPrice(r.total)})
            </label>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {r.status === "confirmed" && <button type="button" onClick={() => openWA(pickupText)} className={btnGhost}><MessageCircle className="h-4 w-4" strokeWidth={1.4} /> תזכורת איסוף</button>}
            {r.status === "picked_up" && <button type="button" onClick={() => openWA(returnText)} className={btnGhost}><MessageCircle className="h-4 w-4" strokeWidth={1.4} /> תזכורת החזרה</button>}
            <button type="button" disabled={pending} onClick={() => confirm(r.status === "request" ? "לדחות את הבקשה?" : "לבטל את ההשכרה?") && act({ status: "cancelled" })} className={cn(btnGhost, "text-[#9a4a33]")}>
              {r.status === "request" ? "דחיית הבקשה" : "ביטול השכרה"}
            </button>
          </div>
          {undoBtn}
        </Card>
      )}
      {closed && undoBtn && <Card className="py-2">{undoBtn}</Card>}

      <Card className="space-y-3">
        <div className="flex items-baseline justify-between">
          <p className="text-[0.9rem] text-mocha">תשלום</p>
          <p className="text-[0.92rem] tabular-nums">שולם {formatPrice(r.paid)} מתוך {formatPrice(r.total)}</p>
        </div>
        {r.payment_status !== "paid" && r.status !== "cancelled" && (
          <>
            <button type="button" onClick={() => openWA(payText, () => r.payment_status === "unpaid" && act({ payment_status: "requested" as PaymentStatus }))} className={cn(btnPrimary, "w-full")}>
              <MessageCircle className="h-4 w-4" strokeWidth={1.4} /> שליחת בקשת תשלום · {formatPrice(due)}
            </button>
            {paymentLink && <PayQRButton link={paymentLink} amount={due} className="w-full" />}
            {!paymentLink && !paymentNote && <p className="text-[0.85rem] text-taupe">ההודעה מבקשת תשלום בביט או בפייבוקס למספר {brand.whatsapp}. אפשר לשנות בהגדרות ← בקשות תשלום.</p>}
            <div className="flex gap-2">
              <input value={paid} onChange={(e) => setPaid(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder={String(r.total)} dir="ltr" className={cn(inputCls, "flex-1")} aria-label="סכום ששולם" />
              <button type="button" disabled={pending} onClick={() => {
                const amount = paid === "" ? r.total : Number(paid);
                act({ paid: amount, payment_status: amount >= r.total ? "paid" : "requested" });
              }} className={btnGhost}>עדכון ששולם</button>
            </div>
          </>
        )}
        {r.payment_status === "paid" && <p className="rounded-xl bg-[#e3e9dd] px-4 py-3 text-[0.9rem] text-[#3d5230]">שולם במלואו ✓</p>}
        {(r.paid > 0 || r.payment_status !== "unpaid") && (
          <button type="button" disabled={pending} onClick={() => confirm("לאפס את התשלום? (שולם 0, לא שולם)") && act({ paid: 0, payment_status: "unpaid" })} className="flex w-full items-center justify-center gap-1.5 py-1 text-[0.9rem] text-taupe">
            <Undo2 strokeWidth={1.5} className="h-3.5 w-3.5" /> איפוס התשלום
          </button>
        )}
      </Card>
      {error && <p role="alert" className="rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">{error}</p>}
    </div>
  );
}
