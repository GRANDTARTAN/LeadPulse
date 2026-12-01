import { Router } from 'express';
import { q, insert, update } from '../db.js';
import { requireRole } from '../auth.js';

const r = Router();
const FIELDS = ['name', 'channel_id', 'integration_id', 'external_id', 'status', 'budget', 'start_date', 'end_date', 'utm_campaign', 'notes'];

const SELECT = `
  SELECT c.*, ch.name AS channel_name, ch.color AS channel_color, i.account_name AS integration_name,
         t.spend, t.lead_count,
         (SELECT COUNT(*) FROM leads l WHERE l.campaign_id = c.id AND l.stage = 'won' AND l.deleted_at IS NULL) AS won,
         (SELECT COALESCE(SUM(revenue),0) FROM leads l WHERE l.campaign_id = c.id AND l.deleted_at IS NULL) AS revenue,
         (SELECT COALESCE(SUM(clicks),0) FROM campaign_spend s WHERE s.campaign_id = c.id) AS clicks,
         (SELECT COALESCE(SUM(impressions),0) FROM campaign_spend s WHERE s.campaign_id = c.id) AS impressions
  FROM campaigns c
  LEFT JOIN channels ch ON ch.id = c.channel_id
  LEFT JOIN integrations i ON i.id = c.integration_id
  JOIN v_campaign_totals t ON t.campaign_id = c.id`;

const decorate = (c) => c && {
  ...c,
  cpl: c.lead_count ? +(c.spend / c.lead_count).toFixed(2) : null,
  cpa: c.won ? +(c.spend / c.won).toFixed(2) : null,
  roi: c.spend ? +(((c.revenue - c.spend) / c.spend) * 100).toFixed(1) : null,
  ctr: c.impressions ? +((c.clicks / c.impressions) * 100).toFixed(2) : null,
  budget_used: c.budget ? +((c.spend / c.budget) * 100).toFixed(1) : null,
};

r.get('/', (req, res) => res.json(q.all(`${SELECT} ORDER BY c.created_at DESC`).map(decorate)));
r.get('/:id', (req, res) => {
  const c = decorate(q.get(`${SELECT} WHERE c.id = ?`, [req.params.id]));
  if (!c) return res.status(404).json({ error: 'Campaign not found' });
  c.spend_entries = q.all('SELECT * FROM campaign_spend WHERE campaign_id = ? ORDER BY date DESC', [c.id]);
  res.json(c);
});

r.post('/', requireRole('admin', 'manager'), (req, res) => {
  if (!req.body.name) return res.status(400).json({ error: 'name is required' });
  const id = insert('campaigns', req.body, FIELDS);
  res.status(201).json(decorate(q.get(`${SELECT} WHERE c.id = ?`, [id])));
});

r.patch('/:id', requireRole('admin', 'manager'), (req, res) => {
  update('campaigns', Number(req.params.id), req.body, FIELDS);
  res.json(decorate(q.get(`${SELECT} WHERE c.id = ?`, [req.params.id])));
});

r.delete('/:id', requireRole('admin'), (req, res) => {
  q.run('DELETE FROM campaigns WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

/**
 * POST /campaigns/:id/spend — record spend. Accepts one entry or an array:
 *   { date: '2026-11-30', amount: 125.5, impressions?, clicks? }
 * Entries upsert per (campaign, date, source).
 */
r.post('/:id/spend', requireRole('admin', 'manager'), (req, res) => {
  const items = Array.isArray(req.body) ? req.body : [req.body];
  const source = req.apiKey ? 'api' : 'manual';
  for (const it of items) {
    if (!it.date || it.amount == null) return res.status(400).json({ error: 'date and amount are required' });
    q.run(
      `INSERT INTO campaign_spend (campaign_id, date, amount, impressions, clicks, source) VALUES (?,?,?,?,?,?)
       ON CONFLICT(campaign_id, date, source) DO UPDATE SET amount = excluded.amount, impressions = excluded.impressions, clicks = excluded.clicks`,
      [req.params.id, it.date, Number(it.amount), Number(it.impressions || 0), Number(it.clicks || 0), source],
    );
  }
  res.status(201).json(decorate(q.get(`${SELECT} WHERE c.id = ?`, [req.params.id])));
});

r.delete('/:id/spend/:spendId', requireRole('admin', 'manager'), (req, res) => {
  q.run('DELETE FROM campaign_spend WHERE id = ? AND campaign_id = ?', [req.params.spendId, req.params.id]);
  res.json({ ok: true });
});

export default r;

/* ---------- Channels ---------- */
export const channels = Router();
channels.get('/', (req, res) =>
  res.json(q.all(`SELECT ch.*, (SELECT COUNT(*) FROM leads l WHERE l.channel_id = ch.id AND l.deleted_at IS NULL) AS lead_count FROM channels ch ORDER BY ch.name`)));
channels.post('/', requireRole('admin', 'manager'), (req, res) => {
  const { name, kind = 'paid', color = '#0d9488' } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });
  const key = req.body.key || name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const id = insert('channels', { key, name, kind, color });
  res.status(201).json(q.get('SELECT * FROM channels WHERE id = ?', [id]));
});
channels.patch('/:id', requireRole('admin', 'manager'), (req, res) => {
  update('channels', Number(req.params.id), req.body, ['name', 'kind', 'color']);
  res.json(q.get('SELECT * FROM channels WHERE id = ?', [req.params.id]));
});
