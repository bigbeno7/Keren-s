import type { RentalStatus, PaymentStatus, ItemStatus, LeadStatus } from "@/server/repo";

export const rentalStatus: Record<RentalStatus, { he: string; tone: string }> = {
  request: { he: "בקשה חדשה", tone: "bg-[#f3e3c3] text-[#6b4a12]" },
  confirmed: { he: "משוריין", tone: "bg-[#e3e9dd] text-[#3d5230]" },
  picked_up: { he: "אצל הלקוחה", tone: "bg-[#dfe6ef] text-[#2f4560]" },
  returned: { he: "הוחזר", tone: "bg-linen text-mocha" },
  cancelled: { he: "בוטל", tone: "bg-linen text-taupe line-through" },
};

export const paymentStatus: Record<PaymentStatus, { he: string; tone: string }> = {
  unpaid: { he: "לא שולם", tone: "bg-[#f4dcd3] text-[#7a3a24]" },
  requested: { he: "נשלחה בקשת תשלום", tone: "bg-[#f3e3c3] text-[#6b4a12]" },
  partial: { he: "שולם חלקית", tone: "bg-[#f3e3c3] text-[#6b4a12]" },
  paid: { he: "שולם", tone: "bg-[#e3e9dd] text-[#3d5230]" },
};

export const itemStatus: Record<ItemStatus, { he: string; tone: string }> = {
  draft: { he: "טיוטה", tone: "bg-linen text-mocha" },
  published: { he: "באתר", tone: "bg-[#e3e9dd] text-[#3d5230]" },
  archived: { he: "בארכיון", tone: "bg-linen text-taupe" },
};

export const leadStatus: Record<LeadStatus, { he: string; tone: string }> = {
  new: { he: "בקשר", tone: "bg-[#f3e3c3] text-[#6b4a12]" },
  fitting: { he: "נקבעה מדידה", tone: "bg-[#dfe6ef] text-[#2f4560]" },
  won: { he: "הפכה להשכרה", tone: "bg-[#e3e9dd] text-[#3d5230]" },
  lost: { he: "לא רלוונטי", tone: "bg-linen text-taupe" },
};

/** Where inquiries come from. */
export const leadSources = ["וואטסאפ", "אינסטגרם", "פייסבוק", "טלפון", "המלצה", "האתר", "אחר"] as const;
