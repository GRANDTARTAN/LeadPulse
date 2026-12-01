/** Flags leads that share an email or phone with an existing lead. */
const digits = (s) => String(s || '').replace(/\D/g, '').slice(-10);

export default {
  key: 'duplicate-guard',
  name: 'Duplicate Guard',
  description: 'Detects new leads that match an existing lead by email or phone and tags them "duplicate".',
  version: '1.0.0',
  author: 'LeadPulse',
  icon: 'CopyCheck',
  color: '#ef4444',
  configSchema: [],
  hooks: {
    'lead.created': async (lead, ctx) => {
      const rows = ctx.db.all('SELECT id, email, phone FROM leads WHERE id != ? AND deleted_at IS NULL', [lead.id]);
      const dup = rows.find(
        (r) =>
          (lead.email && r.email && r.email.toLowerCase() === lead.email.toLowerCase()) ||
          (digits(lead.phone).length === 10 && digits(r.phone) === digits(lead.phone)),
      );
      if (!dup) return;
      const tags = new Set(Array.isArray(lead.tags) ? lead.tags : JSON.parse(lead.tags || '[]'));
      tags.add('duplicate');
      ctx.db.run('UPDATE leads SET tags = ? WHERE id = ?', [JSON.stringify([...tags]), lead.id]);
      ctx.addActivity(lead.id, { type: 'system', subject: `Possible duplicate of lead #${dup.id}`, meta: { duplicate_of: dup.id } });
    },
  },
};
