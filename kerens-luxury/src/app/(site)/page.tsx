import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { Hero } from "@/components/home/Hero";
import { Intro, NewArrivals, Editorial, FittingBand, HowItWorks, Trust } from "@/components/home/Sections";
import { ShowFilm } from "@/components/home/ShowFilm";
import { getSettings } from "@/server/repo";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Tells Google who we are: a clothing-rental business in Yad Binyamin, booked by WhatsApp. */
const business = {
  "@context": "https://schema.org",
  "@type": "ClothingStore",
  "@id": `${brand.siteUrl}/#business`,
  name: brand.nameAscii,
  alternateName: ["Keren's Luxury", "KERENS", "קרן'ס"],
  description: "השכרת שמלות ערב ופריטי יוקרה מבתי האופנה הגדולים לאירועים — חתונה, בר מצווה, חינה וערב גאלה. לבוש צנוע ומהודר.",
  url: brand.siteUrl,
  logo: `${brand.siteUrl}/app-icons/icon-512.png`,
  image: `${brand.siteUrl}/images/og-share.jpg`,
  telephone: `+${brand.whatsappIntl}`,
  email: brand.email,
  priceRange: "₪₪₪",
  address: { "@type": "PostalAddress", addressLocality: "Yad Binyamin", addressCountry: "IL" },
  areaServed: ["Yad Binyamin","Gedera","Rehovot","Ness Ziona","Yavne","Gan Yavne","Mazkeret Batya","Kiryat Ekron","Kiryat Malakhi","Ashdod","Ashkelon","Kiryat Gat","Beit Shemesh","Rishon LeZion","Modiin","Tel Aviv-Yafo"].map((name) => ({ "@type": "City", name })),
  hasMap: brand.googleMaps,
  sameAs: [brand.googleMaps],
  knowsLanguage: ["he", "en"],
  contactPoint: { "@type": "ContactPoint", telephone: `+${brand.whatsappIntl}`, contactType: "customer service", availableLanguage: ["Hebrew", "English"] },
};

export default async function Home() {
  const s = await getSettings();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(business) }} />
      <Hero image={s.hero_image} imageMobile={s.hero_image_mobile} />
      <Intro />
      <ShowFilm />
      <NewArrivals />
      <Editorial />
      <FittingBand />
      <HowItWorks />
      <Trust />
    </>
  );
}
