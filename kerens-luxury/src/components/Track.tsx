"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { firstInTab, hit } from "@/lib/hit";

/** Counts visits, viewed pieces and taps on WhatsApp links. Anonymous (see lib/hit.ts). */
export function Track() {
  const path = usePathname();
  useEffect(() => {
    if (firstInTab()) hit("visit");
    const item = path.match(/^\/product\/item-([a-z0-9]+)$/)?.[1];
    if (item) hit("item", item);
  }, [path]);
  useEffect(() => {
    const on = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('a[href^="https://wa.me/"]')) hit("whatsapp");
    };
    document.addEventListener("click", on);
    return () => document.removeEventListener("click", on);
  }, []);
  return null;
}
