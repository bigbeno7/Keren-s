"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { runAction } from "./useAct";
import { decideRefAction } from "@/app/admin/connect-actions";

/** Approve or reject a candidate reference view. Anchors have no buttons: they never change. */
export function RefDecision({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async (d: "approved" | "rejected" | "candidate") => {
    if (d === "approved" && !confirm("לאשר את התמונה כרפרנס זהות? ChatGPT ישתמש בה יחד עם תמונות העוגן.")) return;
    setBusy(true); setError(null);
    const r = await runAction(() => decideRefAction(id, d));
    setBusy(false);
    if (!r.ok) setError(r.error); else router.refresh();
  };
  const b = "rounded-full border border-espresso/15 px-2.5 py-1 text-[0.78rem] disabled:opacity-50";
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {status === "candidate" && <button type="button" disabled={busy} onClick={() => go("approved")} className={b}>אישור</button>}
      {status === "candidate" && <button type="button" disabled={busy} onClick={() => go("rejected")} className={b}>דחייה</button>}
      {(status === "approved" || status === "rejected") && <button type="button" disabled={busy} onClick={() => go("candidate")} className={b}>החזרה למועמד</button>}
      {error && <p className="w-full text-[0.78rem] text-[#a04a2c]">{error}</p>}
    </div>
  );
}
