import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { q } from './db.js';
import { config } from './config.js';
import { sha256 } from './crypto.js';

export const hashPassword = (p) => bcrypt.hashSync(p, 10);
export const checkPassword = (p, h) => bcrypt.compareSync(p, h);

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.appSecret, { expiresIn: config.jwtTtl });
}

export function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

/**
 * Accepts either a user session (Authorization: Bearer <jwt>) or an API key
 * (X-API-Key: lp_... or Authorization: Bearer lp_...). API-key requests act as
 * the user who created the key, limited by the key's scopes.
 */
export function authenticate(req, res, next) {
  const header = req.get('authorization') || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : null;
  const apiKey = req.get('x-api-key') || (bearer?.startsWith('lp_') ? bearer : null);

  if (apiKey) {
    const key = q.get('SELECT * FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL', [sha256(apiKey)]);
    if (!key) return res.status(401).json({ error: 'Invalid API key' });
    const user = q.get('SELECT * FROM users WHERE id = ? AND active = 1', [key.created_by]);
    if (!user) return res.status(401).json({ error: 'API key owner is inactive' });
    q.run("UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?", [key.id]);
    req.user = publicUser(user);
    req.apiKey = { id: key.id, scopes: JSON.parse(key.scopes) };
    return next();
  }

  if (!bearer) return res.status(401).json({ error: 'Authentication required' });
  try {
    const payload = jwt.verify(bearer, config.appSecret);
    const user = q.get('SELECT * FROM users WHERE id = ? AND active = 1', [payload.sub]);
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.user = publicUser(user);
    next();
  } catch {
    res.status(401).json({ error: 'Session expired' });
  }
}

/** Enforce write scope for API keys on mutating requests. */
export function scopeGuard(req, res, next) {
  if (req.apiKey && req.method !== 'GET' && !req.apiKey.scopes.includes('write')) {
    return res.status(403).json({ error: 'API key lacks write scope' });
  }
  next();
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Insufficient permissions' });
