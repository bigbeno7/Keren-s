/** European women's sizes (34, 36, 38…) and letters (XS…XXL) on one scale. */
const LETTERS: Record<string, number> = { XXS: 32, XS: 34, S: 36, M: 38, L: 40, XL: 42, XXL: 44, "2XL": 44, XXXL: 46, "3XL": 46 };

/** "38", "EU 38", "M", "38/40", "IT 42" → a European size, or null when it cannot be read. Italian sizes are 4 above. */
export function euSize(raw: string | undefined | null): number | null {
  const s = (raw ?? "").toUpperCase().replace(/\s+/g, " ").trim();
  if (!s) return null;
  const nums = [...s.matchAll(/\d{2}/g)].map((m) => Number(m[0])).filter((n) => n >= 30 && n <= 54);
  if (nums.length) {
    const n = nums.reduce((a, b) => a + b, 0) / nums.length;
    return /\bIT\b|ITALY|איטל/.test(s) ? n - 4 : n;
  }
  const letter = s.match(/\b(XXXL|3XL|XXL|2XL|XL|XXS|XS|S|M|L)\b/);
  return letter ? LETTERS[letter[1]] : null;
}

export type FitVerdict = "match" | "bigger" | "smaller" | "far" | "unknown";

/** How a piece of size `itemSize` should sit on a woman who usually wears `usual`. */
export function fitCheck(itemSize: string | undefined, usual: string): { verdict: FitVerdict; he: string } {
  const a = euSize(itemSize), b = euSize(usual);
  if (a == null || b == null) return { verdict: "unknown", he: "המידה לא ידועה — כדאי למדוד" };
  const d = a - b;
  if (Math.abs(d) <= 1) return { verdict: "match", he: "המידה שלך" };
  if (d > 0 && d <= 2.5) return { verdict: "bigger", he: "מידה אחת גדולה — יכול להתאים עם תיקון קל" };
  if (d < 0 && d >= -2.5) return { verdict: "smaller", he: "מידה אחת קטנה — כדאי מדידה לפני" };
  return { verdict: "far", he: d > 0 ? "כנראה גדול עלייך" : "כנראה קטן עלייך" };
}

/** A short line for the image prompt: how the piece should fit her. */
export function fitPrompt(itemSize: string | undefined, usual: string) {
  const v = fitCheck(itemSize, usual).verdict;
  if (v === "bigger") return "This piece is about one size larger than hers: show it sitting slightly loose and relaxed, truthfully.";
  if (v === "smaller") return "This piece is about one size smaller than hers: show a truthful, slightly snug fit — never reshape or slim her body.";
  if (v === "far") return "This piece is not her size: show a truthful fit rather than a perfect one, and never reshape her body to make it fit.";
  return "This piece is her size: show a natural, well-fitting result.";
}

export const SIZE_OPTIONS = ["34", "36", "38", "40", "42", "44", "46", "48"];
