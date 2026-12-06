/**
 * Brand configuration — change the brand in one place.
 * Every customer-facing mention of the brand reads from here.
 */
export const brand = {
  name: "KEREN’S",
  /** Plain ASCII form for metadata / alt text */
  nameAscii: "KEREN'S",
  taglineHe: "פריטי יוקרה. סיפור חדש.",
  descriptorEn: "Luxury Rental",
  descriptorHe: "בוטיק השכרה של בתי אופנה",
  siteUrl: "https://kerensluxury.com",
  cityEn: "Tel Aviv",
  established: "MMXXVI",
  instagramHandle: "@kerens.boutique",
  email: "hello@kerens.example",
  phone: "03-000-0000",
  whatsapp: "058-688-4212",
  /**
   * WhatsApp number in international format, digits only (e.g. "972501234567").
   * Leave empty in the prototype: booking requests are then shown as a preview
   * instead of opening WhatsApp.
   */
  whatsappIntl: "972586884212",
  showroomHe: "שואורום פרטי בתל אביב · בתיאום מראש",
} as const;

/**
 * Rental terms — the single source for every number shown on the site
 * (product page, rental request, /terms). DRAFT values, pending Keren's
 * confirmation and legal review.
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
} as const;

export const prototypeNoticeShort = "אב-טיפוס עיצובי · כל הפריטים לדוגמה בלבד";

export const prototypeNotice =
  "אב-טיפוס עיצובי · כל הפריטים, המחירים והתמונות הם לדוגמה בלבד ואינם זמינים להשכרה";
