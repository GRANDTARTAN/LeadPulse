import { Router } from 'express';
import { q } from '../db.js';
import { STAGES, OPEN_STAGES } from '../constants.js';

const r = Router();

const round = (n, d = 2) => (n == null || !isFinite(n) ? null : +Number(n).toFixed(d));
const ratio = (a, b) => (b > 0 ? a / b : null);

function range(query) {
  const to = query.to || new Date().toISOString().slice(0, 10);
  const from = query.from || new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  return { from, to };
}

/**
 * Cost model for a date range:
 *   cost = ad spend recorded in the range (campaign_spend)
 *        + explicit acquisition_cost on leads created in the range that have no campaign
 *   revenue = revenue from leads created in the range (cohort view)
 *   CPL = cost / leads,  CPA = cost / won,  ROI = (revenue - cost) / cost
 */
function metrics({ leads, won, revenue, cost, contacted = 0, pipeline = 0 }) {
  return {
    leads, won, contacted,
    revenue: round(revenue), cost: round(cost), pipeline: round(pipeline),
    profit: round(revenue - cost),
    cpl: round(ratio(cost, leads)),
    cpa: round(ratio(cost, won)),
    conversion_rate: round(ratio(won, leads) * 100, 1),
    contact_rate: round(ratio(contacted, leads) * 100, 1),
    roi: round(ratio(revenue - cost, cost) * 100, 1),
    roas: round(ratio(revenue, cost)),
  };
}

const LEAD_AGG = `
  COUNT(*) AS leads,
  SUM(CASE WHEN l.stage = 'won' THEN 1 ELSE 0 END) AS won,
  SUM(CASE WHEN l.first_contact_at IS NOT NULL THEN 1 ELSE 0 END) AS contacted,
  COALESCE(SUM(l.revenue), 0) AS revenue,
  COALESCE(SUM(CASE WHEN l.stage IN (${OPEN_STAGES.map((s) => `'${s}'`).join(',')}) THEN l.estimated_value ELSE 0 END), 0) AS pipeline,
  COALESCE(SUM(CASE WHEN l.campaign_id IS NULL THEN l.acquisition_cost ELSE 0 END), 0) AS direct_cost`;

const IN_RANGE = "l.deleted_at IS NULL AND l.created_at >= @from AND l.created_at < date(@to, '+1 day')";

