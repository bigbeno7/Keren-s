import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "ניהול · KEREN'S", template: "%s · ניהול KEREN'S" },
  manifest: "/admin.webmanifest",
  icons: { apple: "/app-icons/apple-touch-icon.png", icon: "/app-icons/icon-192.png" },
  appleWebApp: { capable: true, title: "KEREN'S", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#f8f4ed",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="min-h-svh bg-ivory text-espresso">{children}</div>;
}
