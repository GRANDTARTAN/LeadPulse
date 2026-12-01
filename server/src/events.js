import { q } from './db.js';
import { hmac } from './crypto.js';
import { plugins } from './plugins/manager.js';

/**
 * Central event bus. Every domain event fans out to:
 *   1. enabled plugins (in-process hooks)
 *   2. registered outbound webhooks (HMAC-signed HTTP POST)
 */
export const EVENTS = [
  'lead.created', 'lead.updated', 'lead.stage_changed', 'lead.assigned',
  'lead.won', 'lead.lost', 'lead.deleted', 'note.created', 'activity.logged',
];

export async function emit(event, payload) {
  try {
    await plugins.dispatch(event, payload);
  } catch (e) {
    console.error(`[plugins] ${event} failed:`, e.message);
  }
  deliverWebhooks(event, payload).catch((e) => console.error('[webhooks]', e.message));
}

async function deliverWebhooks(event, payload) {
  const hooks = q.all('SELECT * FROM webhooks WHERE active = 1');
  for (const h of hooks) {
    const events = JSON.parse(h.events);
    if (!events.includes('*') && !events.includes(event)) continue;
    const body = JSON.stringify({ event, data: payload, sent_at: new Date().toISOString() });
    let status = 0;
    try {
      const r = await fetch(h.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-leadpulse-event': event,
          'x-leadpulse-signature': 'sha256=' + hmac(h.secret, body),
        },
        body,
        signal: AbortSignal.timeout(8000),
      });
      status = r.status;
    } catch {
      status = 0;
    }
    q.run("UPDATE webhooks SET last_status = ?, last_delivery_at = datetime('now') WHERE id = ?", [status, h.id]);
  }
}
