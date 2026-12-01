/** Assigns unassigned new leads to active reps in rotation. */
export default {
  key: 'round-robin',
  name: 'Round-Robin Assignment',
  description: 'Automatically distributes new unassigned leads evenly across active sales reps.',
  version: '1.0.0',
  author: 'LeadPulse',
  icon: 'Shuffle',
  color: '#f97316',
  configSchema: [
    { key: 'roles', label: 'Assign to roles', type: 'select', options: ['agent', 'agent,manager'], default: 'agent' },
  ],
  hooks: {
    'lead.created': async (lead, ctx) => {
      if (lead.assigned_to) return;
      const roles = String(ctx.config.roles || 'agent').split(',');
      const reps = ctx.db.all(
        `SELECT id, name FROM users WHERE active = 1 AND role IN (${roles.map(() => '?').join(',')}) ORDER BY id`,
        roles,
      );
      if (!reps.length) return;
      const last = ctx.db.get("SELECT value FROM settings WHERE key = 'plugin.round-robin.last'")?.value;
      const idx = (reps.findIndex((r) => String(r.id) === last) + 1) % reps.length;
      const rep = reps[idx];
      ctx.updateLead(lead.id, { assigned_to: rep.id, assigned_at: new Date().toISOString() });
      ctx.db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('plugin.round-robin.last', ?)", [String(rep.id)]);
      ctx.addActivity(lead.id, { type: 'assignment', subject: `Auto-assigned to ${rep.name}`, meta: { assigned_to: rep.id } });
    },
  },
};
