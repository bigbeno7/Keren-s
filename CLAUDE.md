# CLAUDE.md

Repository: `kerens-luxury/` is the KEREN'S rental site (Next.js on Cloudflare Workers, D1 + KV).
`social-kit/` holds social and Google Business launch graphics.

## KEREN'S Media Hub (shared media library)

A private Google Drive folder, "KEREN'S Media Hub", owned by the KEREN'S Google account, is the
shared working library for ChatGPT (creative and marketing), Claude (website and inventory) and
Ben/Keren (approvals). Its root file `MEDIA_WORKFLOW.md` is the binding protocol; this section
is Claude's summary of it.

Never commit folder links, Drive file IDs, account e-mails, passwords or tokens to this repo.
Find the hub with the Google Drive connector by searching for the folder title.

### Folders
`00 - Media Index` (index records) · `01 - Brand Identity` · `02 - Original Products` (immutable
garment photos) · `03 - Product Photography` (processed) · `04 - Fashion Editorial` (AI must be
labelled) · `05 - Video & Reels` · `06 - Website Media` (copies of what the site uses) ·
`07 - Social Media` · `08 - Pending Approval` · `09 - Approved Media` · `10 - Archive`

### Rules
- Copy, never delete or overwrite. Keep original bytes and file names. Do not change the live
  site or its storage (D1/KV) as part of media sync.
- Upload binaries with `disableConversionToGoogleType: true` and a hash-pinned file reference;
  confirm the returned `fileSize` equals the local size. JPG and PNG upload at full size,
  byte-identical (verified by SHA-256 round trip).
- Deduplicate by SHA-256 / size against the index before uploading.
- Product IDs: only real website IDs (`KR-` + item id, upper-case, from the D1 `items` table).
  Never invent one. The sample catalog in `src/data/products.ts` (K-1001...) is fictional
  Unsplash stock and is recorded only as `sample_ref`, never as a product.
- Keep original / processed / AI-generated separate (folder + `asset_type`: original | processed | ai_generated | stock | design | screenshot | video | unverified). AI images must say
  so in the file name or index; a concept rendering is not the real showroom.
- Nothing counts as approved because it is on the site or in a folder. Approval = an index
  record with `approval_status=approved`, `approved_by` (Ben or Keren) and a date. Publish only
  approved media.
- New media Claude creates goes to the matching folder (drafts usually `08 - Pending Approval`)
  and gets an index record in the same session.

### Connector limits (Google Drive MCP)
- It can create files and folders anywhere in the hub, but can only edit, move or trash files it
  created itself. Files made by ChatGPT or by hand are read-only to it (check `canEdit`,
  `canMoveItemWithinDrive`, `canTrash`). Do not try to work around this or widen sharing.
- It cannot rewrite a file's content. Hence the index is append-only (below).

### Media index (`00 - Media Index`)
- One CSV per batch: `YYYY-MM-DD_<tool>_<NNN>.csv` (tool = claude | chatgpt | human), plain
  text/csv, never edited after upload. Format and columns: `MEDIA_INDEX_README.md` in that
  folder.
- Effective state: read all CSVs; per `drive_file_id` the latest record wins.
- Corrections, approvals and new versions are new records (use `supersedes` for replacements).

### Sync status
- 2026-12-09, batch 001: all 113 repository images (93 sample-catalog stock, 5 site banners,
  3 app icons, 2 site screenshots, 10 social-kit graphics) copied to `06` / `07`; 113/113
  size-verified, 0 duplicates, 0 failures; all `unreviewed`. Reference rows added for the 7
  images ChatGPT had already placed.
