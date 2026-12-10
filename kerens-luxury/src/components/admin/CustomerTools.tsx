"use client";

import { ask } from "./ConfirmSheet";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Customer } from "@/server/repo";
import { mergeCustomersAction, deleteCustomerAction } from "@/app/admin/actions";
import { searchCustomers } from "@/lib/search";
import { useAct } from "./useAct";
import { Alert } from "./Alert";
import { Card, inputCls, btnGhost, btnPrimary, noteCls } from "./ui";
import { cn } from "@/lib/format";

/**
 * Cleaning up: merge a duplicate card into this one (its rentals, inquiries and credit move here),
 * or delete this card when it has no history at all.
 */
export function CustomerTools({ customer, others, canDelete }: { customer: Customer; others: Customer[]; canDelete: boolean }) {
  const router = useRouter();
  const { act, pending, error } = useAct();
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<Customer | null>(null);
  const list = searchCustomers(others.filter((c) => c.id !== customer.id), q, 6);
  return (
    <details className="mt-8">
      <summary className="flex h-11 cursor-pointer items-center text-[0.95rem] text-mocha">כרטיס כפול? איחוד או מחיקה</summary>
      <Card className="mt-2 space-y-3">
        <p className="text-[0.9rem] text-mocha">איחוד: בחרי את הכרטיס הכפול. כל ההשכרות, הפניות והזיכוי שלו יעברו לכרטיס של {customer.name}, והכרטיס הכפול יימחק.</p>
        {pick ? (
          <div className={cn(noteCls, "space-y-2")}>
            <p>לאחד את <b>{pick.name}</b> <bdi dir="ltr">{pick.phone}</bdi> לתוך הכרטיס של <b>{customer.name}</b>? אי אפשר לבטל את האיחוד.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={pending} onClick={() => act(() => mergeCustomersAction(customer.id, pick.id), () => setPick(null))} className={btnPrimary}>{pending ? "מאחדת…" : "כן, לאחד"}</button>
              <button type="button" onClick={() => setPick(null)} className={btnGhost}>ביטול</button>
            </div>
          </div>
        ) : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="חיפוש הכרטיס הכפול לפי שם או טלפון" className={inputCls} />
            {q.trim() && (
              <ul className="divide-y divide-espresso/8">
                {list.length === 0 && <li className="py-3 text-[0.9rem] text-taupe">לא נמצאה לקוחה</li>}
                {list.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setPick(c)} className="flex min-h-11 w-full items-center justify-between py-2 text-start">
                      <span>{c.name}</span><bdi dir="ltr" className="text-[0.9rem] text-taupe">{c.phone}</bdi>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div className="border-t border-espresso/8 pt-3">
          {canDelete ? (
            <button type="button" disabled={pending} onClick={() => { void ask(`למחוק את הכרטיס של ${customer.name}? אין לה השכרות או פניות.`).then((ok) => { if (ok) act(() => deleteCustomerAction(customer.id), () => router.push("/admin/customers")); }); }} className={cn(btnGhost, "w-full text-[#7a3a24]")}>
              מחיקת הכרטיס
            </button>
          ) : (
            <p className="text-[0.85rem] text-taupe">לכרטיס יש היסטוריה, ולכן אין מחיקה — רק איחוד.</p>
          )}
        </div>
        {error && <Alert>{error}</Alert>}
      </Card>
    </details>
  );
}
