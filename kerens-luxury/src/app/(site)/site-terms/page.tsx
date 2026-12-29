import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, contactItems } from "@/components/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "תנאי שימוש", alternates: { canonical: "/site-terms" } };

/** Terms of using the website itself. The rental terms are at /terms. Draft: to be read by a lawyer. */
export default function Page() {
  return (
    <LegalPage
      en="Terms of use"
      title="תנאי שימוש באתר"
      updated="29.12.2026"
      intro={<>אלה התנאים לשימוש באתר עצמו. תנאי ההשכרה, כולל תשלום, ביטול והחזרה, נמצאים ב<Link href="/terms" className="link-luxe text-espresso">תקנון ההשכרה</Link>.</>}
      sections={[
        { title: "מה האתר עושה", items: [
          "באתר אפשר לראות פריטים להשכרה, לבדוק תאריך, לשלוח בקשה ולקבוע מדידה.",
          "שליחת בקשה באתר אינה חיוב ואינה הזמנה סופית. ההשכרה נסגרת רק אחרי שקרן מאשרת אותה.",
        ] },
        { title: "תמונות, מידות ומחירים", items: [
          "חלק מהתמונות באתר הן תמונות המחשה, וחלקן נוצרו בעזרת בינה מלאכותית. הצבע, הבד והגזרה יכולים להיראות אחרת במציאות. צילום של הפריט עצמו מסומן ״צילום אמיתי״.",
          "לפני שמשריינים אפשר לבקש צילום של הפריט עצמו או לבוא למדוד.",
          "המחירים בשקלים, לאירוע אחד. אם נפלה טעות במחיר או בתיאור, נעדכן אותך לפני אישור ההשכרה.",
        ] },
        { title: "מותגים", items: [
          <>שמות המותגים מתארים את הפריטים עצמם. <bdi key="b">{brand.name}</bdi> אינו נציג רשמי של בתי האופנה ואינו קשור אליהם.</>,
        ] },
        { title: "שימוש הוגן", items: [
          "הטקסטים, העיצוב והתמונות באתר מיועדים לצפייה אישית. שימוש מסחרי בהם דורש אישור בכתב.",
          "נא למסור פרטים נכונים ולא לשלוח בקשות בשם מישהי אחרת.",
        ] },
        { title: "פרטיות ודין", items: [
          <>איך נשמר המידע שלך: <Link key="p" href="/privacy" className="link-luxe text-espresso">מדיניות הפרטיות</Link>.</>,
          "על השימוש באתר חל הדין הישראלי.",
        ] },
        { title: "מי אנחנו", items: contactItems() },
      ]}
    />
  );
}
