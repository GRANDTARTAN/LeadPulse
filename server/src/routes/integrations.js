import { Router } from 'express';
import { q, insert, tx } from '../db.js';
import { requireRole } from '../auth.js';
import { encrypt, decrypt, randomToken } from '../crypto.js';
import { CONNECTORS, getConnector, publicConnector } from '../connectors/index.js';
import { createLead } from '../services/leads.js';
import { config } from '../config.js';

const r = Router();

const view = (i) => {
  const { credentials_enc, ...rest } = i;
  const c = getConnector(i.provider);
  return {
    ...rest,
    has_credentials: !!credentials_enc,
    provider_name: c?.name, provider_color: c?.color, can_sync: !!c?.sync,
    inbound_url: `${config.publicUrl}/api/inbound/${i.inbound_token}`,
    campaigns: q.get('SELECT COUNT(*) n FROM campaigns WHERE integration_id = ?', [i.id]).n,
    leads: q.get('SELECT COUNT(*) n FROM leads WHERE integration_id = ? AND deleted_at IS NULL', [i.id]).n,
    spend: q.get('SELECT COALESCE(SUM(s.amount),0) v FROM campaign_spend s JOIN campaigns c ON c.id = s.campaign_id WHERE c.integration_id = ?', [i.id]).v,
  };
};

r.get('/providers', (req, res) => res.json(CONNECTORS.map(publicConnector)));

r.get('/', (req, res) => res.json(q.all('SELECT * FROM integrations ORDER BY created_at DESC').map(view)));

r.post('/', requireRole('admin', 'manager'), (req, res) => {
  const { provider, account_name, account_id, credentials = {}, channel_id } = req.body;
  const c = getConnector(provider);
  if (!c) return res.status(400).json({ error: 'Unknown provider' });
  for (const f of c.fields) if (f.required && !credentials[f.key]) return res.status(400).json({ error: `${f.label} is required` });
  const ch = channel_id || q.get('SELECT id FROM channels WHERE key = ?', [c.channel])?.id;
  const id = insert('integrations', {
    provider, account_name: account_name || c.name, account_id, channel_id: ch,
    credentials_enc: Object.keys(credentials).length ? encrypt(credentials) : null,
    inbound_token: randomToken(18), created_by: req.user.id,
  });
  res.status(201).json(view(q.get('SELECT * FROM integrations WHERE id = ?', [id])));
});

r.patch('/:id', requireRole('admin', 'manager'), (req, res) => {
  const i = q.get('SELECT * FROM integrations WHERE id = ?', [req.params.id]);
  if (!i) return res.status(404).json({ error: 'Not found' });
  const patch = {};
  if (req.body.account_name) patch.account_name = req.body.account_name;
  if (req.body.status) patch.status = req.body.status;
  if (req.body.channel_id) patch.channel_id = req.body.channel_id;
  if (req.body.credentials) patch.credentials_enc = encrypt({ ...(decrypt(i.credentials_enc) || {}), ...req.body.credentials });
  const keys = Object.keys(patch);
  if (keys.length) q.run(`UPDATE integrations SET ${keys.map((k) => `${k}=@${k}`).join(',')} WHERE id=@id`, { ...patch, id: i.id });
  res.json(view(q.get('SELECT * FROM integrations WHERE id = ?', [i.id])));
});

r.post('/:id/rotate-token', requireRole('admin', 'manager'), (req, res) => {
  q.run('UPDATE integrations SET inbound_token = ? WHERE id = ?', [randomToken(18), req.params.id]);
  res.json(view(q.get('SELECT * FROM integrations WHERE id = ?', [req.params.id])));
});

