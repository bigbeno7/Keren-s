"use client";

import { useEffect, useRef } from "react";
import { alertCls } from "./ui";
import { cn } from "@/lib/format";

/**
 * An error under a form or action. Read out (role=alert) and scrolled into view, because on a
 * phone it often appears below the fold of a long form.
 */
export function Alert({ children, className, watch }: { children: React.ReactNode; className?: string; watch?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = watch ?? (typeof children === "string" ? children : "");
  useEffect(() => { ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [key]);
  return <div ref={ref} role="alert" className={cn(alertCls, className)}>{children}</div>;
}
