"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { QrCode, X } from "lucide-react";
import { formatPrice, cn } from "@/lib/format";
import { btnGhost } from "./ui";

/** Button that opens a full-screen payment QR for the customer to scan in the showroom. */
export function PayQRButton({ link, amount, className }: { link: string; amount?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const [svg, setSvg] = useState("");

  useEffect(() => {
    if (!open || svg) return;
    QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#2a1d15", light: "#00000000" } }).then(setSvg);
  }, [open, link, svg]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(btnGhost, className)}>
        <QrCode className="h-4 w-4" strokeWidth={1.4} /> הצגת QR לתשלום
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="QR לתשלום" className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-ivory px-6 safe-bottom" onClick={() => setOpen(false)}>
          <button type="button" aria-label="סגירה" onClick={() => setOpen(false)} className="absolute top-5 left-5 grid h-11 w-11 place-items-center rounded-full bg-cream text-espresso">
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
          <p className="latin text-[0.8rem] tracking-[0.35em] text-taupe">KEREN&apos;S</p>
          <p className="mt-3 text-[1.5rem]">סורקים ומשלמים בביט</p>
          {amount ? <p className="mt-1 text-[2.4rem] tabular-nums">{formatPrice(amount)}</p> : null}
          <div className="mt-6 w-full max-w-[18rem] rounded-3xl bg-white p-6 shadow-[0_10px_40px_-12px_rgba(42,29,21,0.25)]">
            <div className="aspect-square w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
          <p className="mt-6 text-[0.9rem] text-taupe">פותחים את המצלמה ומכוונים לקוד</p>
        </div>
      )}
    </>
  );
}
