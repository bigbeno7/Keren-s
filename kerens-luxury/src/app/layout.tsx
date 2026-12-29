import type { Metadata, Viewport } from "next";
import { Frank_Ruhl_Libre, Assistant, Cormorant_Garamond } from "next/font/google";
import "./globals.css";
import { brand } from "@/config/brand";

const frank = Frank_Ruhl_Libre({ subsets: ["hebrew", "latin"], weight: ["300", "400", "500"], variable: "--font-frank", display: "swap" });
const assistant = Assistant({ subsets: ["hebrew", "latin"], weight: ["300", "400", "500", "600"], variable: "--font-assistant", display: "swap" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-cormorant", display: "swap" });

const description =
  "KEREN'S — השכרת שמלות ערב ופריטי יוקרה לאירועים, משואורום פרטי ביד בנימין: Victoria Beckham, Alberta Ferretti, TOTEME ועוד. לבוש צנוע ומהודר לחתונה, בר מצווה, חינה וערב גאלה. נקי ומוכן, איסוף ערב לפני והחזרה למחרת.";

export const metadata: Metadata = {
  metadataBase: new URL(brand.siteUrl),
  title: { default: `${brand.nameAscii} | השכרת שמלות ערב יוקרתיות לאירועים`, template: `%s · ${brand.nameAscii}` },
  description,
  applicationName: brand.nameAscii,
  keywords: ["השכרת שמלות ערב", "השכרת שמלות", "שמלות ערב להשכרה", "השכרת שמלות יוקרה", "שמלות לאירוע", "אופנה צנועה", "השכרת בגדי מעצבים", "יד בנימין", "גדרה", "רחובות", "אשדוד", "בית שמש", "KEREN'S", "Keren's luxury rental"],
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  openGraph: {
    type: "website",
    locale: "he_IL",
    siteName: brand.nameAscii,
    url: brand.siteUrl,
    title: `${brand.nameAscii} | השכרת שמלות ערב יוקרתיות לאירועים`,
    description,
    // WhatsApp shows the preview image only when it is small (keep it under ~300 KB) and 1200x630.
    images: [{ url: "/images/og-share.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "KEREN'S — השכרת שמלות ערב יוקרתיות" }],
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: [{ url: "/app-icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/app-icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#fbf9f6",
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
