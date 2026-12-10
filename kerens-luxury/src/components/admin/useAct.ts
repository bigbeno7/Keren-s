"use client";

import { useState, useTransition } from "react";
import { useRouter, unstable_rethrow } from "next/navigation";

type R = { ok: true; data?: unknown } | { ok: false; error: string };

export const NET_ERROR = "אין חיבור לשרת. הפעולה לא נשמרה, נסי שוב.";

/**
 * Calls a server action and never throws: a dropped connection (weak signal in the shop) becomes
 * `{ ok: false, error: NET_ERROR }` instead of taking the whole screen down. Next's own control
 * flow (a redirect from the action) is passed through.
 */
export async function runAction<T>(fn: () => Promise<T>): Promise<T | { ok: false; error: string; dup?: undefined; confirm?: undefined }> {
  try {
    const r = await fn();
    // An action that redirected resolves without a value.
    return (r ?? { ok: true }) as T;
  } catch (e) {
    unstable_rethrow(e);
    console.error(e);
    return { ok: false, error: NET_ERROR };
  }
}

/** Runs a server action, shows its error, refreshes the page on success. */
export function useAct() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<R>, then?: (r: R & { ok: true }) => void) =>
    start(async () => {
      setError(null);
      const r = await runAction(fn);
      if (!r.ok) { setError(r.error); return; }
      then?.(r);
      router.refresh();
    });
  return { act, pending, error, setError };
}
