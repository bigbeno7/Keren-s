import Link from "next/link";
import type { RentalFull } from "@/server/repo";
import { rentalStatus, paymentStatus } from "./labels";
import { Card, Chip } from "./ui";
import { formatDate } from "@/lib/rental";
import { formatPrice } from "@/lib/format";

export function RentalCard({ r, show = "event" }: { r: RentalFull; show?: "event" | "pickup" | "return" }) {
  const date = show === "pickup" ? `איסוף ${formatDate(r.pickup_date)}` : show === "return" ? `החזרה ${formatDate(r.return_date)}` : formatDate(r.event_date);
  const img = r.lines.find((l) => l.item?.images[0])?.item?.images[0];
  return (
    <Link href={`/admin/rentals/${r.id}`} className="block">
      <Card className="flex gap-3 py-3">
        <div className="h-[68px] w-[54px] shrink-0 overflow-hidden rounded-lg bg-cream">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && <img src={`${img}?w=640`} alt="" className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[0.95rem]">{r.customer?.name ?? "—"}</span>
            <Chip tone={rentalStatus[r.status].tone}>{rentalStatus[r.status].he}</Chip>
          </div>
          <p className="mt-0.5 text-[0.88rem] text-mocha">{date}</p>
          <div className="mt-1 flex items-center justify-between gap-2 text-[0.85rem] text-taupe">
            <span className="truncate">{r.lines.map((l) => l.item?.title).filter(Boolean).join(", ")}</span>
            <span className="flex shrink-0 items-center gap-1.5 tabular-nums">{formatPrice(r.total)} <Chip tone={paymentStatus[r.payment_status].tone}>{paymentStatus[r.payment_status].he}</Chip></span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
