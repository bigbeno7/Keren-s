"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Card, btnPrimary, btnGhost } from "@/components/admin/ui";

/** A screen failed to load (weak connection, server hiccup): a calm way back instead of a blank error. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <Card className="mt-6 space-y-4 py-8 text-center">
      <p className="display text-[1.4rem]">משהו השתבש בטעינת המסך</p>
      <p className="text-[0.95rem] text-mocha">אולי החיבור לאינטרנט חלש כרגע. מה שכבר נשמר — שמור.</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => reset()} className={btnPrimary}>נסי שוב</button>
        <Link href="/admin" className={btnGhost}>לדף הראשי</Link>
      </div>
    </Card>
  );
}
