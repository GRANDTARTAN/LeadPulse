/** Posts lead events to a Slack (or Slack-compatible) incoming webhook. */
async function post(url, text) {
  if (!url) return;
  await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
}
const name = (l) => [l.first_name, l.last_name].filter(Boolean).join(' ');

export default {
  key: 'slack-notify',
  name: 'Slack Notifications',
  description: 'Sends a message to a Slack channel when leads are created or deals are won.',
  version: '1.0.0',
  author: 'LeadPulse',
  icon: 'MessageSquare',
  color: '#10b981',
  configSchema: [
    { key: 'webhook_url', label: 'Slack incoming webhook URL', type: 'password', default: '' },
    { key: 'notify_new', label: 'Notify on new leads', type: 'boolean', default: true },
    { key: 'notify_won', label: 'Notify on won deals', type: 'boolean', default: true },
  ],
  hooks: {
    'lead.created': async (l, ctx) =>
      ctx.config.notify_new && post(ctx.config.webhook_url, `:sparkles: New lead: *${name(l)}* ${l.company ? `(${l.company})` : ''}`),
    'lead.won': async (l, ctx) =>
      ctx.config.notify_won && post(ctx.config.webhook_url, `:trophy: Deal won: *${name(l)}* - revenue $${l.revenue || 0}`),
  },
};
