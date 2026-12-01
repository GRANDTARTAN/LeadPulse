import { Router } from 'express';
import { q, insert, update } from '../db.js';
import { requireRole, hashPassword, checkPassword, signToken, publicUser } from '../auth.js';
import { sha256, randomToken, hmac } from '../crypto.js';
import { plugins } from '../plugins/manager.js';
import { EVENTS } from '../events.js';
import { STAGES } from '../constants.js';

const COLORS = ['#0d9488', '#e11d48', '#14b8a6', '#f59e0b', '#f97316', '#0ea5e9', '#ef4444', '#22c55e'];

/* ---------- Auth (public) ---------- */
export const authPublic = Router();

authPublic.get('/status', (req, res) => {
  res.json({ needs_setup: q.get('SELECT COUNT(*) n FROM users').n === 0, company_name: getSetting('company_name', 'LeadPulse') });
});

/** First-run: create the initial admin. Only works while there are zero users. */
authPublic.post('/setup', (req, res) => {
  if (q.get('SELECT COUNT(*) n FROM users').n > 0) return res.status(400).json({ error: 'Already set up' });
  const { name, email, password, company_name } = req.body;
  if (!name || !email || !password || password.length < 8) return res.status(400).json({ error: 'Name, email and an 8+ character password are required' });
  const id = insert('users', { name, email, password_hash: hashPassword(password), role: 'admin', color: COLORS[0] });
  if (company_name) setSetting('company_name', company_name);
  const user = q.get('SELECT * FROM users WHERE id = ?', [id]);
  res.json({ token: signToken(user), user: publicUser(user) });
});

authPublic.post('/login', (req, res) => {
  const user = q.get('SELECT * FROM users WHERE email = ? AND active = 1', [req.body.email || '']);
  if (!user || !checkPassword(req.body.password || '', user.password_hash)) return res.status(401).json({ error: 'Invalid email or password' });
  res.json({ token: signToken(user), user: publicUser(user) });
});

/* ---------- Auth (signed in) ---------- */
export const authPrivate = Router();
authPrivate.get('/me', (req, res) => res.json(req.user));
authPrivate.post('/password', (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!checkPassword(req.body.current || '', u.password_hash)) return res.status(400).json({ error: 'Current password is incorrect' });
  if ((req.body.next || '').length < 8) return res.status(400).json({ error: 'New password must be 8+ characters' });
  q.run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(req.body.next), u.id]);
  res.json({ ok: true });
});

/* ---------- Users / team ---------- */
export const users = Router();
users.get('/', (req, res) =>
  res.json(q.all(`
    SELECT u.id, u.name, u.email, u.role, u.phone, u.color, u.active, u.created_at,
      (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.id AND l.deleted_at IS NULL) AS assigned,
      (SELECT COUNT(*) FROM leads l WHERE l.created_by = u.id AND l.deleted_at IS NULL) AS created,
      (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.id AND l.stage = 'won' AND l.deleted_at IS NULL) AS won
    FROM users u ORDER BY u.active DESC, u.name`)));

users.post('/', requireRole('admin'), (req, res) => {
  const { name, email, password, role = 'agent', phone } = req.body;
  if (!name || !email || !password || password.length < 8) return res.status(400).json({ error: 'Name, email and an 8+ character password are required' });
  if (q.get('SELECT id FROM users WHERE email = ?', [email])) return res.status(400).json({ error: 'Email already in use' });
  const n = q.get('SELECT COUNT(*) n FROM users').n;
  const id = insert('users', { name, email, phone, role, password_hash: hashPassword(password), color: COLORS[n % COLORS.length] });
  res.status(201).json(publicUser(q.get('SELECT * FROM users WHERE id = ?', [id])));
});

users.patch('/:id', requireRole('admin'), (req, res) => {
  const patch = { ...req.body };
  if (patch.password) patch.password_hash = hashPassword(patch.password);
  update('users', Number(req.params.id), patch, ['name', 'email', 'role', 'phone', 'color', 'active', 'password_hash']);
  res.json(publicUser(q.get('SELECT * FROM users WHERE id = ?', [req.params.id])));
});

/* ---------- API keys ---------- */
export const apiKeys = Router();
apiKeys.use(requireRole('admin'));
apiKeys.get('/', (req, res) =>
  res.json(q.all('SELECT k.id, k.name, k.prefix, k.scopes, k.last_used_at, k.revoked_at, k.created_at, u.name AS created_by_name FROM api_keys k LEFT JOIN users u ON u.id = k.created_by ORDER BY k.created_at DESC')
    .map((k) => ({ ...k, scopes: JSON.parse(k.scopes) }))));

