import "server-only";
import { depositOf, type RentalFull } from "./repo";
import { buildContractSnapshot } from "@/lib/contract";

/** Freezes a rental as the contract the customer signs. */
export function contractSnapshotFor(r: RentalFull, charges: { kind: string; amount: number; note: string }[]) {
  return buildContractSnapshot({
    number: r.number,
    customer: { name: r.customer?.name ?? "", phone: r.customer?.phone ?? "" },
    event_date: r.event_date, pickup_date: r.pickup_date, return_date: r.return_date,
    lines: r.lines.map((l) => ({
      item_id: l.item_id, title: l.item?.title ?? "", size: l.item?.size ?? "",
      list_price: l.list_price || l.price, price: l.price, condition_out: l.condition_out, notes_out: l.notes_out, value: l.item?.value ?? 0,
    })),
    set_discount: r.set_discount, extra_days: r.extra_days, extra_day_fee: r.extra_day_fee,
    adjustment: r.adjustment, adjustment_note: r.adjustment_note, total: r.total, credit_used: r.credit_used,
    deposit: depositOf(r), charges: charges.map((c) => ({ kind: c.kind, amount: c.amount, note: c.note })),
  });
}
