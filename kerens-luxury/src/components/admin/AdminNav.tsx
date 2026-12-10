"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Home, Shirt, CalendarDays, Users, Settings, MessageSquareHeart } from "lucide-react";
import { cn } from "@/lib/format";

const tabs = [
  { href: "/admin", he: "ראשי", icon: Home },
  { href: "/admin/leads", he: "פניות", icon: MessageSquareHeart },
  { href: "/admin/rentals", he: "השכרות", icon: CalendarDays },
  { href: "/admin/items", he: "פריטים", icon: Shirt },
  { href: "/admin/customers", he: "לקוחות", icon: Users },
  { href: "/admin/settings", he: "הגדרות", icon: Settings },
];

/** `badges`: count shown on a tab (e.g. new inquiries from the website). */
export function AdminNav({ badges = {} }: { badges?: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav aria-label="ניווט ניהול" className="fixed inset-x-0 bottom-0 z-40 border-t border-espresso/10 bg-ivory/95 backdrop-blur-xl safe-bottom md:inset-x-auto md:inset-y-0 md:right-0 md:w-56 md:border-t-0 md:border-s md:pt-24">
      <ul className="mx-auto flex max-w-xl justify-around md:max-w-none md:flex-col md:gap-1 md:px-3">
        {tabs.map((t) => {
          const active = t.href === "/admin" ? path === "/admin" : path.startsWith(t.href);
          return (
            <li key={t.href} className="flex-1 md:flex-none">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 pt-2.5 pb-1.5 text-[0.78rem] md:flex-row md:gap-3 md:rounded-xl md:px-4 md:py-3 md:text-[0.95rem]",
                  active ? "text-espresso md:bg-cream" : "text-taupe",
                )}
              >
                <span className="relative">
                  <TabIcon icon={t.icon} active={active} />
                  {(badges[t.href] ?? 0) > 0 && (
                    <span aria-label={`${badges[t.href]} חדשות`} className="absolute -top-1.5 -left-2.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#b4553a] px-1 text-[0.68rem] leading-none text-ivory">
                      {badges[t.href]}
                    </span>
                  )}
                </span>
                {t.he}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The tab's icon; dims and pulses while its screen is loading (must sit inside the Link). */
function TabIcon({ icon: Icon, active }: { icon: typeof Home; active: boolean }) {
  const { pending } = useLinkStatus();
  return <Icon strokeWidth={active || pending ? 1.8 : 1.3} className={cn("h-[22px] w-[22px] transition-opacity", pending && "animate-pulse opacity-50")} />;
}
