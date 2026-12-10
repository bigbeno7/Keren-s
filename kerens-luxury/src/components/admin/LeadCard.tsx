import Link from "next/link";
import { leadIsUnseen, type LeadFull } from "@/server/repo";
import { leadStatus } from "./labels";
import { Card, Chip } from "./ui";
import { formatDate } from "@/lib/rental";
import { formatFitting } from "@/lib/fitting";
import { cn } from "@/lib/format";

/** `now` = Israel local "YYYY-MM-DDTHH:MM", to flag fittings that already happened. */
export function LeadCard({ l, now }: { l: LeadFull; now?: string }) {
  const img = l.pieces.find((p) => p.images[0])?.images[0];
  const past = l.status === "fitting" && !!now && l.fitting_at < now;
  return (
    <Link href={`/admin/leads/${l.id}`} className="block">
      <Card className="flex gap-3 py-3">
        <div className="h-[68px] w-[54px] shrink-0 overflow-hidden rounded-lg bg-cream">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && <img src={`${img}?w=640`} alt="" className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 truncate text-[0.95rem]">
              {leadIsUnseen(l) && <span aria-label="חדש" className="h-2 w-2 shrink-0 rounded-full bg-[#b4553a]" />}
              {l.customer?.name ?? "—"}
            </span>
            <Chip tone={leadStatus[l.status].tone}>{leadStatus[l.status].he}</Chip>
          </div>
          {l.fitting_at && l.status === "fitting" && (
            <p className={cn("mt-0.5 text-[0.88rem]", past ? "text-[#7a3a24]" : "text-mocha")}>
              מדידה {formatFitting(l.fitting_at)}{past && " · עברה, מה הוחלט?"}
            </p>
          )}
          {l.customer_action && leadIsUnseen(l) && <p className="mt-0.5 truncate text-[0.85rem] text-[#2f4560]">{l.customer_action}</p>}
          <p className="mt-0.5 truncate text-[0.85rem] text-taupe">
            {[l.event_date && `אירוע ${formatDate(l.event_date)}`, l.wanted].filter(Boolean).join(" · ") || "אין פרטים עדיין"}
          </p>
        </div>
      </Card>
    </Link>
  );
}
