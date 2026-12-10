import Link from "next/link";
import type { RentalFull } from "@/server/repo";
import { rentalStatus, paymentStatus } from "./labels";
import { Card, Chip } from "./ui";
import { formatDate, daysBetween } from "@/lib/rental";
import { contractStateHe } from "@/lib/contract";
import { formatPrice, cn } from "@/lib/format";

export function RentalCard({ r, show = "event", today, note }: {
  r: RentalFull;
  show?: "event" | "pickup" | "return" | "late" | "noshow";
  /** Needed for "late" / "noshow" */
  today?: string;
  /** Extra warning line (e.g. who is waiting for the piece) */
  note?: string;
}) {
  const late = show === "late" && today ? daysBetween(r.return_date, today) : 0;
  const date =
    show === "pickup" ? `איסוף ${formatDate(r.pickup_date)}`
    : show === "return" ? `החזרה ${formatDate(r.return_date)}`
    : show === "late" ? `היה אמור לחזור ${formatDate(r.return_date)} · ${late} ${late === 1 ? "יום" : "ימים"} באיחור`
    : show === "noshow" ? `לא נאסף · האיסוף היה ${formatDate(r.pickup_date)}`
    : formatDate(r.event_date);
  const img = r.lines.find((l) => l.item?.images[0])?.item?.images[0];
  const warn = show === "late" || show === "noshow";
  const contract = r.status === "confirmed" && r.contract.state !== "signed" && r.contract.state !== "paper" ? contractStateHe[r.contract.state] : null;
  return (
    <Link href={`/admin/rentals/${r.id}`} className="block">
      <Card className={cn("flex gap-3 py-3", warn && "border-[#b4553a]/40 bg-[#fdf6f3]")}>
        <div className="h-[68px] w-[54px] shrink-0 overflow-hidden rounded-lg bg-cream">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && <img src={`${img}?w=640`} alt="" className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[0.95rem]">{r.customer?.name ?? "—"}</span>
            {warn ? <Chip tone="bg-[#f4dcd3] text-[#7a3a24]">{show === "late" ? "באיחור" : "לא נאסף"}</Chip> : <Chip tone={rentalStatus[r.status].tone}>{rentalStatus[r.status].he}</Chip>}
          </div>
          <p className={cn("mt-0.5 text-[0.88rem]", warn ? "text-[#7a3a24]" : "text-mocha")}>{date}</p>
          <div className="mt-1 flex items-center justify-between gap-2 text-[0.85rem] text-taupe">
            <span className="truncate">{r.lines.map((l) => l.item?.title).filter(Boolean).join(", ")}</span>
            <span className="flex shrink-0 items-center gap-1.5 tabular-nums">{formatPrice(r.total)} <Chip tone={paymentStatus[r.payment_status].tone}>{paymentStatus[r.payment_status].he}</Chip></span>
          </div>
          {(contract || r.charges > 0) && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {contract && <Chip tone={contract.tone}>{contract.he}</Chip>}
              {r.charges > 0 && <Chip tone="bg-[#f3e3c3] text-[#6b4a12]">חיובים נוספים {formatPrice(r.charges)}</Chip>}
            </div>
          )}
          {note && <p className="mt-1.5 text-[0.82rem] text-[#7a3a24]">{note}</p>}
        </div>
      </Card>
    </Link>
  );
}
