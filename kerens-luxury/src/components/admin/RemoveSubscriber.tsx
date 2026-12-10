"use client";

import { ask } from "./ConfirmSheet";
import { removeSubscriberAction } from "@/app/admin/actions";
import { useAct } from "./useAct";
import { Alert } from "./Alert";

export function RemoveSubscriber({ email }: { email: string }) {
  const { act, pending, error } = useAct();
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() => { void ask(`להסיר את ${email} מרשימת התפוצה?`).then((ok) => { if (ok) act(() => removeSubscriberAction(email)); }); }}
        className="inline-flex min-h-11 items-center px-3 text-[0.88rem] text-mocha underline underline-offset-4"
      >
        {pending ? "מסירה…" : "הסרה"}
      </button>
      {error && <Alert className="mt-1 px-3 py-2 text-[0.82rem]">{error}</Alert>}
    </span>
  );
}
