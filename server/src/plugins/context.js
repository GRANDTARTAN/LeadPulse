import { q, update } from '../db.js';

/** The `ctx` object handed to every plugin hook. */
export function makeContext(key, config) {
  return {
    config,
    db: q,
    log: (...a) => console.log(`[plugin:${key}]`, ...a),
    updateLead: (id, patch) => update('leads', id, { ...patch, updated_at: new Date().toISOString() }),
    addActivity: (leadId, a) =>
      q.run(
        'INSERT INTO activities (lead_id, user_id, type, subject, body, meta) VALUES (?,?,?,?,?,?)',
        [leadId, a.user_id ?? null, a.type || 'system', a.subject || null, a.body || null, JSON.stringify({ plugin: key, ...(a.meta || {}) })],
      ),
  };
}
