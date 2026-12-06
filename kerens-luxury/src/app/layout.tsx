import type { Metadata, Viewport } from "next";
import { Frank_Ruhl_Libre, Assistant, Cormorant_Garamond } from "next/font/google";
import "./globals.css";
import { brand } from "@/config/brand";

const frank = Frank_Ruhl_Libre({ subsets: ["hebrew", "latin"], weight: ["300", "400", "500"], variable: "--font-frank", display: "swap" });
const assistant = Assistant({ subsets: ["hebrew", "latin"], weight: ["300", "400", "500", "600"], variable: "--font-assistant", display: "swap" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-cormorant", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(brand.siteUrl),
  title: { default: `${brand.nameAscii} — ${brand.taglineHe}`, template: `%s · ${brand.nameAscii}` },
  description: "השכרת שמלות ערב ופריטי יוקרה לאירועים, מבתי האופנה הגדולים. לבוש צנוע ומהודר, נקי ומוכן — איסוף ערב לפני, החזרה למחרת.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#f8f4ed",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${frank.variable} ${assistant.variable} ${cormorant.variable}`}>
      <body>{children}</body>
    </html>
  );
}