r.delete('/:id', requireRole('admin'), (req, res) => {
  q.run('DELETE FROM integrations WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

/** Pull spend from the ad platform and upsert campaigns + daily spend. */
r.post('/:id/sync', requireRole('admin', 'manager'), async (req, res) => {
  const i = q.get('SELECT * FROM integrations WHERE id = ?', [req.params.id]);
  if (!i) return res.status(404).json({ error: 'Not found' });
  const c = getConnector(i.provider);
  if (!c?.sync) return res.status(400).json({ error: `${c?.name || 'This provider'} does not support automatic spend sync yet. Add spend manually or via the API.` });
  const days = Math.min(Number(req.body?.days) || 30, 365);
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  try {
    const rows = await c.fetchSpend({ accountId: i.account_id, credentials: decrypt(i.credentials_enc) || {}, from, to });
    const result = tx(() => {
      const ids = {};
      for (const row of rows) {
        let camp = ids[row.external_id] ?? q.get('SELECT id FROM campaigns WHERE integration_id = ? AND external_id = ?', [i.id, row.external_id])?.id;
        if (!camp) camp = insert('campaigns', { name: row.name, external_id: row.external_id, integration_id: i.id, channel_id: i.channel_id, status: 'active' });
        ids[row.external_id] = camp;
        q.run(
          `INSERT INTO campaign_spend (campaign_id, date, amount, impressions, clicks, source) VALUES (?,?,?,?,?, 'sync')
           ON CONFLICT(campaign_id, date, source) DO UPDATE SET amount = excluded.amount, impressions = excluded.impressions, clicks = excluded.clicks`,
          [camp, row.date, row.amount, row.impressions || 0, row.clicks || 0],
        );
      }
      return { rows: rows.length, campaigns: Object.keys(ids).length };
    });
    q.run("UPDATE integrations SET last_sync_at = datetime('now'), status = 'connected', last_error = NULL WHERE id = ?", [i.id]);
    res.json({ ok: true, ...result, from, to });
  } catch (e) {
    q.run("UPDATE integrations SET status = 'error', last_error = ? WHERE id = ?", [e.message, i.id]);
    res.status(502).json({ error: `Sync failed: ${e.message}` });
  }
});

export default r;

/**
 * Public inbound lead webhook: POST /api/inbound/:token
 * Point Zapier/Make/your web forms/native lead-ad webhooks here. Body is a flat
 * JSON (or form-encoded) lead; common aliases (name, full_name, phone_number, zip_code…) are mapped.
 */
export const inbound = Router();
inbound.post('/:token', async (req, res) => {
  const i = q.get('SELECT * FROM integrations WHERE inbound_token = ?', [req.params.token]);
  if (!i || i.status === 'paused') return res.status(404).json({ error: 'Unknown or paused endpoint' });
  const b = { ...req.query, ...req.body };
  const full = b.full_name || b.name || '';
  const lead = {
    first_name: b.first_name || full.split(' ')[0] || 'Unknown',
    last_name: b.last_name || full.split(' ').slice(1).join(' ') || null,
    email: b.email, phone: b.phone || b.phone_number, company: b.company || b.company_name,
    job_title: b.job_title, street: b.street || b.address, city: b.city, state: b.state || b.province,
    zip: b.zip || b.zip_code || b.postal_code, country: b.country,
    utm_source: b.utm_source, utm_medium: b.utm_medium, utm_campaign: b.utm_campaign || b.campaign_name,
    utm_term: b.utm_term, utm_content: b.utm_content, landing_page: b.landing_page || b.page_url, referrer: b.referrer,
    source_detail: b.form_name || b.source_detail || `${i.account_name} webhook`,
    estimated_value: b.estimated_value, channel_id: i.channel_id, integration_id: i.id,
    custom: Object.fromEntries(Object.entries(b).filter(([k]) => k.startsWith('custom_'))),
  };
  if (b.campaign_id) {
    const c = q.get('SELECT id FROM campaigns WHERE integration_id = ? AND external_id = ?', [i.id, String(b.campaign_id)]);
    if (c) lead.campaign_id = c.id;
  }
  const created = await createLead(lead, { userId: null, via: 'webhook' });
  res.status(201).json({ ok: true, id: created.id });
});
