# KEREN'S Media Connect

החיבור המאובטח של ChatGPT ו-Claude למדיה של הפריטים באתר.

- `API.md` — מפרט החיבור (MCP + REST): הרשאות, כלים, מגבלות, אבטחה.
- `CHATGPT_INSTRUCTIONS.md` — ההוראות להדבקה ב-ChatGPT.
- `DRIVE_INBOX.md` — דרך חלופית דרך תיקיית Google Drive המשותפת.

## הפעלה (פעם אחת)

1. במערכת הניהול: הגדרות → Media Connect → "יצירת מפתח חדש" → העתקה.
2. ב-Cloudflare: Workers & Pages → keren-s → Settings → Variables and Secrets → Add →
   סוג Secret, שם `CONNECT_KEY_CHATGPT`, ובערך מדביקים את המפתח → Deploy.
3. ב-ChatGPT: מוסיפים חיבור MCP לכתובת `https://kerensluxury.com/api/connect/mcp`
   עם המפתח (Bearer). אם אין שדה למפתח — הכתובת `…/api/connect/mcp/<המפתח>`.
4. מדביקים את `CHATGPT_INSTRUCTIONS.md` בהוראות של הפרויקט/ה-GPT.
5. בודקים: מבקשים מ-ChatGPT להריץ `whoami`. במערכת הניהול, ב-Media Connect, הוא יופיע ביומן.

ל-Claude: אותו דבר עם `CONNECT_KEY_CLAUDE` (מפתח אחר). מפתחות לא נשלחים בצ'אט.

## אישור ופרסום

כל מדיה שמגיעה נשמרת כתצוגה מקדימה. בפריט → "מדיה ודוגמניות": צפייה, "תצוגה בעמוד",
"אישור ופרסום באתר" או "דחייה". שום דבר לא מתפרסם בלי לחיצה שלכם.
