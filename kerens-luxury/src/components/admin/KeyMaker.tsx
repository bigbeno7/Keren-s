"use client";

import { useState } from "react";
import { Copy, KeyRound, Check } from "lucide-react";
import { btnGhost } from "./ui";
import { cn } from "@/lib/format";

/** Makes a random key in this browser. It is never sent to the site: it is pasted into Cloudflare and into the client. */
export function KeyMaker() {
  const [key, setKey] = useState("");
  const [copied, setCopied] = useState(false);
  const make = () => {
    const b = crypto.getRandomValues(new Uint8Array(36));
    setKey("kmc_" + btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
    setCopied(false);
  };
  return (
    <div>
      <button type="button" onClick={make} className={cn(btnGhost, "w-full")}><KeyRound strokeWidth={1.4} className="h-5 w-5" /> יצירת מפתח חדש</button>
      {key && (
        <div className="mt-3 rounded-xl bg-cream p-3">
          <p dir="ltr" className="break-all font-mono text-[0.85rem] select-all">{key}</p>
          <button type="button" onClick={async () => { await navigator.clipboard.writeText(key); setCopied(true); }} className="mt-2 inline-flex items-center gap-1.5 text-[0.88rem] underline">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "הועתק" : "העתקה"}
          </button>
          <p className="mt-2 text-[0.8rem] text-taupe">המפתח נוצר בטלפון הזה ולא נשמר באתר. מדביקים אותו ב-Cloudflare ובחיבור עצמו, ולא שולחים אותו בצ׳אט. אחרי שסוגרים את המסך הוא לא יוצג שוב.</p>
        </div>
      )}
    </div>
  );
}
