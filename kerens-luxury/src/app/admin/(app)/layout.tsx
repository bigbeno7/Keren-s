import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { AdminNav } from "@/components/admin/AdminNav";
import { ConfirmHost } from "@/components/admin/ConfirmSheet";
import { countNewLeads } from "@/server/repo";
import { Wordmark } from "@/components/Wordmark";

export default async function AdminAppLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const newLeads = await countNewLeads().catch(() => 0);
  return (
    <>
      {/* Larger type across the admin app (everything is rem-based). */}
      <style>{"html{font-size:17px}"}</style>
      <header className="sticky top-0 z-30 border-b border-espresso/8 bg-ivory/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:ps-56">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/admin" aria-label="ראשי"><Wordmark size="sm" /></Link>
          <Link href="/" target="_blank" className="text-[0.88rem] text-taupe underline-offset-4 hover:underline">לאתר ↗</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-5 pb-[calc(84px+env(safe-area-inset-bottom))] md:ps-60 md:pb-16">{children}</main>
      <AdminNav badges={{ "/admin/leads": newLeads }} />
      <ConfirmHost />
    </>
  );
}
