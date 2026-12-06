import Link from "next/link";
import { cn } from "@/lib/format";

export const inputCls =
  "h-12 w-full rounded-xl border border-espresso/15 bg-white px-4 text-[1rem] text-espresso placeholder:text-taupe/70 focus:border-espresso focus:outline-none";
export const btnPrimary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-espresso px-5 text-[0.95rem] text-ivory transition-opacity active:opacity-80 disabled:opacity-40";
export const btnGhost =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-espresso/15 bg-white px-5 text-[0.95rem] text-espresso active:bg-cream disabled:opacity-40";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[0.82rem] text-mocha">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.75rem] text-taupe">{hint}</span>}
    </label>
  );
}

export function Chip({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.72rem] whitespace-nowrap", tone)}>{children}</span>;
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-espresso/8 bg-white p-4 shadow-[0_1px_2px_rgba(42,29,21,0.04)]", className)}>{children}</div>;
}

export function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div>
        <h1 className="display text-[1.9rem] leading-tight">{title}</h1>
        {sub && <p className="mt-0.5 text-[0.85rem] text-taupe">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function AddButton({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-espresso px-4 text-[0.88rem] text-ivory active:opacity-80">
      <span className="text-lg leading-none">+</span> {label}
    </Link>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-espresso/20 px-6 py-12 text-center">
      <p className="display text-[1.3rem]">{title}</p>
      {children && <div className="mt-2 text-[0.88rem] text-mocha">{children}</div>}
    </div>
  );
}
