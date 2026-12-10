"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type R = { ok: true; data?: unknown } | { ok: false; error: string };

/** Runs a server action, shows its error, refreshes the page on success. */
export function useAct() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<R>, then?: (r: R & { ok: true }) => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) { setError(r.error); return; }
      then?.(r);
      router.refresh();
    });
  return { act, pending, error, setError };
}
