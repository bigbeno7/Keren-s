# KEREN’S — Pre-Owned Luxury Boutique · Design Prototype

**פריטי יוקרה. סיפור חדש.**

A Hebrew-first, RTL, mobile-first design prototype for KEREN’S, a curated Israeli boutique for pre-owned luxury fashion.
All products, prices and copy are **sample inventory**. There is no backend, checkout or authentication.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

**On a phone (same Wi-Fi):**

```bash
npm run dev:phone    # binds to 0.0.0.0
# find your Mac's IP: ipconfig getifaddr en0
# then open http://<that-ip>:3000 in Safari on the iPhone
```

Production build: `npm run build && npm start`.

To share a public link, deploy for free with Vercel: `npx vercel` (no config needed).

## Stack
Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · Motion · Lucide · next/font (Frank Ruhl Libre, Assistant, Cormorant Garamond).

## Structure

```
src/
  config/brand.ts        ← brand name, tagline, contact details (change the brand here)
  data/catalog.ts        ← categories, condition grades, designers
  data/products.ts       ← 31 sample products (structured mock data)
  app/                   ← routes: / , /collection , /product/[slug] , /designers , /wishlist , /sell
  components/            ← Header, overlays (menu/search/bag/toasts), ProductCard, Footer…
  components/home/       ← Hero + editorial home sections
public/images/           ← self-hosted photography (Unsplash License)
```

## Design system
- **Palette** (tokens in `src/app/globals.css`): ivory `#F8F4ED`, cream `#F0E8DB`, linen, sand `#D6C6AE`, taupe, mocha, espresso `#2A1D15`, champagne `#C6AB7E`.
- **Type:** Frank Ruhl Libre (Hebrew display) · Assistant (Hebrew body) · Cormorant Garamond (wordmark, designer names, Latin eyebrows).
- **Editorial device:** numbered chapters (פרק 01…05), hairline rules, Latin small caps beside Hebrew, a warm unifying photo grade (`.grade`).
- **RTL:** `<html dir="rtl" lang="he">`, logical spacing utilities, English names isolated with `<bdi dir="ltr">`, drawers and arrows mirrored.

## Functional vs. demo

| Works in the prototype | Demo only / not implemented |
|---|---|
| Navigation, sticky header, mobile menu | Customer accounts / login (shows a “coming soon” notice) |
| Live search overlay → collection results | Real checkout and payments (button shows a notice) |
| Collection filters (category, designer, condition, price), sort, URL-synced | Inventory, backend, CMS |
| Product gallery (swipe, thumbnails, fullscreen zoom) | Size guide, WhatsApp/stylist chat |
| Wishlist and bag (saved in the browser’s localStorage) | Newsletter and consignment form submission (validated, nothing is sent) |
| Designers A–Z index with search | Legal and policy pages |

## Imagery
All photography follows a strict modest-fashion standard: covered shoulders, arms past the elbow, legs below the knee, no low necklines, sheer or fitted styling. Accessories, bags, shoes and jewellery are shown as product-only shots.

Model photography (Unsplash License): Marian Oleksyn (hero), amin naderloei (campaign), Brunxs, Laura Chouette, David Todd McCarty, Nassim Boughazi, Margo Evardson, Brynden, Esra Korkmaz.

