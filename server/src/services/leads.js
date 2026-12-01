import { q, insert, update } from '../db.js';
import { STAGE_KEYS, CONTACT_TYPES } from '../constants.js';
import { emit } from '../events.js';

export const LEAD_FIELDS = [
  'first_name', 'last_name', 'email', 'phone', 'alt_phone', 'company', 'job_title',
  'street', 'city', 'state', 'zip', 'country', 'website',
  'stage', 'temperature', 'score', 'channel_id', 'campaign_id', 'integration_id', 'source_detail',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'landing_page', 'referrer',
  'assigned_to', 'acquisition_cost', 'estimated_value', 'revenue', 'lost_reason',
  'next_follow_up_at', 'tags', 'custom',
];

export const LEAD_SELECT = `
  SELECT l.*,
         ch.name AS channel_name, ch.color AS channel_color, ch.key AS channel_key,
         c.name AS campaign_name,
         cb.name AS created_by_name, au.name AS assigned_to_name, au.color AS assigned_to_color,
         fc.name AS first_contact_by_name,
         ROUND(COALESCE(vc.cost, 0), 2) AS cost
  FROM leads l
  LEFT JOIN channels ch ON ch.id = l.channel_id
  LEFT JOIN campaigns c ON c.id = l.campaign_id
  LEFT JOIN users cb ON cb.id = l.created_by
  LEFT JOIN users au ON au.id = l.assigned_to
  LEFT JOIN users fc ON fc.id = l.first_contact_by
  LEFT JOIN v_lead_cost vc ON vc.lead_id = l.id`;

/** Adds derived economics to a lead row. */
export function decorate(l) {
  if (!l) return l;
  const cost = Number(l.cost || 0);
  const revenue = Number(l.revenue || 0);
  return {
    ...l,
    tags: safeJson(l.tags, []),
    custom: safeJson(l.custom, {}),
    profit: +(revenue - cost).toFixed(2),
    roi: cost > 0 ? +(((revenue - cost) / cost) * 100).toFixed(1) : null,
    minutes_to_first_contact: l.first_contact_at
      ? Math.max(0, Math.round((toMs(l.first_contact_at) - toMs(l.created_at)) / 60000))
      : null,
  };
}

/** SQLite stores UTC as "YYYY-MM-DD HH:MM:SS". */
export const toMs = (s) => Date.parse(String(s).replace(' ', 'T') + (String(s).endsWith('Z') ? '' : 'Z'));

function safeJson(s, fallback) {
  try { return typeof s === 'string' ? JSON.parse(s) : s ?? fallback; } catch { return fallback; }
}

export const getLead = (id) => decorate(q.get(`${LEAD_SELECT} WHERE l.id = ? AND l.deleted_at IS NULL`, [id]));

const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

function normalise(input) {
  const data = {};
  for (const k of LEAD_FIELDS) if (k in input) data[k] = input[k] === '' ? null : input[k];
  if (data.tags && typeof data.tags !== 'string') data.tags = JSON.stringify(data.tags);
  if (data.custom && typeof data.custom !== 'string') data.custom = JSON.stringify(data.custom);
  for (const k of ['acquisition_cost', 'estimated_value', 'revenue', 'score']) {
    if (data[k] != null) data[k] = Number(data[k]);
  }
  for (const k of ['channel_id', 'campaign_id', 'assigned_to', 'integration_id']) {
    if (data[k] != null) data[k] = Number(data[k]);
  }
  if (data.stage && !STAGE_KEYS.includes(data.stage)) throw Object.assign(new Error(`Invalid stage "${data.stage}"`), { status: 400 });
  return data;
}

/** Auto-attribute campaign/channel from UTM tags when not given explicitly. */
function attribute(data) {
  if (!data.campaign_id && data.utm_campaign) {
    const c = q.get('SELECT id, channel_id FROM campaigns WHERE utm_campaign = ? COLLATE NOCASE OR name = ? COLLATE NOCASE', [data.utm_campaign, data.utm_campaign]);
    if (c) data.campaign_id = c.id;
  }
  if (data.campaign_id && !data.channel_id) {
    data.channel_id = q.get('SELECT channel_id FROM campaigns WHERE id = ?', [data.campaign_id])?.channel_id ?? null;
  }
  if (!data.channel_id && data.utm_source) {
    const ch = q.get('SELECT id FROM channels WHERE key = ? COLLATE NOCASE OR name = ? COLLATE NOCASE', [data.utm_source, data.utm_source]);
    if (ch) data.channel_id = ch.id;
  }
}