apiKeys.post('/', (req, res) => {
  const key = `lp_${randomToken(24)}`;
  const scopes = Array.isArray(req.body.scopes) && req.body.scopes.length ? req.body.scopes : ['read', 'write'];
  const id = insert('api_keys', { name: req.body.name || 'API key', prefix: key.slice(0, 10), key_hash: sha256(key), scopes: JSON.stringify(scopes), created_by: req.user.id });
  res.status(201).json({ id, key, prefix: key.slice(0, 10), scopes, note: 'Copy this key now - it will not be shown again.' });
});

apiKeys.delete('/:id', (req, res) => {
  q.run("UPDATE api_keys SET revoked_at = datetime('now') WHERE id = ?", [req.params.id]);
  res.json({ ok: true });
});

/* ---------- Outbound webhooks ---------- */
export const webhooks = Router();
webhooks.use(requireRole('admin'));
webhooks.get('/', (req, res) => res.json({ events: EVENTS, data: q.all('SELECT * FROM webhooks ORDER BY created_at DESC').map((w) => ({ ...w, events: JSON.parse(w.events) })) }));
webhooks.post('/', (req, res) => {
  if (!/^https?:\/\//.test(req.body.url || '')) return res.status(400).json({ error: 'A valid http(s) URL is required' });
  const id = insert('webhooks', { url: req.body.url, events: JSON.stringify(req.body.events?.length ? req.body.events : ['*']), secret: `whsec_${randomToken(18)}` });
  const w = q.get('SELECT * FROM webhooks WHERE id = ?', [id]);
  res.status(201).json({ ...w, events: JSON.parse(w.events) });
});
webhooks.patch('/:id', (req, res) => {
  const patch = {};
  if ('active' in req.body) patch.active = req.body.active ? 1 : 0;
  if (req.body.events) patch.events = JSON.stringify(req.body.events);
  if (req.body.url) patch.url = req.body.url;
  update('webhooks', Number(req.params.id), patch);
  res.json({ ok: true });
});
webhooks.delete('/:id', (req, res) => {
  q.run('DELETE FROM webhooks WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});
webhooks.post('/:id/test', async (req, res) => {
  const w = q.get('SELECT * FROM webhooks WHERE id = ?', [req.params.id]);
  if (!w) return res.status(404).json({ error: 'Not found' });
  const body = JSON.stringify({ event: 'ping', data: { message: 'Hello from LeadPulse' }, sent_at: new Date().toISOString() });
  try {
    const r = await fetch(w.url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-leadpulse-event': 'ping', 'x-leadpulse-signature': 'sha256=' + hmac(w.secret, body) }, body, signal: AbortSignal.timeout(8000) });
    q.run("UPDATE webhooks SET last_status = ?, last_delivery_at = datetime('now') WHERE id = ?", [r.status, w.id]);
    res.json({ status: r.status });
  } catch (e) {
    q.run("UPDATE webhooks SET last_status = 0, last_delivery_at = datetime('now') WHERE id = ?", [w.id]);
    res.status(502).json({ error: e.message });
  }
});

/* ---------- Plugins ---------- */
export const pluginRoutes = Router();
pluginRoutes.get('/', (req, res) => res.json(plugins.list()));
pluginRoutes.patch('/:key', requireRole('admin'), (req, res) => {
  const p = plugins.get(req.params.key);
  if (!p) return res.status(404).json({ error: 'Plugin not found' });
  const row = q.get('SELECT * FROM plugins WHERE key = ?', [p.key]);
  if ('enabled' in req.body) q.run('UPDATE plugins SET enabled = ? WHERE key = ?', [req.body.enabled ? 1 : 0, p.key]);
  if (req.body.config) {
    const current = JSON.parse(row.config || '{}');
    const next = { ...current };
    for (const f of p.configSchema || []) {
      if (!(f.key in req.body.config)) continue;
      const v = req.body.config[f.key];
      if (f.type === 'password' && v === '********') continue; // unchanged mask
      next[f.key] = f.type === 'number' ? Number(v) : f.type === 'boolean' ? !!v : v;
    }
    q.run('UPDATE plugins SET config = ? WHERE key = ?', [JSON.stringify(next), p.key]);
  }
  res.json(plugins.list().find((x) => x.key === p.key));
});

/* ---------- Settings & meta ---------- */
export function getSetting(key, fallback = null) {
  return q.get('SELECT value FROM settings WHERE key = ?', [key])?.value ?? fallback;
}
export function setSetting(key, value) {
  q.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, String(value)]);
}

const PUBLIC_SETTINGS = ['company_name', 'currency', 'timezone', 'default_country'];
export const settings = Router();
settings.get('/', (req, res) =>
  res.json({
    ...Object.fromEntries(PUBLIC_SETTINGS.map((k) => [k, getSetting(k, { company_name: 'LeadPulse', currency: 'USD', timezone: 'UTC', default_country: 'US' }[k])])),
    stages: STAGES,
  }));
settings.put('/', requireRole('admin'), (req, res) => {
  for (const k of PUBLIC_SETTINGS) if (k in req.body) setSetting(k, req.body[k]);
  res.json({ ok: true });
});
