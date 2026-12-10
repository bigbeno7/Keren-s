import { rental } from "@/config/brand";
import { formatPrice } from "./format";

/**
 * The rental terms — one source for the public /terms page and the rental contract.
 * DRAFT: every rule and number here is pending Keren's confirmation and her lawyer's review.
 * Bump TERMS_VERSION whenever the wording changes; signed contracts keep the text they were signed with.
 */
export const TERMS_VERSION = "draft-2026-12";
export const TERMS_DRAFT = true;
export const termsDraftNoteHe = "טיוטה – לאישור קרן ועו״ד";

export interface TermsSection { title: string; items: string[] }

/** Terms as plain text. LRM-free: numbers are short and read fine in RTL. */
export function termsSections(): TermsSection[] {
  return [
    {
      title: "שריון ותשלום",
      items: [
        "שריון פריט מתבצע בתשלום מלא של סכום ההשכרה מראש.",
        "לאחר השריון אפשר להחליף לפריט אחר, בהתאם לזמינות. במעבר לפריט זול יותר לא יינתן החזר על ההפרש.",
        "ביצוע התשלום מהווה הסכמה לכל תנאי התקנון.",
      ],
    },
    {
      title: "איסוף",
      items: [
        "האיסוף מהסטודיו מתבצע ערב לפני האירוע או ביום האירוע, בתיאום ולפי הזמינות.",
        `כל יום איסוף מוקדם נוסף: ${formatPrice(rental.extraDayFee)}.`,
        "בעת האיסוף נלקחת מסגרת ביטחון בכרטיס אשראי או בביט, בגובה סכום ההשכרה. המסגרת משתחררת עם החזרת הפריט במועד ובמצב תקין.",
      ],
    },
    {
      title: "החזרה",
      items: [
        `הפריט מוחזר למחרת האירוע, ולא יאוחר מכך, בין השעות \u2066${rental.returnWindowHe}\u2069. הפריטים משוריינים מראש ללקוחות הבאות, ולכן חשוב להחזיר בזמן.`,
        "אין לכבס או לנקות את הפריט בבית. הניקוי המקצועי עלינו.",
      ],
    },
    {
      title: "ביטולים",
      items: [
        `ביטול בתוך ${rental.freeCancelHours} שעות ממועד השריון — החזר כספי מלא.`,
        `ביטול לאחר ${rental.freeCancelHours} שעות ועד ${rental.creditMinDays} ימים לפני האירוע — הסכום נשמר כזיכוי בסטודיו, לשימוש בתוך ${rental.creditValidityMonths} חודשים. לאחר מכן הזיכוי פג.`,
        `ביטול פחות מ־${rental.creditMinDays} ימים לפני האירוע — ללא החזר וללא זיכוי.`,
        "ביטול ביום האירוע או יום לפניו, או לאחר שהפריט יצא מהסטודיו — ללא החזר וללא זיכוי.",
      ],
    },
    {
      title: "אחריות הלקוחה",
      items: [
        "קרע, פגם או כתם שנגרמו לפריט בזמן ההשכרה — באחריות הלקוחה, כולל עלות התיקון או הניקוי המיוחד.",
        `נזק לרוכסן: תוספת של ${formatPrice(rental.zipperFee)}.`,
        "יש להחזיר את הפריט במצב שבו נאסף.",
      ],
    },
  ];
}
