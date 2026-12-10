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
      <span className="mb-1.5 block text-[0.9rem] text-mocha">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.82rem] text-taupe">{hint}</span>}
    </label>
  );
}

export function Chip({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.8rem] whitespace-nowrap", tone)}>{children}</span>;
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-espresso/8 bg-white p-4 shadow-[0_1px_2px_rgba(42,29,21,0.04)]", className)}>{children}</div>;
}

export function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div>
        <h1 className="display text-[1.9rem] leading-tight">{title}</h1>
        {sub && <p className="mt-0.5 text-[0.92rem] text-taupe">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function AddButton({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-espresso px-4 text-[0.95rem] text-ivory active:opacity-80">
      <span className="text-lg leading-none">+</span> {label}
    </Link>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-espresso/20 px-6 py-12 text-center">
      <p className="display text-[1.3rem]">{title}</p>
      {children && <div className="mt-2 text-[0.95rem] text-mocha">{children}</div>}
    </div>
  );
}

/** Full-height sheet over the page (phone first). Presentational: the caller owns `open`. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex flex-col bg-ivory">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-espresso/8 px-4 pt-[env(safe-area-inset-top)]">
        <p className="text-[1.05rem]">{title}</p>
        <button type="button" onClick={onClose} className="h-11 px-2 text-[0.95rem] text-mocha underline underline-offset-4">סגירה</button>
      </div>
      <div className="mx-auto w-full max-w-xl flex-1 space-y-4 overflow-y-auto px-4 py-4">{children}</div>
      {footer && <div className="mx-auto w-full max-w-xl shrink-0 border-t border-espresso/8 bg-ivory px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">{footer}</div>}
    </div>
  );
}

/** One-choice chips (big tap targets). */
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; he: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={cn("h-11 rounded-full border px-4 text-[0.92rem]", value === o.id ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>
          {o.he}
        </button>
      ))}
    </div>
  );
}

export const alertCls = "rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]";
export const okCls = "rounded-xl bg-[#e3e9dd] px-4 py-3 text-[0.9rem] text-[#3d5230]";
export const noteCls = "rounded-xl bg-[#f3e3c3] px-4 py-3 text-[0.9rem] text-[#6b4a12]";

/** Filter tab / chip (a link): 44px high. */
export const tabCls = (on: boolean) =>
  cn("flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[0.92rem] whitespace-nowrap", on ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white");

/** A plain GET search box (works without JavaScript); `keep` = other query params to carry along. */
export function SearchBox({ q, placeholder, keep = {} }: { q: string; placeholder: string; keep?: Record<string, string> }) {
  return (
    <form role="search" className="mb-4 flex gap-2">
      {Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input name="q" defaultValue={q} type="search" enterKeyHint="search" placeholder={placeholder} aria-label={placeholder} className={inputCls} />
      {q && <Link href={`?${new URLSearchParams(keep)}`} className="inline-flex h-12 shrink-0 items-center px-3 text-[0.9rem] text-mocha underline underline-offset-4">ניקוי</Link>}
    </form>
  );
}
