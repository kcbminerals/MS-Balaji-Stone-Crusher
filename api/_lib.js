/**
 * Shared server code for the API functions (Vercel serverless, Node 18+).
 * Files starting with "_" are not exposed as routes by Vercel.
 *
 * Environment variables:
 *   DATABASE_URL  Postgres connection string (Neon / Vercel Postgres / Supabase / any)
 *   AUTH_SECRET   long random string used to sign login sessions
 */
const crypto = require('crypto');
const { Pool } = require('pg');

/* ---------------- database ---------------- */

let pool;
function db() {
  if (!pool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw httpError(500, 'DATABASE_URL is not set on the server');
    const local = /localhost|127\.0\.0\.1/.test(url);
    pool = new Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 10000,
      ssl: local || /sslmode=disable/.test(url) ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id          SERIAL PRIMARY KEY,
  username    TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('admin','manager','partner','entry')),
  pass_hash   TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sales (
  id          TEXT PRIMARY KEY,
  date        DATE NOT NULL,
  material    TEXT NOT NULL,
  qty         NUMERIC NOT NULL DEFAULT 0,
  unit        TEXT NOT NULL DEFAULT '',
  rate        NUMERIC NOT NULL DEFAULT 0,
  amount      NUMERIC NOT NULL,
  customer    TEXT NOT NULL DEFAULT '',
  payment     TEXT NOT NULL DEFAULT 'Cash',
  notes       TEXT NOT NULL DEFAULT '',
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sales_date_idx ON sales(date);
CREATE INDEX IF NOT EXISTS sales_customer_idx ON sales(customer);
CREATE TABLE IF NOT EXISTS expenses (
  id          TEXT PRIMARY KEY,
  date        DATE NOT NULL,
  category    TEXT NOT NULL,
  amount      NUMERIC NOT NULL,
  paid_by     TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expenses_date_idx ON expenses(date);
CREATE TABLE IF NOT EXISTS backups (
  id          SERIAL PRIMARY KEY,
  kind        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  sales_count INTEGER NOT NULL DEFAULT 0,
  exp_count   INTEGER NOT NULL DEFAULT 0,
  snapshot    JSONB NOT NULL
);
`;

let schemaReady;
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = db().query(SCHEMA).catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

/* ---------------- errors & http helpers ---------------- */

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

/** Wraps a handler: JSON in/out, method routing, schema bootstrap, error mapping. */
function route(methods) {
  return async (req, res) => {
    try {
      const fn = methods[req.method];
      if (!fn) {
        res.setHeader('Allow', Object.keys(methods).join(', '));
        throw httpError(405, 'Method not allowed');
      }
      await ensureSchema();
      const out = await fn(req, res);
      if (!res.writableEnded) res.status(200).json(out === undefined ? { ok: true } : out);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);
      if (!res.writableEnded) {
        res.status(status).json({ ok: false, error: status >= 500 && !e.status ? 'Server error' : e.message });
      }
    }
  };
}

function body(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  if (!b || typeof b !== 'object') throw httpError(400, 'Invalid request body');
  return b;
}

/* ---------------- passwords ---------------- */

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

/* ---------------- sessions (signed tokens, 30 days) ---------------- */

const SESSION_DAYS = 30;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw httpError(500, 'AUTH_SECRET is not set (min 16 characters) on the server');
  return s;
}

function b64u(buf) { return Buffer.from(buf).toString('base64url'); }

function signToken(user) {
  const payload = b64u(JSON.stringify({ uid: user.id, exp: Date.now() + SESSION_DAYS * 864e5 }));
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function readToken(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const good = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch { return null; }
}

/** Authenticates the request and checks the role. Always re-reads the user from the
 *  database, so removing / disabling a user or changing a role takes effect at once. */
async function auth(req, allowedRoles) {
  const h = req.headers.authorization || '';
  const p = readToken(h.startsWith('Bearer ') ? h.slice(7) : '');
  if (!p) throw httpError(401, 'Please log in again');
  const { rows } = await db().query('SELECT id, username, name, role, active FROM users WHERE id=$1', [p.uid]);
  const u = rows[0];
  if (!u || !u.active) throw httpError(401, 'This login is no longer active');
  if (allowedRoles && !allowedRoles.includes(u.role)) throw httpError(403, 'Your role is not allowed to do this');
  return u;
}

/* ---------------- validation & shaping ---------------- */

function str(v, max = 200) { return String(v == null ? '' : v).trim().slice(0, max); }
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)); }

const SALE_COLS = `id, to_char(date,'YYYY-MM-DD') AS date, material, qty::float8 AS qty, unit,
  rate::float8 AS rate, amount::float8 AS amount, customer, payment, notes`;
const EXP_COLS = `id, to_char(date,'YYYY-MM-DD') AS date, category, amount::float8 AS amount,
  paid_by AS "paidBy", notes`;

function cleanSale(s) {
  const id = str(s.id, 40);
  if (!/^[\w-]{6,40}$/.test(id)) throw httpError(400, 'Bad entry id');
  if (!isDate(str(s.date, 10))) throw httpError(400, 'Bad date');
  const amount = num(s.amount);
  if (!(amount > 0)) throw httpError(400, 'Amount must be above zero');
  return {
    id, date: str(s.date, 10), material: str(s.material, 60) || 'Other',
    qty: Math.max(0, num(s.qty)), unit: str(s.unit, 30), rate: Math.max(0, num(s.rate)),
    amount, customer: str(s.customer, 120), payment: str(s.payment, 40) || 'Cash', notes: str(s.notes, 300),
  };
}

function cleanExpense(e) {
  const id = str(e.id, 40);
  if (!/^[\w-]{6,40}$/.test(id)) throw httpError(400, 'Bad entry id');
  if (!isDate(str(e.date, 10))) throw httpError(400, 'Bad date');
  const amount = num(e.amount);
  if (!(amount > 0)) throw httpError(400, 'Amount must be above zero');
  return {
    id, date: str(e.date, 10), category: str(e.category, 60) || 'Other', amount,
    paidBy: str(e.paidBy, 60), notes: str(e.notes, 300),
  };
}

async function insertSale(client, s, userId) {
  await client.query(
    `INSERT INTO sales (id,date,material,qty,unit,rate,amount,customer,payment,notes,created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (id) DO NOTHING`,
    [s.id, s.date, s.material, s.qty, s.unit, s.rate, s.amount, s.customer, s.payment, s.notes, userId]);
}

async function insertExpense(client, e, userId) {
  await client.query(
    `INSERT INTO expenses (id,date,category,amount,paid_by,notes,created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
    [e.id, e.date, e.category, e.amount, e.paidBy, e.notes, userId]);
}

async function readAll(client = db()) {
  const [s, e] = await Promise.all([
    client.query(`SELECT ${SALE_COLS} FROM sales ORDER BY date, created_at`),
    client.query(`SELECT ${EXP_COLS} FROM expenses ORDER BY date, created_at`),
  ]);
  return { sales: s.rows, expenses: e.rows };
}

/** Stores a full snapshot of the data inside Postgres (kept: newest 90). */
async function makeSnapshot(kind, client = db()) {
  const data = await readAll(client);
  await client.query(
    'INSERT INTO backups (kind, sales_count, exp_count, snapshot) VALUES ($1,$2,$3,$4)',
    [kind, data.sales.length, data.expenses.length, JSON.stringify(data)]);
  await client.query(
    'DELETE FROM backups WHERE id NOT IN (SELECT id FROM backups ORDER BY id DESC LIMIT 90)');
  return { sales: data.sales.length, expenses: data.expenses.length };
}

module.exports = {
  db, ensureSchema, route, body, httpError, auth,
  hashPassword, verifyPassword, signToken,
  str, num, isDate, cleanSale, cleanExpense, insertSale, insertExpense,
  readAll, makeSnapshot, SALE_COLS, EXP_COLS,
};
