/** Rules-based lead score (0-100) recalculated on create/update. */
function score(lead, cfg) {
  let s = 0;
  if (lead.email) s += 15;
  if (lead.phone) s += 20;
  if (lead.company) s += 10;
  if (lead.job_title && /owner|ceo|founder|director|vp|head|president/i.test(lead.job_title)) s += 15;
  if (Number(lead.estimated_value) >= Number(cfg.high_value_threshold || 5000)) s += 20;
  if (lead.temperature === 'hot') s += 15;
  if (lead.temperature === 'cold') s -= 10;
  if (lead.first_contact_at) s += 5;
  return Math.max(0, Math.min(100, s));
}

export default {
  key: 'lead-scoring',
  name: 'Lead Scoring',
  description: 'Scores every lead 0-100 from contact completeness, seniority, deal size and temperature.',
  version: '1.0.0',
  author: 'LeadPulse',
  icon: 'Gauge',
  color: '#f59e0b',
  configSchema: [{ key: 'high_value_threshold', label: 'High-value deal threshold ($)', type: 'number', default: 5000 }],
  hooks: {
    'lead.created': async (lead, ctx) => ctx.db.run('UPDATE leads SET score = ? WHERE id = ?', [score(lead, ctx.config), lead.id]),
    'lead.updated': async (lead, ctx) => {
      const s = score(lead, ctx.config);
      if (s !== lead.score) ctx.db.run('UPDATE leads SET score = ? WHERE id = ?', [s, lead.id]);
    },
  },
};
