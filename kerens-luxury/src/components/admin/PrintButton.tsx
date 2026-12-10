"use client";

import { Printer } from "lucide-react";
import { btnGhost } from "./ui";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className={btnGhost}><Printer className="h-4 w-4" strokeWidth={1.4} /> הדפסה / PDF</button>;
}