export async function createLead(input, { userId, via = 'manual' } = {}) {
  const data = normalise(input);
  if (!data.first_name) throw Object.assign(new Error('first_name is required'), { status: 400 });
  attribute(data);
  data.stage ||= 'new';
  data.created_by = userId ?? null;
  data.created_via = via;
  if (data.assigned_to) data.assigned_at = now();
  if (data.stage === 'won') data.won_at = now();

  const id = insert('leads', data);
  q.run('INSERT INTO stage_history (lead_id, from_stage, to_stage, user_id) VALUES (?,?,?,?)', [id, null, data.stage, userId]);
  q.run('INSERT INTO activities (lead_id, user_id, type, subject, meta) VALUES (?,?,?,?,?)', [
    id, userId, 'created', `Lead created via ${via}`, JSON.stringify({ via }),
  ]);
  if (data.assigned_to) logAssignment(id, data.assigned_to, userId);

  await emit('lead.created', getLead(id));
  return getLead(id);
}

function logAssignment(leadId, assigneeId, userId) {
  const name = q.get('SELECT name FROM users WHERE id = ?', [assigneeId])?.name || 'Unassigned';
  q.run('INSERT INTO activities (lead_id, user_id, type, subject, meta) VALUES (?,?,?,?,?)', [
    leadId, userId, 'assignment', `Assigned to ${name}`, JSON.stringify({ assigned_to: assigneeId }),
  ]);
}

export async function updateLead(id, input, { userId } = {}) {
  const before = getLead(id);
  if (!before) throw Object.assign(new Error('Lead not found'), { status: 404 });
  const data = normalise(input);
  if ('utm_campaign' in data || 'campaign_id' in data) attribute(data);

  if (data.stage && data.stage !== before.stage) {
    q.run('INSERT INTO stage_history (lead_id, from_stage, to_stage, user_id) VALUES (?,?,?,?)', [id, before.stage, data.stage, userId]);
    q.run('INSERT INTO activities (lead_id, user_id, type, subject, meta) VALUES (?,?,?,?,?)', [
      id, userId, 'stage_change', `Stage: ${before.stage} → ${data.stage}`, JSON.stringify({ from: before.stage, to: data.stage }),
    ]);
    if (data.stage === 'won') data.won_at = now();
    if (before.stage === 'won' && data.stage !== 'won') data.won_at = null;
  }
  if ('assigned_to' in data && data.assigned_to !== before.assigned_to) {
    data.assigned_at = data.assigned_to ? now() : null;
    logAssignment(id, data.assigned_to, userId);
  }
  data.updated_at = now();
  update('leads', id, data);
  const after = getLead(id);

  await emit('lead.updated', after);
  if (data.stage && data.stage !== before.stage) {
    await emit('lead.stage_changed', { ...after, from_stage: before.stage });
    if (data.stage === 'won') await emit('lead.won', after);
    if (data.stage === 'lost') await emit('lead.lost', after);
  }
  if ('assigned_to' in data && data.assigned_to !== before.assigned_to) await emit('lead.assigned', after);
  return getLead(id);
}

/** Log a touchpoint. The first contact activity stamps first-contact fields and moves "new" → "contacted". */
export async function logActivity(leadId, input, { userId } = {}) {
  const lead = getLead(leadId);
  if (!lead) throw Object.assign(new Error('Lead not found'), { status: 404 });
  const type = input.type || 'note';
  const ts = input.created_at || now();
  const id = insert('activities', {
    lead_id: leadId, user_id: userId, type,
    direction: input.direction || 'outbound', outcome: input.outcome || null,
    duration_sec: input.duration_sec ? Number(input.duration_sec) : null,
    subject: input.subject || null, body: input.body || null,
    meta: JSON.stringify(input.meta || {}), created_at: ts,
  });

  if (CONTACT_TYPES.includes(type)) {
    const patch = { last_contact_at: ts };
    if (!lead.first_contact_at) Object.assign(patch, { first_contact_at: ts, first_contact_by: userId, first_contact_method: type });
    update('leads', leadId, patch);
    if (lead.stage === 'new') await updateLead(leadId, { stage: 'contacted' }, { userId });
  }
  const activity = q.get('SELECT a.*, u.name AS user_name FROM activities a LEFT JOIN users u ON u.id = a.user_id WHERE a.id = ?', [id]);
  await emit('activity.logged', { lead_id: leadId, ...activity });
  return activity;
}