- 2026-12-09, batch 002: the 41 gallery photos of the 19 published `KR-` items, read from the
  live site (sitemap → product page JSON-LD `image` list → `/media/p/<key>` without `?w`, which
  returns the stored KV file unchanged). 41/41 size-verified, 0 duplicates. Files are named
  `KR-XXXX_NN_<type>_<kvkey>.jpg` (NN = gallery position). Classification by inspection:
  22 `ai_generated` product renders (AI Studio ghost mannequin on the #F8F4ED cream backdrop)
  → `03 - Product Photography`; 15 `ai_generated` on-model, 3 `unverified` grey-studio model
  shots (origin/rights unknown) and 1 `screenshot` (phone UI visible, live on KR-QE5VN54B)
  → `04 - Fashion Editorial`. No original garment photos exist on the site; they are on
  Keren's phone. `asset_type=unverified` means the origin could not be determined.
- Draft (unpublished) items are not public and were not synced; that needs read access to D1/KV
  (Cloudflare API token). The admin does not record whether a photo came from AI Studio, so
  classification of site photos is by inspection.
- The KERENS-LUXURY cloud environment allows `kerensluxury.com` for this (read-only GETs).
- 2026-12-10, batch claude_001: the new home cover (AI-generated, invented model wearing KR-ZH4D4GIC +
  KR-XWTPA2TY), desktop and phone versions, copied to `06 - Website Media`; approved by Ben 2026-12-10.
  In the repo as `public/images/hero-cover-ai*.jpg` (the hero default; a cover set in admin settings overrides it).
- 2026-12-10, batch claude_002: two home-page images in the cover style (same invented model):
  the editorial card for KR-6UEADWA5 and the private-fitting band; copied to `06 - Website Media`, approved by Ben.
  In the repo as `public/images/editorial-ivory-suit-ai.jpg` and `fitting-atelier-ai.jpg` (set in `brand.ts`).
- 2026-12-12, batch claude_001: the home-cover fashion film (AI-generated runway film from fal.ai, invented models,
  not a real event; garments not mapped to KR- items), approved by Ben. Copied to `06 - Website Media`: the 1080p
  loop (`public/videos/show-teaser.mp4`), the 9:16 phone loop (`show-teaser-tall.mp4`) and the poster
  (`public/images/show-poster.jpg`). The full 60s film (`public/videos/show-film.mp4`, 23.5 MB) is over the Drive
  connector's ~7 MB upload limit; it is to be added to `05 - Video & Reels` by hand.
- 2026-12-12, batch claude_002: the 55 gallery photos of 31 published `KR-` items not yet in the hub (same method
  as batch 002; 49 items / 93 photos on the site, 41 already synced). All 55 are `ai_generated` AI Studio product
  renders (front/back, cream backdrop) → `03 - Product Photography/KR items from live site - AI product renders`;
  55/55 size-verified, 0 duplicates, all `unreviewed`. KR-Q7WMABIH (batch 002) is no longer on the site.

## KEREN'S Media Connect (ChatGPT / Claude → item media)

Spec and setup: `social-kit/media-connect/` (API.md, CHATGPT_INSTRUCTIONS.md, DRIVE_INBOX.md).
Code: `kerens-luxury/src/server/connect.ts` (logic), `connect-api.ts` (tools), routes under
`src/app/api/connect/` (`v1/…` REST, `mcp` MCP). Admin: Settings → Media Connect, House Models,
Item → מדיה ודוגמניות.

- Clients authenticate with Cloudflare secrets `CONNECT_KEY_CHATGPT` / `CONNECT_KEY_CLAUDE`. Never put a
  key in the repo or the chat; Claude's key reaches this sandbox only as a network secret for
  kerensluxury.com (the proxy adds the header).
- Everything imported is `status=preview`. Only Ben/Keren publish (admin). Claude never publishes media.
- Tables: `house_models` (HM-…), `media_assets` (med_…), `media_jobs` (job_…), `connect_log`;
  `items.house_model` = model chosen for the next production.
- House Models library: the official registry (`house_models_registry.json`, ids `KR-HM-…`: ELLA cover model, NAOMI,
  NOA, EDEN, SHIRA, MIYA, YAEL, LIEL) is imported in the admin (House Models → ייבוא ZIP); code `src/server/house-models.ts`,
  table `house_model_refs` (anchor | candidate | approved | rejected). When asked to show an item on a model by name,
  resolve the name to its KR-HM id (`get_house_model`), use all her anchor/approved references, never candidates as
  identity masters; if an anchor is missing, stop. Never recreate, rename or replace a model or an anchor.
- On-model media in the admin (no ChatGPT needed): the item studio's "הפקת אופנה על דוגמנית" takes a house model
  (her anchors go to OpenAI as identity references); the item media page's "סרטון על דוגמנית" makes the still, then a
  fal image-to-video (`src/server/genvideo.ts`, table `gen_jobs`, secret `FAL_KEY`, optional `FAL_VIDEO_MODEL`).
  Results are previews; only Ben/Keren publish.
- Drive fallback: Media Hub folder `11 - Media Connect` (`Inbox/` jobs, `Results/` results). When asked to
  process it: for each `Inbox/JOB_*.json` without `Results/RESULT_<name>.json`, POST it to
  `/api/connect/v1/imports` with `"via":"drive"` and `idempotency_key` = the job file name, then create the
  result file. Never move or delete inbox files.