Photographs are from [Unsplash](https://unsplash.com) under the Unsplash License, self-hosted for speed. Product images are illustrative and do not depict the named designers’ actual products. Designer names are used for illustration only and imply no affiliation.

## Rental model (Phase A)

The boutique is now a **rental** boutique. All rental numbers live in `src/config/brand.ts` → `rental`.

| Piece | Status |
|---|---|
| Rental price per item (`rentalPrice`, sample ≈ 6% of value, 150–1,500 ₪) | Demo data |
| Event-date picker, pickup option (evening before / +1–3 days at 100 ₪/day), pickup & return dates | Functional (client-side) |
| Availability check | **Fake** — deterministic sample bookings in `src/lib/rental.ts → isBooked` |
| Rental request drawer (totals, security hold, terms consent) | Functional |
| "Send request on WhatsApp" | Opens `wa.me` once `brand.whatsappIntl` is set; until then shows a preview and sends nothing |
| `/terms` rental terms page | Draft wording — needs Keren's confirmation and legal review |
| Payment, real bookings, admin, AI studio, Instagram/Facebook publishing | Not implemented (Phase B/C) |

## Deploying to Cloudflare Workers

The app runs on Cloudflare Workers through the OpenNext adapter (`@opennextjs/cloudflare`).
Config: `wrangler.jsonc`, `open-next.config.ts`, `public/_headers`.

```bash
npm run cf:preview   # build + run locally in the Workers runtime (http://localhost:8787)
npm run cf:deploy    # build + deploy (needs `npx wrangler login` first)
```

**From the Cloudflare dashboard (no terminal):** Workers & Pages → Create → Import a repository →
`Keren-s`, branch `claude/luxury-fashion-boutique-rtl-e8clyw`, then:

| Setting | Value |
|---|---|
| Project name | `keren-s` (must match `name` in `wrangler.jsonc`) |
| Root directory | `kerens-luxury` |
| Build command | `npx opennextjs-cloudflare build` |
| Deploy command | `npx opennextjs-cloudflare deploy` |

Image optimisation uses the Cloudflare Images binding (`IMAGES`, free tier 5,000 unique transformations/month).
The site stays `noindex`; to make it private, put it behind Cloudflare Access (Zero Trust → Access → Applications).

## Admin app (`/admin`)

A phone-first management app for Keren, at `https://kerensluxury.com/admin`
(installable: Safari → Share → Add to Home Screen).

- **Items** — take/upload photos (resized on the phone), rental price, status
  draft / published / archived. Published items appear on the site immediately.
- **Customers** — add, search, call / WhatsApp, rental history.
- **Rentals** — new rental with live conflict check, website requests,
  confirm → picked up → returned, deposit, WhatsApp reminders and
  payment requests (WhatsApp message with the amount and the payment link from
  Settings; marking as paid is manual — no payment processing).
- **Settings** — payment link/note, show or hide the sample pieces.

Storage: D1 (`DB`, `kerens-db`) for data, KV (`MEDIA`) for photos. Both are
created automatically on the first deploy.

Password: a starting password is set through `ADMIN_PASSWORD_HASH` in
`wrangler.jsonc` (salted PBKDF2 hash only — the password itself is never in the
repo). Keren changes it in the app (Settings → החלפת סיסמה); that hash is kept
in D1 and wins. An `ADMIN_PASSWORD` Worker secret also works. Session cookies
are signed with a random key stored in D1. Locally, put `ADMIN_PASSWORD` in
`.dev.vars`.

### Studio photos (✦ on a photo in the item form)

- **רקע סטודיו** — Cloudflare Images background removal (`segment: "foreground"`,
  counts toward the free 5,000 transformations/month), then the browser places the
  garment on the ivory studio backdrop (`src/components/admin/compose.ts`). The
  garment is untouched. Background removal does not run in local `wrangler dev`.
- **סטודיו AI / על דוגמנית** — OpenAI image edits (`gpt-image-2`) with the shop's
  own API key, saved in Settings (D1, never sent back to the browser) or as an
  `OPENAI_API_KEY` Worker secret. Prompts in `src/server/studio.ts` keep the
  garment unchanged and enforce modest styling on the model.
- Every result is reviewed first; Keren chooses to replace the original or add it.
- **Styling directions** — in the studio screen Keren can record a voice note (or type):
  what to pair the piece with, head covering, pose, mood. The recording is
  transcribed (`gpt-4o-transcribe`, Hebrew) and added to the AI prompt; it never
  overrides "garment unchanged" and "modest styling".
- **Automatic description** — "כתיבת תיאור אוטומטי" in the item form sends up to
  3 thumbnails + the filled fields (and anything typed in the description box, as
  Keren's verified notes) to the OpenAI Responses API (`src/server/describe.ts`,
  tries `gpt-6.2-sol` → `gpt-5.6-sol` → `gpt-4.1`). It returns Hebrew copy in a quiet-luxury
  editorial voice, fills an empty title/colour, and never invents collection, year or fabric.

### פרסום לאינסטגרם ופייסבוק

בעמוד של כל פריט יש כרטיס "פרסום ברשתות":
- בחירת תמונות לפוסט (עד 10, לפי סדר הבחירה).
- כל תמונה ממוסגרת אוטומטית ל-4:5 (1080×1350).
- כתיבה אוטומטית של הטקסט, כולל מחיר, קישור לשריון, וואטסאפ והאשטגים.
- כפתור "פרסום עכשיו" שמפרסם לאינסטגרם ו/או לפייסבוק דרך Meta Graph API.
- היסטוריית פרסומים לכל פריט.

החיבור נעשה בהגדרות → אינסטגרם ופייסבוק, עם Page ID וטוקן של System User. הטוקן נשמר רק בשרת.

בלי חיבור עדיין אפשר להשתמש ב"שיתוף ידני מהטלפון": התמונות נפתחות בתפריט השיתוף של הטלפון, והטקסט מועתק.
