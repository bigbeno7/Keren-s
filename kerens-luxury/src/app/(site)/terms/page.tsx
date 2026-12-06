import type { Metadata } from "next";
import Link from "next/link";
import { brand, rental } from "@/config/brand";
import { formatPrice } from "@/lib/format";

export const metadata: Metadata = { title: "תקנון השכרה" };

const sections: { title: string; items: React.ReactNode[] }[] = [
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
      <>כל יום איסוף מוקדם נוסף: <bdi>{formatPrice(rental.extraDayFee)}</bdi>.</>,
      "בעת האיסוף נלקחת מסגרת ביטחון בכרטיס אשראי או בביט, בגובה סכום ההשכרה. המסגרת משתחררת עם החזרת הפריט במועד ובמצב תקין.",
    ],
  },
  {
    title: "החזרה",
    items: [
      <>הפריט מוחזר למחרת האירוע, ולא יאוחר מכך, בין השעות <bdi dir="ltr">{rental.returnWindowHe}</bdi>. הפריטים משוריינים מראש ללקוחות הבאות, ולכן חשוב להחזיר בזמן.</>,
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
      <>נזק לרוכסן: תוספת של <bdi>{formatPrice(rental.zipperFee)}</bdi>.</>,
      "יש להחזיר את הפריט במצב שבו נאסף.",
    ],
  },
];

export default function Page() {
  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <article className="mx-auto max-w-2xl px-6 py-16 md:py-24">
        <p className="eyebrow text-taupe" dir="ltr">Rental Terms</p>
        <h1 className="display mt-4 text-[2.8rem] md:text-[3.8rem]">תקנון השכרה</h1>
        <p className="mt-4 bg-cream px-4 py-3 text-[0.85rem] text-mocha">
          טיוטה לאב-הטיפוס. הסכומים והמועדים לדוגמה, ויש לעבור על הנוסח הסופי עם עורך/ת דין לפני שמתחילים לקבל הזמנות מהאתר.
        </p>
        {sections.map((s, i) => (
          <section key={s.title} className="mt-12">
            <h2 className="flex items-baseline gap-3 text-[1.35rem]">
              <span className="latin text-[1rem] text-champagne tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <span className="display">{s.title}</span>
            </h2>
            <ul className="mt-4 space-y-3 border-s border-espresso/10 ps-6 leading-[1.9] text-mocha">
              {s.items.map((it, j) => <li key={j}>{it}</li>)}
            </ul>
          </section>
        ))}
        <p className="mt-16 text-[0.95rem] text-mocha">
          תודה שבחרת ב־<bdi className="latin text-espresso">{brand.name}</bdi> לאירוע שלך.
        </p>
        <Link href="/collection" className="btn-primary mt-8">לקולקציה</Link>
      </article>
    </div>
  );
}
