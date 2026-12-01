import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

/** node:sqlite rejects undefined/boolean — normalise params. */
function clean(v) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v !== null && typeof v === 'object' && !(v instanceof Uint8Array)) return JSON.stringify(v);
  return v;
}
function cleanParams(params) {
  if (params == null) return [];
  if (Array.isArray(params)) return params.map(clean);
  if (typeof params === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(params)) out[k] = clean(v);
    return [out];
  }
  return [clean(params)];
}

export const q = {
  all: (sql, params) => db.prepare(sql).all(...cleanParams(params)),
  get: (sql, params) => db.prepare(sql).get(...cleanParams(params)),
  run: (sql, params) => db.prepare(sql).run(...cleanParams(params)),
};

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Build an INSERT from an object, ignoring keys not in `allowed`. */
export function insert(table, obj, allowed) {
  const keys = Object.keys(obj).filter((k) => !allowed || allowed.includes(k));
  const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map((k) => '@' + k).join(',')})`;
  const params = Object.fromEntries(keys.map((k) => [k, obj[k]]));
  return Number(q.run(sql, params).lastInsertRowid);
}

export function update(table, id, obj, allowed) {
  const keys = Object.keys(obj).filter((k) => !allowed || allowed.includes(k));
  if (!keys.length) return 0;
  const sql = `UPDATE ${table} SET ${keys.map((k) => `${k}=@${k}`).join(',')} WHERE id=@__id`;
  const params = Object.fromEntries(keys.map((k) => [k, obj[k]]));
  params.__id = id;
  return Number(q.run(sql, params).changes);
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'agent',          -- admin | manager | agent
  phone TEXT,
  color TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS channels (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'paid',            -- paid | organic | offline | referral
  color TEXT NOT NULL DEFAULT '#0d9488'
);

CREATE TABLE IF NOT EXISTS integrations (
  id INTEGER PRIMARY KEY,
  provider TEXT NOT NULL,                       -- meta_ads, google_ads, tiktok_ads ...
  channel_id INTEGER REFERENCES channels(id),
  account_name TEXT NOT NULL,
  account_id TEXT,
  credentials_enc TEXT,                         -- AES-256-GCM encrypted JSON
  inbound_token TEXT NOT NULL,                  -- token for inbound lead webhook
  status TEXT NOT NULL DEFAULT 'connected',     -- connected | error | paused
  last_sync_at TEXT,
  last_error TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  channel_id INTEGER REFERENCES channels(id),
  integration_id INTEGER REFERENCES integrations(id) ON DELETE SET NULL,
  external_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',        -- active | paused | ended
  budget REAL,
  start_date TEXT,
  end_date TEXT,
  utm_campaign TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS campaign_spend (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  impressions INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual',        -- manual | sync | api
  UNIQUE(campaign_id, date, source)
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT,
  email TEXT,
  phone TEXT,
  alt_phone TEXT,
  company TEXT,
  job_title TEXT,
  street TEXT, city TEXT, state TEXT, zip TEXT, country TEXT,
  website TEXT,
  stage TEXT NOT NULL DEFAULT 'new',
  temperature TEXT DEFAULT 'warm',              -- hot | warm | cold
  score INTEGER DEFAULT 0,
  channel_id INTEGER REFERENCES channels(id),
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
  integration_id INTEGER REFERENCES integrations(id) ON DELETE SET NULL,
  source_detail TEXT,                           -- e.g. "Spring promo form", "Booth #12"
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_term TEXT, utm_content TEXT,
  landing_page TEXT, referrer TEXT,
  created_by INTEGER REFERENCES users(id),      -- who input it
  created_via TEXT DEFAULT 'manual',            -- manual | api | webhook | import | integration
  assigned_to INTEGER REFERENCES users(id),     -- who got the lead
  assigned_at TEXT,
  acquisition_cost REAL,                        -- explicit cost override; else allocated from campaign spend
  estimated_value REAL DEFAULT 0,
  revenue REAL DEFAULT 0,
  won_at TEXT,
  lost_reason TEXT,
  first_contact_at TEXT,
  first_contact_by INTEGER REFERENCES users(id),
  first_contact_method TEXT,
  last_contact_at TEXT,
  next_follow_up_at TEXT,
  tags TEXT DEFAULT '[]',
  custom TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_leads_campaign ON leads(campaign_id);
CREATE INDEX IF NOT EXISTS idx_leads_channel ON leads(channel_id);
CREATE INDEX IF NOT EXISTS idx_leads_assigned ON leads(assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at);

CREATE TABLE IF NOT EXISTS lead_notes (
  id INTEGER PRIMARY KEY,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  body TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  type TEXT NOT NULL,           -- created | call | sms | email | meeting | stage_change | assignment | note | system
  direction TEXT,               -- outbound | inbound
  outcome TEXT,                 -- connected | voicemail | no_answer | busy | wrong_number ...
  duration_sec INTEGER,
  subject TEXT,
  body TEXT,
  meta TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_act_lead ON activities(lead_id, created_at);

CREATE TABLE IF NOT EXISTS stage_history (
  id INTEGER PRIMARY KEY,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  from_stage TEXT,
  to_stage TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS api_keys (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes TEXT NOT NULL DEFAULT '["read","write"]',
  created_by INTEGER REFERENCES users(id),
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS webhooks (
  id INTEGER PRIMARY KEY,
  url TEXT NOT NULL,
  events TEXT NOT NULL DEFAULT '["*"]',
  secret TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  last_status INTEGER,
  last_delivery_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plugins (
  key TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0,
  config TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- Cost attribution: a lead's effective cost is its explicit acquisition_cost,
-- otherwise its campaign's total spend split evenly across that campaign's leads.
CREATE VIEW IF NOT EXISTS v_campaign_totals AS
  SELECT c.id AS campaign_id,
         COALESCE((SELECT SUM(amount) FROM campaign_spend s WHERE s.campaign_id = c.id), 0) AS spend,
         (SELECT COUNT(*) FROM leads l WHERE l.campaign_id = c.id AND l.deleted_at IS NULL) AS lead_count,
         (SELECT COUNT(*) FROM leads l WHERE l.campaign_id = c.id AND l.deleted_at IS NULL AND l.acquisition_cost IS NULL) AS unpriced_leads,
         (SELECT COALESCE(SUM(acquisition_cost),0) FROM leads l WHERE l.campaign_id = c.id AND l.deleted_at IS NULL AND l.acquisition_cost IS NOT NULL) AS priced_cost
  FROM campaigns c;

CREATE VIEW IF NOT EXISTS v_lead_cost AS
  SELECT l.id AS lead_id,
         CASE
           WHEN l.acquisition_cost IS NOT NULL THEN l.acquisition_cost
           WHEN t.unpriced_leads > 0 THEN MAX(t.spend - t.priced_cost, 0) * 1.0 / t.unpriced_leads
           ELSE 0
         END AS cost
  FROM leads l LEFT JOIN v_campaign_totals t ON t.campaign_id = l.campaign_id;
`;

export function migrate() {
  db.exec(SCHEMA);
}
