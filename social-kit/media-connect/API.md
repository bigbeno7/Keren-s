# KEREN'S Media Connect — connection spec (v1)

A separate, minimal-permission door to the KEREN'S site for ChatGPT and Claude.
Base: `https://kerensluxury.com/api/connect`

## Permissions

| May | May not |
|---|---|
| Read the collection, item details, gallery photos and reference (label/detail) photos | Publish, hide or reorder media |
| Read the House Models (face, full body, reference angles) | Delete anything |
| Import an image or video for an item by its `KR-` number | Change prices, titles or any item detail |
| Follow an import and get a signed preview link | See customers, rentals, inquiries, contracts, payments |

Every import is saved as a **preview**. Only Ben or Keren publish, in the admin (Item → מדיה ודוגמניות).

## Authentication

- One key per client, stored only as Cloudflare Worker secrets: `CONNECT_KEY_CHATGPT`, `CONNECT_KEY_CLAUDE`
  (keys are made in Admin → Settings → Media Connect → "יצירת מפתח חדש"; never sent in chat or committed).
- Send `Authorization: Bearer <key>` (or `X-Api-Key: <key>`).
- MCP clients that cannot send headers may use `…/api/connect/mcp/<key>`; that link then *is* the key.
- Changing a key in Cloudflare cuts the old one off immediately (and old preview links stop working).

## MCP (preferred)

`POST https://kerensluxury.com/api/connect/mcp` — MCP Streamable HTTP, stateless, JSON answers
(protocol 2025-06-18, also 2025-03-26 / 2024-11-05 / 2025-11-25). Tools:

| Tool | Input | Notes |
|---|---|---|
| `whoami` | – | Who is connected, permissions, limits |
| `list_items` | `status`: published (default) \| draft \| all | Number, title, designer, size, colour, chosen house model, pending media |
| `get_item` | `item_id` | Description, gallery photos (full size, with model), reference photos, live video, all imported media |
| `list_house_models` | `include_inactive?` | Production rules + every model: permanent id `KR-HM-…` (older hand-made ones `HM-…`), Hebrew/English name, identity text, `identity_references` (anchors + approved: url, kind, label, status, sha256, size), `candidate_references` (not approved) |
| `get_house_model` | `model_id` or `name` (exact Hebrew/English) | One model, as above, with the production rules. Unknown name → 404: never substitute |
| `import_media` | `item_id`, `kind` (video\|image), `url`, `model_id?`, `note?`, `generator?`, `ai_generated?`, `idempotency_key?` | Downloads the file to our server → preview |
| `get_import` | `job_id` | running \| done \| duplicate \| failed, with `preview_url` |
| `list_imports` | `item_id?` | Latest jobs |

## REST (same operations)

OpenAPI 3.1: `GET /api/connect/v1/openapi.json` (no key needed to read the description).

```
GET  /v1/whoami
GET  /v1/items?status=published|draft|all
GET  /v1/items/KR-CPYXZ22B
GET  /v1/models            GET /v1/models/KR-HM-ELLA   (or /v1/models/Ella)
POST /v1/imports           JSON {item_id, kind, url, model_id?, note?, generator?, ai_generated?, idempotency_key?}
POST /v1/imports?item_id=KR-…&kind=video[&model_id&note&generator&idempotency_key]   body = the file bytes
GET  /v1/imports?item_id=KR-…      GET /v1/imports/{job_id}
```

Answers: `201` imported (preview) · `200` duplicate / reads · `400` bad input or unsafe link · `401` key ·
`404` unknown item/model/job · `413` too large · `415` not a video/image · `429` rate limit · `502` the link failed.
Errors: `{"error":{"code","message"},"job":{…}}`.

## Safety and checks

- **Links:** https only, standard port, no user:password, no IP addresses, no internal names, not the site
  itself; every redirect (max 5) is checked again; Cloudflare only lets the worker reach the public internet.
  Optional allow-list: Cloudflare variable `CONNECT_ALLOWED_HOSTS` (e.g. `fal.media,*.fal.media`).
- **Files:** read by content, not by name — video must start as MP4/MOV (`ftyp`) or WebM; image must be
  JPEG/PNG/WebP. Video ≤ 96 MB, image ≤ 20 MB (stopped mid-download if larger). Download time ≤ 150 s.
- **Duplicates:** same `idempotency_key` → the first job; same link on the same item → existing media;
  same bytes (SHA-256) on the same item → existing media, the new copy is discarded.
- **Rate limits:** 120 calls/minute and 60 imports/hour per client.
- **Log:** every call (and failed key) goes to the action log in Admin → Media Connect, with the admin's
  approvals and rejections.
- **Storage:** our own Cloudflare storage (video in 16 MB parts). The site never depends on the outside link.
- **Preview links:** `https://kerensluxury.com/product/item-<id>?media=<med_…>&t=<signed>` — valid 14 days,
  `noindex`, shows the item page with the new media and a "Preview" bar. Without a valid signature (or an
  admin login) the page is the normal public one.

## Media records

Each media has: `id` (med_…), item, kind, our URL, poster, width/height, bytes, SHA-256, MIME, house model,
status (`preview` → `approved` | `rejected`), origin (chatgpt | claude | drive | admin), source link,
`ai_generated`, generator, quality notes, dates. Nothing is deleted; rejected media stays in the record.

## House Models library (official registry)

Imported by Ben/Keren in the admin (House Models → ייבוא ZIP) from the package with `house_models_registry.json`.
Each model keeps its registry id (`KR-HM-…`) for good: an existing model is never renamed or recreated, a
different name or identity version is reported as a conflict and left unchanged. Reference photos are stored
byte for byte (SHA-256 checked against the registry). Status per reference: `anchor` (the original identity
reference, never replaced), `candidate` (supplementary view, not approved), `approved` / `rejected` (decided
by Ben/Keren on the model page). Remote references (Naomi, fal.media) are downloaded by the server; if a
download fails, nothing is stored and no substitute is made. "בדיקת תקינות" checks every profile: the
anchors exist, their checksums match the registry, and every stored file is present in storage unchanged.

