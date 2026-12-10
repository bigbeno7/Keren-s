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
];

/** Columns added after launch (ALTER fails harmlessly when the column already exists). */
const COLUMNS = [
  `ALTER TABLE items ADD COLUMN info_images TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE rentals ADD COLUMN prev_status TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE items ADD COLUMN set_id TEXT NOT NULL DEFAULT ''`,
  // Inquiries: personal link for the customer, what she did there, and when Keren last looked.
  `ALTER TABLE leads ADD COLUMN token TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN customer_action TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN customer_action_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE leads ADD COLUMN seen_at TEXT NOT NULL DEFAULT ''`,
];

let ready: Promise<void> | null = null;

export async function db(): Promise<D1Database> {
  const env = await getEnv();
  if (!ready) {
    ready = env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)))
      .then(() => Promise.all(COLUMNS.map((c) => env.DB.prepare(c).run().catch(() => null)))) // "duplicate column" once added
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
