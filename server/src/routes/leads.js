import { Router } from 'express';
import { q } from '../db.js';
import { emit } from '../events.js';
import { LEAD_SELECT, decorate, getLead, createLead, updateLead, logActivity } from '../services/leads.js';

const r = Router();

const SORTABLE = {
  created_at: 'l.created_at', updated_at: 'l.updated_at', name: 'l.first_name', score: 'l.score',
  estimated_value: 'l.estimated_value', revenue: 'l.revenue', cost: 'cost', stage: 'l.stage',
  next_follow_up_at: 'l.next_follow_up_at', last_contact_at: 'l.last_contact_at',
};

function buildFilter(query, user) {
  const where = ['l.deleted_at IS NULL'];
  const p = {};
  if (query.q) {
    where.push(`(l.first_name || ' ' || COALESCE(l.last_name,'') LIKE @q OR l.email LIKE @q OR l.phone LIKE @q OR l.company LIKE @q OR l.city LIKE @q)`);
    p.q = `%${query.q}%`;
  }
  for (const k of ['stage', 'temperature']) if (query[k]) { where.push(`l.${k} = @${k}`); p[k] = query[k]; }
  for (const k of ['channel_id', 'campaign_id', 'created_by']) if (query[k]) { where.push(`l.${k} = @${k}`); p[k] = Number(query[k]); }
  if (query.assigned_to === 'me') { where.push('l.assigned_to = @me'); p.me = user.id; }
  else if (query.assigned_to === 'none') where.push('l.assigned_to IS NULL');
  else if (query.assigned_to) { where.push('l.assigned_to = @assigned_to'); p.assigned_to = Number(query.assigned_to); }
  if (query.from) { where.push('l.created_at >= @from'); p.from = query.from; }
  if (query.to) { where.push("l.created_at < date(@to, '+1 day')"); p.to = query.to; }
  if (query.tag) { where.push('l.tags LIKE @tag'); p.tag = `%"${query.tag}"%`; }
  if (query.uncontacted === '1') where.push('l.first_contact_at IS NULL');
  if (query.follow_up_due === '1') where.push("l.next_follow_up_at IS NOT NULL AND l.next_follow_up_at <= datetime('now', '+1 day')");
  return { where: where.join(' AND '), p };
}

/** GET /leads — filter, search, sort, paginate. */
r.get('/', (req, res) => {
  const { where, p } = buildFilter(req.query, req.user);
  const sort = SORTABLE[req.query.sort] || 'l.created_at';
  const order = req.query.order === 'asc' ? 'ASC' : 'DESC';
  const limit = Math.min(Number(req.query.limit) || 50, 500);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const total = q.get(`SELECT COUNT(*) n FROM leads l WHERE ${where}`, p).n;
  const rows = q.all(`${LEAD_SELECT} WHERE ${where} ORDER BY ${sort} ${order} LIMIT ${limit} OFFSET ${(page - 1) * limit}`, p);
  res.json({ data: rows.map(decorate), total, page, limit });
});

/** GET /leads/export.csv — export the current filter. */
r.get('/export.csv', (req, res) => {
  const { where, p } = buildFilter(req.query, req.user);
  const rows = q.all(`${LEAD_SELECT} WHERE ${where} ORDER BY l.created_at DESC`, p).map(decorate);
  const cols = ['id', 'first_name', 'last_name', 'email', 'phone', 'company', 'job_title', 'street', 'city', 'state', 'zip', 'country',
    'stage', 'temperature', 'score', 'channel_name', 'campaign_name', 'source_detail', 'utm_source', 'utm_medium', 'utm_campaign',
    'created_by_name', 'assigned_to_name', 'created_at', 'first_contact_at', 'cost', 'estimated_value', 'revenue', 'profit', 'roi'];
  const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  res.type('text/csv').attachment('leads.csv').send([cols.join(','), ...rows.map((row) => cols.map((c) => esc(row[c])).join(','))].join('\n'));
});

r.post('/', async (req, res) => {
  const lead = await createLead(req.body, { userId: req.user.id, via: req.apiKey ? 'api' : 'manual' });
  res.status(201).json(lead);
});

