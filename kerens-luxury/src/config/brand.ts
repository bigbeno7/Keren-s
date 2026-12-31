/**
 * Brand configuration — change the brand in one place.
 * Every customer-facing mention of the brand reads from here.
 */
export const brand = {
  name: "KEREN’S",
  /** Plain ASCII form for metadata / alt text */
  nameAscii: "KEREN'S",
  taglineHe: "הלוק של האירוע. בהשכרה.",
  descriptorEn: "Luxury Rental",
  descriptorHe: "השכרת שמלות ערב ופריטי יוקרה לאירועים",
  siteUrl: "https://kerensluxury.com",
  cityEn: "Yad Binyamin",
  established: "MMXXVI",
  /** Season line on the home cover (change each season). */
  seasonEn: "Winter Edit 26",
  /** Home page photos chosen by hand: item code + gallery position (0 = first photo). Missing items are skipped. */
  // `image` (optional) replaces the item's own photo; the card still links to the item.
  // AI-generated campaign images (approved in the Media Hub index) live in public/images/*-ai.jpg.
  homeEditorial: [
    { id: "KR-6UEADWA5", photo: 0, image: "/images/editorial-ivory-suit-ai.jpg" },
    { id: "KR-FMXW94NQ", photo: 1 },
  ] as { id: string; photo: number; image?: string }[],
  homeFitting: { id: "KR-UKJY7MQD", photo: 0, image: "/images/fitting-atelier-ai.jpg" } as { id: string; photo: number; image?: string },
  instagramHandle: "@kerens.luxury",
  /** The shop's own pages: footer, mobile menu, and sameAs for Google. */
  socials: [
    { he: "אינסטגרם", url: "https://www.instagram.com/kerens.luxury/" },
    { he: "פייסבוק", url: "https://www.facebook.com/profile.php?id=61597369090525" },
    { he: "טיקטוק", url: "https://www.tiktok.com/@kerens.luxury" },
  ],
  /**
   * The registered business behind the site, shown on /privacy and /site-terms.
   * Empty until Ben and Keren fill it in: an empty field is simply not shown.
   */
  legal: { name: "", id: "", address: "" },
  email: "hello@kerensluxury.com",
  phone: "03-000-0000",
  whatsapp: "058-688-4212",
  /**
   * WhatsApp number in international format, digits only (e.g. "972501234567").
   * Leave empty in the prototype: booking requests are then shown as a preview
   * instead of opening WhatsApp.
   */
  whatsappIntl: "972586884212",
  /** Google Business Profile (Maps) */
  googleMaps: "https://maps.google.com/maps?cid=7430912539494887",
  showroomHe: "שואורום פרטי ביד בנימין · בתיאום מראש",
} as const;

/**
 * Rental terms — the single source for every number shown on the site
 * (product page, rental request, /terms, the contract).
 */
export const rental = {
  /** Fee per extra day when picking up earlier than the evening before */
  extraDayFee: 100,
  maxExtraDays: 3,
  /** Full refund if cancelled within this many hours of booking */
  freeCancelHours: 24,
  /** Cancelling at least this many days before the event → store credit */
  creditMinDays: 7,
  creditValidityMonths: 12,
  returnWindowHe: "10:00–12:00",
  zipperFee: 100,
  /** Late-return fee per day, per item */
  lateDayFee: 150,
  /** Days after the return date with no contact before an item counts as lost */
  notReturnedDays: 7,
  /** Hours after a return within which damage is reported */
  inspectHours: 48,
} as const;

export const prototypeNoticeShort = "חלק מהפריטים באתר הם לדוגמה בלבד";

export const prototypeNotice =
  "חלק מהפריטים באתר מוצגים לדוגמה בלבד ואינם זמינים להשכרה";
