"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Check, X } from "lucide-react";
import type { Product } from "@/data/types";
import { rental } from "@/config/brand";
import { addDays, formatDate, isBooked, pickupDate, returnDate, todayISO } from "@/lib/rental";
import { formatPrice, cn } from "@/lib/format";
import { useStore } from "./Store";

/** Event date + pickup option. Shared by the whole rental request (stored in Store). */
export function RentalPicker({ p }: { p?: Product }) {
  const { eventDate, setEventDate, extraDays, setExtraDays } = useStore();
  // min date is computed on the client only, to keep SSR output stable
  const [min, setMin] = useState<string | undefined>();
  useEffect(() => setMin(addDays(todayISO(), 1)), []);

  const past = !!(eventDate && min && eventDate < min);
  const booked = !!(p && eventDate && !past && isBooked(p, eventDate, extraDays));

  return (
    <div className="space-y-5">
      <label className="block">
        <span className="flex items-center gap-2 text-[0.85rem] text-taupe">
          <CalendarDays strokeWidth={1.25} className="h-4 w-4" /> תאריך האירוע
        </span>
        <input
          type="date"
          value={eventDate}
          min={min}
          onChange={(e) => setEventDate(e.target.value)}
          className="mt-2 h-14 w-full appearance-none border border-espresso/20 bg-[#fbf8f3] px-4 text-right text-[1.05rem] transition-colors duration-500 focus:border-espresso focus:outline-none"
          aria-describedby="rental-status"
        />
      </label>

      <div id="rental-status" aria-live="polite" className="text-[0.88rem]">
        {!eventDate && <p className="text-taupe">בחרי תאריך כדי לבדוק זמינות.</p>}
        {past && <p className="text-[#9a6650]">אפשר לשריין החל ממחר.</p>}
        {eventDate && !past && p && (
          booked ? (
            <p className="flex items-center gap-2 text-[#9a6650]">
              <X strokeWidth={1.5} className="h-4 w-4" /> הפריט משוריין בתאריך הזה. נסי תאריך אחר, או דברי איתנו על חלופה.
            </p>
          ) : (
            <p className="flex items-center gap-2 text-espresso">
              <Check strokeWidth={1.5} className="h-4 w-4 text-champagne" /> פנוי בתאריך הזה
            </p>
          )
        )}
      </div>

      <fieldset>
        <legend className="text-[0.85rem] text-taupe">איסוף</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: rental.maxExtraDays + 1 }, (_, n) => (
            <button
              key={n}
              type="button"
              aria-pressed={extraDays === n}
              onClick={() => setExtraDays(n)}
              className={cn(
                "flex min-h-[56px] flex-col items-center justify-center gap-0.5 border px-2 py-2 text-[0.84rem] leading-tight transition-colors duration-500",
                extraDays === n ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-[#fbf8f3] hover:border-espresso",
              )}
            >
              <span>{n === 0 ? "ערב לפני" : `${n === 1 ? "יום" : `${n} ימים`} מוקדם`}</span>
              <span className={cn("tabular-nums", extraDays === n ? "text-ivory/70" : "text-taupe")}>
                {n === 0 ? "כלול" : `+${formatPrice(n * rental.extraDayFee)}`}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      {eventDate && !past && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-s-2 border-champagne bg-linen/70 px-4 py-3 text-[0.86rem]">
          <dt className="text-taupe">איסוף</dt>
          <dd>{formatDate(pickupDate(eventDate, extraDays))}</dd>
          <dt className="text-taupe">החזרה</dt>
          <dd>{formatDate(returnDate(eventDate))}, <bdi dir="ltr">{rental.returnWindowHe}</bdi></dd>
        </dl>
      )}
    </div>
  );
}

export const useRentalAvailability = (p: Product) => {
  const { eventDate } = useStore();
  return { eventDate, booked: !!eventDate && isBooked(p, eventDate) };
};
