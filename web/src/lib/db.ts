// Private order details and evidence, kept off-chain in PostgreSQL. With DATABASE_URL set this uses a real
// Postgres server; without it, an embedded Postgres (PGlite) stored in ./data, so it runs with no setup.
import "server-only";

type Row = Record<string, unknown>;
type Db = { query: <T extends Row = Row>(sql: string, params?: unknown[]) => Promise<T[]> };

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS invoices (
    ref TEXT PRIMARY KEY,
    merchant TEXT NOT NULL,
    merchant_name TEXT NOT NULL,
    description TEXT NOT NULL,
    terms TEXT NOT NULL DEFAULT '',
    token TEXT NOT NULL,
    amount TEXT NOT NULL,
    customer TEXT NOT NULL,
    salt TEXT NOT NULL,
    commitment TEXT NOT NULL UNIQUE,
    invoice_id TEXT,               -- set once the createInvoice transaction is confirmed
    create_tx TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS invoices_merchant ON invoices (merchant, created_at DESC);
  CREATE TABLE IF NOT EXISTS evidence (
    ref TEXT NOT NULL REFERENCES invoices(ref),
    kind TEXT NOT NULL CHECK (kind IN ('fulfillment', 'dispute')),
    body TEXT NOT NULL,
    hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (ref, kind)
  );
`;

let dbPromise: Promise<Db> | null = null;

async function open(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "0" ? false : { rejectUnauthorized: false } });
    await pool.query(SCHEMA);
    return { query: async (sql, params) => (await pool.query(sql, params as unknown[])).rows };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  // Serverless hosts (Vercel) only allow writing to /tmp. Data there is temporary: set DATABASE_URL for real storage.
  const dir = process.env.PGLITE_DIR || (process.env.VERCEL ? "/tmp/pglite" : "./data/pglite");
  if (process.env.VERCEL && !process.env.PGLITE_DIR) console.warn("DATABASE_URL is not set: using temporary storage in /tmp. Connect a Postgres database (e.g. Neon) to keep order details.");
  (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  await pg.exec(SCHEMA);
  return { query: async <T extends Row>(sql: string, params?: unknown[]) => (await pg.query<T>(sql, params as unknown[])).rows };
}

export const db = () => (dbPromise ??= open());

export type InvoiceRow = {
  ref: string; merchant: string; merchant_name: string; description: string; terms: string; token: string; amount: string;
  customer: string; salt: string; commitment: string; invoice_id: string | null; create_tx: string | null; created_at: string;
};
export type EvidenceRow = { ref: string; kind: "fulfillment" | "dispute"; body: string; hash: string; created_at: string };

export async function getInvoice(ref: string) {
  const [row] = await (await db()).query<InvoiceRow>("SELECT * FROM invoices WHERE ref = $1", [ref.toUpperCase()]);
  return row ?? null;
}

export async function getEvidence(ref: string) {
  return (await db()).query<EvidenceRow>("SELECT * FROM evidence WHERE ref = $1", [ref.toUpperCase()]);
}
