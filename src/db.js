// Postgres si existe DATABASE_URL (Railway / Neon / Vercel Postgres); si no, PGlite en ./data (solo desarrollo local).
let client;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  estado JSONB NOT NULL DEFAULT '{}'::jsonb,
  puntos JSONB NOT NULL DEFAULT '{}'::jsonb,
  total INTEGER NOT NULL DEFAULT 0,
  jev JSONB,
  jev_status TEXT,
  creado TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now()
);`;

export async function db() {
  if (client) return client;
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import("pg");
    const local = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: local || process.env.PGSSL === "off" ? false : { rejectUnauthorized: false },
      max: 5,
    });
    client = { query: (sql, params) => pool.query(sql, params) };
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const lite = new PGlite(process.env.PGLITE_DIR || "./data");
    client = { query: (sql, params) => lite.query(sql, params) };
    console.log("Sin DATABASE_URL: usando PGlite local en ./data");
  }
  await client.query(SCHEMA);
  return client;
}
