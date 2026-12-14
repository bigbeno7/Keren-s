import "server-only";
import { getEnv } from "./env";

/**
 * Schema is created lazily on first use (idempotent `IF NOT EXISTS`), so a
 * fresh D1 database works without a separate migration step on deploy.
 * Bump SCHEMA_VERSION and append statements to evolve it.
 */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    designer TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'ready-to-wear',
    size TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '',
    rental_price INTEGER NOT NULL DEFAULT 0,
    value INTEGER NOT NULL DEFAULT 0,
    condition TEXT NOT NULL DEFAULT 'excellent',
    description TEXT NOT NULL DEFAULT '',
    images TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS customers_phone ON customers(phone)`,
  `CREATE TABLE IF NOT EXISTS rentals (
    id TEXT PRIMARY KEY,
    number INTEGER NOT NULL,
    customer_id TEXT NOT NULL,
    event_date TEXT NOT NULL,
    pickup_date TEXT NOT NULL,
    return_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    payment_status TEXT NOT NULL DEFAULT 'unpaid',
    total INTEGER NOT NULL DEFAULT 0,
    paid INTEGER NOT NULL DEFAULT 0,
    deposit_held INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'admin',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS rentals_dates ON rentals(pickup_date, return_date)`,
  `CREATE TABLE IF NOT EXISTS rental_items (
    rental_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    price INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (rental_id, item_id)
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    network TEXT NOT NULL,
    post_id TEXT NOT NULL DEFAULT '',
    permalink TEXT NOT NULL DEFAULT '',
    caption TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS posts_item ON posts(item_id)`,
  `CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    event_date TEXT NOT NULL DEFAULT '',
    wanted TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    fitting_at TEXT NOT NULL DEFAULT '',
    items TEXT NOT NULL DEFAULT '[]',
    rental_id TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS leads_status ON leads(status, fitting_at)`,
  `CREATE INDEX IF NOT EXISTS leads_customer ON leads(customer_id)`,
  `CREATE TABLE IF NOT EXISTS subscribers (
    email TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    customer_id TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    consent_at TEXT NOT NULL,
    unsubscribed_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS item_sets (
    id TEXT PRIMARY KEY,
    price INTEGER NOT NULL DEFAULT 0
  )`,
  // Money in and out of a rental, append-only (amount < 0 = refund). rentals.paid = SUM(amount) of live rows.
  `CREATE TABLE IF NOT EXISTS rental_payments (
    id TEXT PRIMARY KEY,
    rental_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'payment',
    method TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    origin TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    removed_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS rental_payments_rental ON rental_payments(rental_id)`,
  // Extra charges (zipper, stain, damage, late…), mostly entered at return. Soft-removed, never deleted.
  `CREATE TABLE IF NOT EXISTS rental_charges (
    id TEXT PRIMARY KEY,
    rental_id TEXT NOT NULL,
    item_id TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'other',
    amount INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    origin TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    removed_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS rental_charges_rental ON rental_charges(rental_id)`,
  // History of a rental: one Hebrew line per thing that happened.
  `CREATE TABLE IF NOT EXISTS rental_events (
    id TEXT PRIMARY KEY,
    rental_id TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT '',
    text TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS rental_events_rental ON rental_events(rental_id, created_at)`,
  // Contracts: a frozen snapshot the customer signs on her phone at /c/<token>.
  `CREATE TABLE IF NOT EXISTS rental_contracts (
    id TEXT PRIMARY KEY,
    rental_id TEXT NOT NULL,
    token TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT '',
    snapshot TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    signed_at TEXT NOT NULL DEFAULT '',
    signed_name TEXT NOT NULL DEFAULT '',
    signed_ip TEXT NOT NULL DEFAULT '',
    signed_ua TEXT NOT NULL DEFAULT '',
    superseded_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS rental_contracts_rental ON rental_contracts(rental_id, created_at)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS rental_contracts_token ON rental_contracts(token)`,
  // Condition photos at handover and at return (never deleted).
  `CREATE TABLE IF NOT EXISTS rental_photos (
    id TEXT PRIMARY KEY,
    rental_id TEXT NOT NULL,
    item_id TEXT NOT NULL DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'pickup',
    url TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS rental_photos_rental ON rental_photos(rental_id)`,
  // Store credit (from a cancellation) and where it was used.
  `CREATE TABLE IF NOT EXISTS customer_credits (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    source_rental_id TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    voided_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS customer_credits_customer ON customer_credits(customer_id)`,
  `CREATE TABLE IF NOT EXISTS credit_uses (
    id TEXT PRIMARY KEY,
    credit_id TEXT NOT NULL,
    rental_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    voided_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS credit_uses_credit ON credit_uses(credit_id)`,
  // Dates an item cannot be rented (cleaner, repair…). to_date '9999-12-31' = until Keren ends it.
  // Fitting room (תא מדידה): a visitor signs in with name + phone, uploads her photo and tries pieces on with AI.
  // Photos and results live in KV with a 30-day expiry; rows are purged after the same time.
  `CREATE TABLE IF NOT EXISTS tryon_sessions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    height INTEGER NOT NULL DEFAULT 0,
    usual_size TEXT NOT NULL DEFAULT '',
    marketing INTEGER NOT NULL DEFAULT 0,
    photo TEXT NOT NULL DEFAULT '',
    device TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    last_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS tryon_sessions_phone ON tryon_sessions(phone)`,
  `CREATE TABLE IF NOT EXISTS tryon_images (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    phone TEXT NOT NULL,
    device TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT '',
    item_ids TEXT NOT NULL DEFAULT '[]',
    photo TEXT NOT NULL DEFAULT '',
    result TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS tryon_images_session ON tryon_images(session_id)`,
  `CREATE INDEX IF NOT EXISTS tryon_images_created ON tryon_images(created_at)`,
  `CREATE TABLE IF NOT EXISTS item_blocks (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    from_date TEXT NOT NULL,
    to_date TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT 'other',
    note TEXT NOT NULL DEFAULT '',
    rental_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    removed_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS item_blocks_item ON item_blocks(item_id, from_date)`,
  // Days / hours the showroom is closed for fittings (holiday, busy day). start = end = '' → the whole day.
  `CREATE TABLE IF NOT EXISTS fitting_blocks (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    start TEXT NOT NULL DEFAULT '',
    end TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS fitting_blocks_date ON fitting_blocks(date)`,
  /* ── KEREN'S Media Connect (see server/connect.ts) ── */
  // House models: the fixed cast of AI models used for item media. id = "HM-XXXXXX".
  `CREATE TABLE IF NOT EXISTS house_models (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    face TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    refs TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // Reference photos of a house model, kept byte for byte (KV p/<id>). status: anchor (the fixed original
  // identity reference, never replaced) | candidate (not approved: never an identity master) | approved | rejected.
  `CREATE TABLE IF NOT EXISTS house_model_refs (
    id TEXT PRIMARY KEY,
    model_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    src TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    bytes INTEGER NOT NULL DEFAULT 0,
    w INTEGER NOT NULL DEFAULT 0,
    h INTEGER NOT NULL DEFAULT 0,
    mime TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    decided_at TEXT NOT NULL DEFAULT '',
    UNIQUE (model_id, sha256)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_house_model_refs_model ON house_model_refs(model_id, status)`,
  // Videos made in the admin from an on-model photo (fal image-to-video). The result is imported as a preview.
  `CREATE TABLE IF NOT EXISTS gen_jobs (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    model_id TEXT NOT NULL DEFAULT '',
    start_src TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    request_id TEXT NOT NULL DEFAULT '',
    status_url TEXT NOT NULL DEFAULT '',
    response_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'running',
    phase TEXT NOT NULL DEFAULT '',
    error TEXT NOT NULL DEFAULT '',
    asset_id TEXT NOT NULL DEFAULT '',
    still_asset_id TEXT NOT NULL DEFAULT '',
    prompt TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    finished_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_gen_jobs_item ON gen_jobs(item_id, created_at)`,
  // Every tracked image / video of an item: imported previews and gallery media with a model.
  // status: preview (waiting for Ben/Keren) | approved (published by them) | rejected. Never deleted.
  `CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    src TEXT NOT NULL,
    poster TEXT NOT NULL DEFAULT '',
    w INTEGER NOT NULL DEFAULT 0,
    h INTEGER NOT NULL DEFAULT 0,
    bytes INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT NOT NULL DEFAULT '',
    mime TEXT NOT NULL DEFAULT '',
    model_id TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'preview',
    origin TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    ai_generated INTEGER NOT NULL DEFAULT 1,
    generator TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    decided_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS media_assets_src ON media_assets(src)`,
  `CREATE INDEX IF NOT EXISTS media_assets_item ON media_assets(item_id, status)`,
  `CREATE INDEX IF NOT EXISTS media_assets_sha ON media_assets(sha256)`,
  // Import jobs (API, MCP, Drive inbox). status: running | done | duplicate | failed.
  `CREATE TABLE IF NOT EXISTS media_jobs (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    model_id TEXT NOT NULL DEFAULT '',
    origin TEXT NOT NULL DEFAULT '',
    idem_key TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'running',
    error TEXT NOT NULL DEFAULT '',
    asset_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    finished_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS media_jobs_idem ON media_jobs(origin, idem_key)`,
  `CREATE INDEX IF NOT EXISTS media_jobs_item ON media_jobs(item_id, created_at)`,
  // Who did what through Media Connect (and the admin's decisions on that media).
  `CREATE TABLE IF NOT EXISTS connect_log (
    id TEXT PRIMARY KEY,
    at TEXT NOT NULL,
    actor TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL DEFAULT '',
    item_id TEXT NOT NULL DEFAULT '',
    ok INTEGER NOT NULL DEFAULT 1,
    detail TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS connect_log_at ON connect_log(at)`,
  `CREATE INDEX IF NOT EXISTS connect_log_actor ON connect_log(actor, at)`,
];

/** Columns added after launch (ALTER fails harmlessly when the column already exists). */
const COLUMNS = [
  // Items: an optional short video of the piece ({ src, poster } as JSON, '' = none).
  `ALTER TABLE items ADD COLUMN video TEXT NOT NULL DEFAULT ''`,
  // Customers: how she wants to receive her contract (whatsapp | sms | email).
  `ALTER TABLE customers ADD COLUMN contract_via TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE items ADD COLUMN info_images TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE rentals ADD COLUMN prev_status TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE items ADD COLUMN set_id TEXT NOT NULL DEFAULT ''`,
  // Inquiries: personal link for the customer, what she did there, and when Keren last looked.
  `ALTER TABLE leads ADD COLUMN token TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN customer_action TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN customer_action_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN seen_at TEXT NOT NULL DEFAULT ''`,
  // Rentals: how the price was built (so the contract and receipt can show it).
  `ALTER TABLE rentals ADD COLUMN extra_days INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE rentals ADD COLUMN extra_day_fee INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE rentals ADD COLUMN set_discount INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE rentals ADD COLUMN adjustment INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE rentals ADD COLUMN adjustment_note TEXT NOT NULL DEFAULT ''`,
  // -1 = not set (older rentals): the hold is then the rental total, as in the draft terms.
  `ALTER TABLE rentals ADD COLUMN deposit_amount INTEGER NOT NULL DEFAULT -1`,
  `ALTER TABLE rentals ADD COLUMN credit_used INTEGER NOT NULL DEFAULT 0`,
  // Handover / return / security hold.
  `ALTER TABLE rentals ADD COLUMN picked_up_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rentals ADD COLUMN returned_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rentals ADD COLUMN hold_method TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rentals ADD COLUMN hold_released_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rentals ADD COLUMN hold_captured INTEGER NOT NULL DEFAULT 0`,
  /** A paper contract signed in the showroom (the digital one lives in rental_contracts). */
  `ALTER TABLE rentals ADD COLUMN contract_signed_at TEXT NOT NULL DEFAULT ''`,
  // Cancellation.
  `ALTER TABLE rentals ADD COLUMN cancelled_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rentals ADD COLUMN cancelled_by TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rentals ADD COLUMN cancel_reason TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rentals ADD COLUMN cancel_outcome TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rentals ADD COLUMN refund_amount INTEGER NOT NULL DEFAULT 0`,
  // Per piece: price before the set discount, condition at handover and at return.
  `ALTER TABLE rental_items ADD COLUMN list_price INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE rental_items ADD COLUMN condition_out TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rental_items ADD COLUMN notes_out TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rental_items ADD COLUMN condition_in TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE rental_items ADD COLUMN notes_in TEXT NOT NULL DEFAULT ''`,
  // Rental numbers are unique (a rare double tap retries with the next number). Fails harmlessly
  // if old data ever had a duplicate.
  `CREATE UNIQUE INDEX IF NOT EXISTS rentals_number ON rentals(number)`,
  // Inquiries: how the fitting went, why it was lost, when to get back to her.
  /** 'came' | 'no_show' | '' */
  `ALTER TABLE leads ADD COLUMN outcome TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN lost_reason TEXT NOT NULL DEFAULT ''`,
  /** "YYYY-MM-DD" or '' */
  `ALTER TABLE leads ADD COLUMN follow_up_at TEXT NOT NULL DEFAULT ''`,
  /** When Keren sent the fitting reminder / her personal link, and when she first opened it. */
  `ALTER TABLE leads ADD COLUMN reminded_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN link_sent_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN opened_at TEXT NOT NULL DEFAULT ''`,
  /** Last change Keren made that the customer should hear about ("קרן העבירה את המדידה ל…"), and when she told her. */
  `ALTER TABLE leads ADD COLUMN keren_event TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN keren_event_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN keren_event_msg TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN notified_at TEXT NOT NULL DEFAULT ''`,
  /** The name typed on the website form — shown on her personal page instead of the stored customer name. */
  `ALTER TABLE leads ADD COLUMN contact_name TEXT NOT NULL DEFAULT ''`,
  `CREATE INDEX IF NOT EXISTS leads_rental ON leads(rental_id)`,
  // Site requests: id made in the browser, so a second tap / the WhatsApp message point to the same request.
  `ALTER TABLE rentals ADD COLUMN ref TEXT NOT NULL DEFAULT ''`,
  // Photos taken off an item (or replaced by a studio render): kept, never deleted, so they can be restored.
  `ALTER TABLE items ADD COLUMN removed_images TEXT NOT NULL DEFAULT '[]'`,
  // Media Connect: the house model chosen for the item's next photos / video ('' = none chosen).
  `ALTER TABLE items ADD COLUMN house_model TEXT NOT NULL DEFAULT ''`,
  // House models from the official registry (KR-HM-…): English name and the registry entry as JSON.
  `ALTER TABLE house_models ADD COLUMN name_en TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE house_models ADD COLUMN registry TEXT NOT NULL DEFAULT ''`,
];

/**
 * Data moves that must run after COLUMNS, one by one. Each is idempotent.
 *  - Rentals from before the payments ledger: their single "paid" number becomes one ledger row,
 *    so the ledger (and the paid column derived from it) starts from what Keren already recorded.
 */
const MIGRATIONS = [
  `INSERT INTO rental_payments (id, rental_id, amount, kind, method, note, origin, created_at)
   SELECT 'legacy' || id, id, paid, 'payment', '', 'נרשם לפני רישום התשלומים המפורט', 'legacy', updated_at FROM rentals
   WHERE paid > 0 AND NOT EXISTS (SELECT 1 FROM rental_payments p WHERE p.rental_id = rentals.id)`,
  // Needs rentals.ref from COLUMNS (which run in parallel), hence here.
  `CREATE UNIQUE INDEX IF NOT EXISTS rentals_ref ON rentals(ref) WHERE ref != ''`,
];

let ready: Promise<void> | null = null;

export async function db(): Promise<D1Database> {
  const env = await getEnv();
  if (!ready) {
    ready = env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)))
      .then(() => Promise.all(COLUMNS.map((c) => env.DB.prepare(c).run().catch(() => null)))) // "duplicate column" once added
      .then(async () => { for (const m of MIGRATIONS) await env.DB.prepare(m).run(); })
      .then(() => undefined);
    ready.catch(() => { ready = null; });
  }
  await ready;
  return env.DB;
}

export async function all<T>(sql: string, ...params: unknown[]): Promise<T[]> {
  const d = await db();
  const r = await d.prepare(sql).bind(...params).all<T>();
  return r.results ?? [];
}

export async function first<T>(sql: string, ...params: unknown[]): Promise<T | null> {
  const d = await db();
  return (await d.prepare(sql).bind(...params).first<T>()) ?? null;
}

export async function run(sql: string, ...params: unknown[]) {
  const d = await db();
  return d.prepare(sql).bind(...params).run();
}

export const now = () => new Date().toISOString();

/** Short, URL-safe random id (no ambiguous characters). */
export function newId(len = 10) {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}
