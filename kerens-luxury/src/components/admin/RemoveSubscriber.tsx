"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeSubscriberAction } from "@/app/admin/actions";

export function RemoveSubscriber({ email }: { email: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => { if (confirm(`להסיר את ${email} מרשימת התפוצה?`)) start(async () => { await removeSubscriberAction(email); router.refresh(); }); }}
      className="text-[0.85rem] text-taupe underline underline-offset-4"
    >
      הסרה
    </button>
  );
}