/** POST /leads/bulk — import an array of leads (CSV import in the UI uses this). */
r.post('/bulk', async (req, res) => {
  const items = Array.isArray(req.body) ? req.body : req.body.leads || [];
  const created = [];
  const errors = [];
  for (const [i, item] of items.entries()) {
    try { created.push((await createLead(item, { userId: req.user.id, via: 'import' })).id); }
    catch (e) { errors.push({ index: i, error: e.message }); }
  }
  res.status(201).json({ created: created.length, ids: created, errors });
});

r.get('/:id', (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  const notes = q.all('SELECT n.*, u.name AS user_name, u.color AS user_color FROM lead_notes n LEFT JOIN users u ON u.id = n.user_id WHERE lead_id = ? ORDER BY pinned DESC, created_at DESC', [lead.id]);
  const activities = q.all('SELECT a.*, u.name AS user_name, u.color AS user_color FROM activities a LEFT JOIN users u ON u.id = a.user_id WHERE lead_id = ? ORDER BY a.created_at DESC, a.id DESC', [lead.id])
    .map((a) => ({ ...a, meta: JSON.parse(a.meta || '{}') }));
  const stages = q.all('SELECT s.*, u.name AS user_name FROM stage_history s LEFT JOIN users u ON u.id = s.user_id WHERE lead_id = ? ORDER BY s.created_at, s.id', [lead.id]);
  const campaign = lead.campaign_id
    ? q.get('SELECT c.*, t.spend, t.lead_count FROM campaigns c JOIN v_campaign_totals t ON t.campaign_id = c.id WHERE c.id = ?', [lead.campaign_id])
    : null;
  res.json({ ...lead, notes, activities, stage_history: stages, campaign });
});

r.patch('/:id', async (req, res) => res.json(await updateLead(Number(req.params.id), req.body, { userId: req.user.id })));

r.delete('/:id', async (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  q.run("UPDATE leads SET deleted_at = datetime('now') WHERE id = ?", [lead.id]);
  await emit('lead.deleted', lead);
  res.json({ ok: true });
});

/* ---------- Notes ---------- */
r.get('/:id/notes', (req, res) =>
  res.json(q.all('SELECT n.*, u.name AS user_name FROM lead_notes n LEFT JOIN users u ON u.id = n.user_id WHERE lead_id = ? ORDER BY pinned DESC, created_at DESC', [req.params.id])));

r.post('/:id/notes', async (req, res) => {
  if (!req.body.body?.trim()) return res.status(400).json({ error: 'Note body is required' });
  if (!getLead(req.params.id)) return res.status(404).json({ error: 'Lead not found' });
  const id = q.run('INSERT INTO lead_notes (lead_id, user_id, body, pinned) VALUES (?,?,?,?)', [req.params.id, req.user.id, req.body.body.trim(), req.body.pinned ? 1 : 0]).lastInsertRowid;
  const note = q.get('SELECT n.*, u.name AS user_name, u.color AS user_color FROM lead_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.id = ?', [id]);
  await emit('note.created', note);
  res.status(201).json(note);
});

r.patch('/:id/notes/:noteId', (req, res) => {
  const fields = {};
  if ('pinned' in req.body) fields.pinned = req.body.pinned ? 1 : 0;
  if ('body' in req.body) fields.body = req.body.body;
  const sets = Object.keys(fields).map((k) => `${k} = @${k}`).join(', ');
  if (sets) q.run(`UPDATE lead_notes SET ${sets} WHERE id = @id AND lead_id = @lead`, { ...fields, id: Number(req.params.noteId), lead: Number(req.params.id) });
  res.json(q.get('SELECT * FROM lead_notes WHERE id = ?', [req.params.noteId]));
});

r.delete('/:id/notes/:noteId', (req, res) => {
  q.run('DELETE FROM lead_notes WHERE id = ? AND lead_id = ?', [req.params.noteId, req.params.id]);
  res.json({ ok: true });
});

/* ---------- Activities (calls, texts, emails, meetings) ---------- */
r.post('/:id/activities', async (req, res) =>
  res.status(201).json(await logActivity(Number(req.params.id), req.body, { userId: req.user.id })));

export default r;
