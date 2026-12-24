// Postgres online (DATABASE_URL); an embedded Postgres in ./data on your own computer.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS players (wallet text PRIMARY KEY, charges int NOT NULL, energy int NOT NULL, energy_day date NOT NULL DEFAULT CURRENT_DATE, brushes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS nonces (nonce text PRIMARY KEY, wallet text NOT NULL, message text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS art (id serial PRIMARY KEY, artist text NOT NULL REFERENCES players, title text NOT NULL, hash text NOT NULL UNIQUE, png bytea NOT NULL, likes int NOT NULL DEFAULT 0, boosted_until timestamptz, uri_tier int, uri text, token_id int, minted_tier int, mint_tx text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS votes (id serial PRIMARY KEY, art_id int NOT NULL REFERENCES art, wallet text NOT NULL, weight int NOT NULL, UNIQUE (art_id, wallet));
CREATE TABLE IF NOT EXISTS claims (id text PRIMARY KEY, wallet text NOT NULL, amount int NOT NULL, done boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS rewards (id serial PRIMARY KEY, wallet text NOT NULL, amount int NOT NULL, reason text NOT NULL, once_key text NOT NULL UNIQUE, claim_id text REFERENCES claims, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS orders (id text PRIMARY KEY, wallet text NOT NULL, kind text NOT NULL, art_id int, price int NOT NULL, done boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS theme_votes (week int NOT NULL, wallet text NOT NULL, theme int NOT NULL, PRIMARY KEY (week, wallet));
CREATE INDEX IF NOT EXISTS art_likes ON art (likes DESC);
CREATE INDEX IF NOT EXISTS rewards_wallet ON rewards (wallet);
CREATE INDEX IF NOT EXISTS orders_wallet ON orders (wallet) WHERE NOT done;
ALTER TABLE players ENABLE ROW LEVEL SECURITY; ALTER TABLE nonces ENABLE ROW LEVEL SECURITY; ALTER TABLE art ENABLE ROW LEVEL SECURITY; ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE claims ENABLE ROW LEVEL SECURITY; ALTER TABLE rewards ENABLE ROW LEVEL SECURITY; ALTER TABLE orders ENABLE ROW LEVEL SECURITY; ALTER TABLE theme_votes ENABLE ROW LEVEL SECURITY;`;

async function open() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    pool.on("error", (e) => console.error("Database connection lost:", e.message));
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SELECT pg_advisory_xact_lock(727274)"); // two servers starting together
      await c.query(SCHEMA);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
    return {
      q: async (s, p) => (await pool.query(s, p)).rows,
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query("BEGIN");
          const r = await fn(async (s, p) => (await c.query(s, p)).rows);
          await c.query("COMMIT");
          return r;
        } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; } finally { c.release(); }
      },
    };
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is missing. Add a Postgres database to this Vercel project.");
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  const dir = `./data/chain-${process.env.NEXT_PUBLIC_CHAIN_ID || 31337}`;
  mkdirSync("./data", { recursive: true });
  const lite = await PGlite.create(dir);
  await lite.exec(SCHEMA);
  return {
    q: async (s, p) => (await lite.query(s, p)).rows,
    tx: (fn) => lite.transaction((t) => fn(async (s, p) => (await t.query(s, p)).rows)),
  };
}
export function db() {
  const g = globalThis;
  g.__paperinkDb ||= open().catch((e) => { g.__paperinkDb = null; throw e; });
  return g.__paperinkDb;
}
