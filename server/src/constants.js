export const STAGES = [
  { key: 'new', label: 'New', color: '#0d9488' },
  { key: 'contacted', label: 'Contacted', color: '#0ea5e9' },
  { key: 'qualified', label: 'Qualified', color: '#14b8a6' },
  { key: 'proposal', label: 'Proposal', color: '#f59e0b' },
  { key: 'negotiation', label: 'Negotiation', color: '#e11d48' },
  { key: 'won', label: 'Won', color: '#22c55e' },
  { key: 'lost', label: 'Lost', color: '#94a3b8' },
];
export const STAGE_KEYS = STAGES.map((s) => s.key);
export const OPEN_STAGES = ['new', 'contacted', 'qualified', 'proposal', 'negotiation'];

export const CONTACT_TYPES = ['call', 'sms', 'email', 'meeting'];

export const DEFAULT_CHANNELS = [
  { key: 'facebook', name: 'Facebook', kind: 'paid', color: '#1877f2' },
  { key: 'instagram', name: 'Instagram', kind: 'paid', color: '#e1306c' },
  { key: 'google', name: 'Google Ads', kind: 'paid', color: '#ea4335' },
  { key: 'tiktok', name: 'TikTok', kind: 'paid', color: '#25c2d4' },
  { key: 'linkedin', name: 'LinkedIn', kind: 'paid', color: '#0a66c2' },
  { key: 'x', name: 'X / Twitter', kind: 'paid', color: '#334155' },
  { key: 'youtube', name: 'YouTube', kind: 'paid', color: '#ff0000' },
  { key: 'bing', name: 'Microsoft Ads', kind: 'paid', color: '#00a4ef' },
  { key: 'website', name: 'Website / Organic', kind: 'organic', color: '#f97316' },
  { key: 'seo', name: 'SEO', kind: 'organic', color: '#10b981' },
  { key: 'referral', name: 'Referral', kind: 'referral', color: '#f59e0b' },
  { key: 'email', name: 'Email Marketing', kind: 'paid', color: '#06b6d4' },
  { key: 'cold_call', name: 'Cold Outreach', kind: 'offline', color: '#64748b' },
  { key: 'event', name: 'Events / Trade Show', kind: 'offline', color: '#e11d48' },
  { key: 'walk_in', name: 'Walk-in', kind: 'offline', color: '#a3a3a3' },
];