r.get('/overview', (req, res) => {
  const p = range(req.query);

  const totals = q.get(`SELECT ${LEAD_AGG} FROM leads l WHERE ${IN_RANGE}`, p);
  const spend = q.get('SELECT COALESCE(SUM(amount),0) AS spend, COALESCE(SUM(clicks),0) AS clicks, COALESCE(SUM(impressions),0) AS impressions FROM campaign_spend WHERE date BETWEEN @from AND @to', p);
  const cost = spend.spend + totals.direct_cost;

  const ttfc = q.get(`SELECT AVG((julianday(first_contact_at) - julianday(created_at)) * 1440) AS m FROM leads l WHERE ${IN_RANGE} AND first_contact_at IS NOT NULL`, p);

  // Daily series
  const days = [];
  for (let d = new Date(p.from + 'T00:00:00Z'); d <= new Date(p.to + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  const leadDays = Object.fromEntries(q.all(`SELECT date(l.created_at) d, COUNT(*) n, SUM(l.stage='won') w FROM leads l WHERE ${IN_RANGE} GROUP BY d`, p).map((x) => [x.d, x]));
  const spendDays = Object.fromEntries(q.all('SELECT date d, SUM(amount) s FROM campaign_spend WHERE date BETWEEN @from AND @to GROUP BY date', p).map((x) => [x.d, x.s]));
  const series = days.map((d) => ({
    date: d, leads: leadDays[d]?.n || 0, won: leadDays[d]?.w || 0, spend: round(spendDays[d] || 0),
    cpl: round(ratio(spendDays[d] || 0, leadDays[d]?.n || 0)),
  }));

  // By channel
  const chLeads = q.all(`SELECT l.channel_id, ${LEAD_AGG} FROM leads l WHERE ${IN_RANGE} GROUP BY l.channel_id`, p);
  const chSpend = Object.fromEntries(q.all(`SELECT c.channel_id, SUM(s.amount) s, SUM(s.clicks) clicks FROM campaign_spend s JOIN campaigns c ON c.id = s.campaign_id WHERE s.date BETWEEN @from AND @to GROUP BY c.channel_id`, p).map((x) => [x.channel_id, x]));
  const channels = q.all('SELECT * FROM channels ORDER BY name');
  const byChannel = channels.map((ch) => {
    const l = chLeads.find((x) => x.channel_id === ch.id) || { leads: 0, won: 0, revenue: 0, direct_cost: 0, contacted: 0, pipeline: 0 };
    const s = chSpend[ch.id]?.s || 0;
    return { id: ch.id, name: ch.name, color: ch.color, kind: ch.kind, spend: round(s), clicks: chSpend[ch.id]?.clicks || 0, ...metrics({ ...l, cost: s + l.direct_cost }) };
  }).filter((c) => c.leads || c.spend);
  const unattributed = chLeads.find((x) => x.channel_id == null);
  if (unattributed) byChannel.push({ id: null, name: 'Unattributed', color: '#cbd5e1', spend: 0, ...metrics({ ...unattributed, cost: unattributed.direct_cost }) });
  byChannel.sort((a, b) => b.leads - a.leads);

  // By rep
  const byRep = q.all(`
    SELECT u.id, u.name, u.color, ${LEAD_AGG},
           AVG(CASE WHEN l.first_contact_at IS NOT NULL THEN (julianday(l.first_contact_at) - julianday(l.created_at)) * 1440 END) AS avg_ttfc
    FROM leads l JOIN users u ON u.id = l.assigned_to
    WHERE ${IN_RANGE} GROUP BY u.id ORDER BY revenue DESC`, p)
    .map((x) => ({ id: x.id, name: x.name, color: x.color, leads: x.leads, won: x.won, revenue: round(x.revenue), pipeline: round(x.pipeline),
      win_rate: round(ratio(x.won, x.leads) * 100, 1), contact_rate: round(ratio(x.contacted, x.leads) * 100, 1), avg_minutes_to_first_contact: round(x.avg_ttfc, 0) }));

  // Funnel: how many leads in the cohort ever reached each stage
  const reached = Object.fromEntries(q.all(`
    SELECT sh.to_stage AS stage, COUNT(DISTINCT sh.lead_id) n FROM stage_history sh JOIN leads l ON l.id = sh.lead_id
    WHERE ${IN_RANGE} GROUP BY sh.to_stage`, p).map((x) => [x.stage, x.n]));
  const order = STAGES.filter((s) => s.key !== 'lost');
  // A lead that reached a later stage implicitly passed earlier ones
  const funnel = order.map((s, i) => ({
    ...s,
    count: Math.max(...order.slice(i).map((o) => reached[o.key] || 0), 0),
  }));
  funnel[0].count = totals.leads;

  const byStage = STAGES.map((s) => ({ ...s, ...(q.get(`SELECT COUNT(*) n, COALESCE(SUM(estimated_value),0) v FROM leads l WHERE l.deleted_at IS NULL AND l.stage = ?`, [s.key])) }));

  res.json({
    range: p,
    kpis: {
      ...metrics({ ...totals, cost }),
      spend: round(spend.spend), clicks: spend.clicks, impressions: spend.impressions,
      cpc: round(ratio(spend.spend, spend.clicks)),
      click_to_lead: round(ratio(totals.leads, spend.clicks) * 100, 1),
      avg_minutes_to_first_contact: round(ttfc.m, 0),
    },
    series, by_channel: byChannel, by_rep: byRep, funnel, by_stage: byStage,
  });
});

/** Campaign leaderboard for the range. */
r.get('/campaigns', (req, res) => {
  const p = range(req.query);
  const rows = q.all(`
    SELECT c.id, c.name, c.status, ch.name AS channel_name, ch.color AS channel_color,
      COALESCE((SELECT SUM(amount) FROM campaign_spend s WHERE s.campaign_id = c.id AND s.date BETWEEN @from AND @to), 0) AS spend,
      (SELECT COUNT(*) FROM leads l WHERE l.campaign_id = c.id AND ${IN_RANGE}) AS leads,
      (SELECT COUNT(*) FROM leads l WHERE l.campaign_id = c.id AND l.stage = 'won' AND ${IN_RANGE}) AS won,
      (SELECT COALESCE(SUM(revenue),0) FROM leads l WHERE l.campaign_id = c.id AND ${IN_RANGE}) AS revenue
    FROM campaigns c LEFT JOIN channels ch ON ch.id = c.channel_id`, p);
  res.json(rows.map((x) => ({ ...x, ...metrics({ ...x, cost: x.spend }) })).sort((a, b) => (b.roi ?? -1e9) - (a.roi ?? -1e9)));
});

/** Recent activity feed across all leads. */
r.get('/activity', (req, res) => {
  res.json(q.all(`
    SELECT a.id, a.type, a.subject, a.outcome, a.created_at, a.lead_id,
           l.first_name, l.last_name, u.name AS user_name, u.color AS user_color
    FROM activities a JOIN leads l ON l.id = a.lead_id LEFT JOIN users u ON u.id = a.user_id
    WHERE l.deleted_at IS NULL ORDER BY a.created_at DESC, a.id DESC LIMIT ?`, [Math.min(Number(req.query.limit) || 15, 100)]));
});

export default r;
