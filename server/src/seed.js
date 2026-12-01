/**
 * Demo data: `npm run seed`
 * Creates a team, campaigns with 90 days of spend, ~220 leads with full lifecycles,
 * notes and call logs. Refuses to run if the database already has leads.
 */
import { migrate, q, insert, tx } from './db.js';
import { hashPassword } from './auth.js';
import { DEFAULT_CHANNELS } from './constants.js';
import { randomToken } from './crypto.js';

migrate();
for (const ch of DEFAULT_CHANNELS) if (!q.get('SELECT id FROM channels WHERE key = ?', [ch.key])) insert('channels', ch);

if (q.get('SELECT COUNT(*) n FROM leads').n > 0) {
  console.log('Database already has leads - skipping seed.');
  process.exit(0);
}

let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const between = (a, b) => a + rnd() * (b - a);
const fmt = (d) => d.toISOString().replace('T', ' ').slice(0, 19);
const day = (d) => d.toISOString().slice(0, 10);

const PASSWORD = 'password123';
tx(() => {
  const team = [
    ['Kyle', 'admin@example.com', 'admin', '#0d9488'],
    ['Morgan Manager', 'morgan@example.com', 'manager', '#e11d48'],
    ['Jordan Rivera', 'jordan@example.com', 'agent', '#14b8a6'],
    ['Casey Nguyen', 'casey@example.com', 'agent', '#f59e0b'],
    ['Riley Patel', 'riley@example.com', 'agent', '#f97316'],
    ['Taylor Brooks', 'taylor@example.com', 'agent', '#0ea5e9'],
  ];
  const userIds = {};
  for (const [name, email, role, color] of team) {
    userIds[email] = q.get('SELECT id FROM users WHERE email = ?', [email])?.id ??
      insert('users', { name, email, role, color, phone: `(555) 01${Math.floor(rnd() * 90 + 10)}-${Math.floor(rnd() * 9000 + 1000)}`, password_hash: hashPassword(PASSWORD) });
  }
  const agents = Object.entries(userIds).filter(([e]) => !['admin@example.com'].includes(e)).map(([, id]) => id);
  const ch = Object.fromEntries(q.all('SELECT id, key FROM channels').map((c) => [c.key, c.id]));

  const metaInt = insert('integrations', { provider: 'demo', account_name: 'Demo Meta Account', account_id: 'demo', channel_id: ch.facebook, inbound_token: randomToken(18), created_by: userIds['admin@example.com'] });

  const campaigns = [
    { name: 'FB - Spring Lead Form', channel: 'facebook', daily: [60, 140], utm: 'fb_spring', integration_id: metaInt, quality: 0.9 },
    { name: 'IG - Reels Promo', channel: 'instagram', daily: [30, 90], utm: 'ig_reels', quality: 0.7 },
    { name: 'Google - Brand Search', channel: 'google', daily: [40, 80], utm: 'g_brand', quality: 1.6 },
    { name: 'Google - Competitor Keywords', channel: 'google', daily: [70, 160], utm: 'g_comp', quality: 1.0 },
    { name: 'TikTok - UGC Test', channel: 'tiktok', daily: [25, 75], utm: 'tt_ugc', quality: 0.5 },
    { name: 'LinkedIn - Decision Makers', channel: 'linkedin', daily: [80, 150], utm: 'li_dm', quality: 1.4 },
    { name: 'Newsletter Sponsorship', channel: 'email', daily: [0, 30], utm: 'nl_sponsor', quality: 1.1 },
  ];
  const now = new Date();
  for (const c of campaigns) {
    c.id = insert('campaigns', { name: c.name, channel_id: ch[c.channel], utm_campaign: c.utm, integration_id: c.integration_id, status: 'active', budget: Math.round(c.daily[1] * 90 * 0.9), start_date: day(new Date(now - 90 * 864e5)) });
    for (let i = 89; i >= 0; i--) {
      const d = new Date(now - i * 864e5);
      const amount = +between(...c.daily).toFixed(2);
      const clicks = Math.round(amount / between(0.8, 3.2));
      q.run('INSERT INTO campaign_spend (campaign_id, date, amount, impressions, clicks, source) VALUES (?,?,?,?,?,?)', [c.id, day(d), amount, clicks * Math.round(between(25, 70)), clicks, c.integration_id ? 'sync' : 'manual']);
    }
  }

  const first = ['James', 'Mary', 'Robert', 'Patricia', 'John', 'Jennifer', 'Michael', 'Linda', 'David', 'Elizabeth', 'William', 'Barbara', 'Sofia', 'Mateo', 'Aisha', 'Wei', 'Priya', 'Lucas', 'Olivia', 'Noah', 'Emma', 'Liam', 'Ava', 'Ethan', 'Mia', 'Hiro', 'Fatima', 'Diego', 'Chloe', 'Omar'];
  const last = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Martinez', 'Lopez', 'Wilson', 'Anderson', 'Thomas', 'Lee', 'Kim', 'Chen', 'Singh', 'Okafor', 'Rossi', 'Novak'];
  const companies = ['Acme Corp', 'Brightline Dental', 'Summit Roofing', 'Bluewave Logistics', 'Peak Fitness', 'Northstar Realty', 'Greenleaf Landscaping', 'Harbor Law Group', 'Nimbus Software', 'Copperfield HVAC', null, null, null];
  const titles = ['Owner', 'CEO', 'Office Manager', 'Marketing Director', 'Operations Lead', 'Founder', 'VP Sales', 'Homeowner', null];
  const cities = [['Austin', 'TX', '78701'], ['Denver', 'CO', '80202'], ['Phoenix', 'AZ', '85004'], ['Tampa', 'FL', '33602'], ['Seattle', 'WA', '98101'], ['Charlotte', 'NC', '28202'], ['Columbus', 'OH', '43215'], ['San Diego', 'CA', '92101']];
  const streets = ['Main St', 'Oak Ave', 'Maple Dr', 'Cedar Ln', 'Park Blvd', 'Lakeview Rd', 'Sunset Way'];
  const noteBank = [
    'Interested in the premium package. Wants pricing by Friday.',
    'Prefers texts over calls. Best time is after 5pm.',
    'Spoke with spouse - decision expected next week.',
    'Currently using a competitor, contract ends in 60 days.',
    'Asked for case studies in their industry.',
    'Budget approved. Needs onboarding timeline.',
    'Very price sensitive - offer the annual discount.',
  ];
  const organic = [
    { channel: 'referral', cost: () => 50 },
    { channel: 'website', cost: () => null },
    { channel: 'seo', cost: () => null },
    { channel: 'event', cost: () => +between(20, 60).toFixed(2) },
    { channel: 'cold_call', cost: () => null },
  ];
  const STAGE_FLOW = ['new', 'contacted', 'qualified', 'proposal', 'negotiation'];

  for (let i = 0; i < 220; i++) {
    const isPaid = rnd() < 0.72;
    const camp = isPaid ? pick(campaigns) : null;
    const org = isPaid ? null : pick(organic);
    const quality = camp ? camp.quality : 1.2;
    const created = new Date(now - Math.pow(rnd(), 0.8) * 88 * 864e5 - rnd() * 864e5);
    const [city, state, zip] = pick(cities);
    const fn = pick(first);
    const ln = pick(last);
    const agent = pick(agents);
    const creator = isPaid ? null : pick(Object.values(userIds));
    const value = Math.round(between(800, 12000) / 50) * 50;

    // Lifecycle simulation
    const age = (now - created) / 864e5;
    let reach = 0;
    const p = 0.55 * Math.min(quality, 1.6);
    while (reach < STAGE_FLOW.length - 1 && rnd() < p && reach < age / 2 + 1) reach++;
    let final = STAGE_FLOW[reach];
    if (reach >= 2 && age > 7) final = rnd() < 0.35 * quality ? 'won' : rnd() < 0.4 ? 'lost' : final;
    else if (age > 20 && rnd() < 0.25) final = 'lost';

    const contacted = reach > 0 || final === 'won' || final === 'lost' || rnd() < 0.5;
    const firstContact = contacted ? new Date(+created + between(4, 60 * 30) * 60000) : null;
    const wonAt = final === 'won' ? new Date(Math.min(+now, +created + between(5, 30) * 864e5)) : null;

    const leadId = insert('leads', {
      first_name: fn, last_name: ln,
      email: `${fn}.${ln}${i}@example.com`.toLowerCase(),
      phone: `(555) ${String(200 + Math.floor(rnd() * 700))}-${String(1000 + Math.floor(rnd() * 8999))}`,
      company: pick(companies), job_title: pick(titles),
      street: `${Math.floor(between(100, 9999))} ${pick(streets)}`, city, state, zip, country: 'US',
      stage: final, temperature: pick(['hot', 'warm', 'warm', 'cold']),
      score: Math.round(between(20, 95)),
      channel_id: camp ? ch[camp.channel] : ch[org.channel],
      campaign_id: camp?.id ?? null,
      integration_id: camp?.integration_id ?? null,
      source_detail: camp ? pick(['Lead form', 'Landing page', 'Messenger', 'Call extension']) : pick(['Friend referral', 'Contact form', 'Booth visit', 'Inbound call']),
      utm_source: camp ? camp.channel : null, utm_medium: camp ? 'cpc' : null, utm_campaign: camp?.utm ?? null,
      landing_page: camp ? `https://example.com/lp/${camp.utm}` : null,
      created_by: creator, created_via: isPaid ? pick(['webhook', 'integration', 'manual']) : 'manual',
      assigned_to: agent, assigned_at: fmt(new Date(+created + 60000)),
      acquisition_cost: org ? org.cost() : null,
      estimated_value: value,
      revenue: final === 'won' ? Math.round(value * between(0.8, 1.3)) : 0,
      won_at: wonAt ? fmt(wonAt) : null,
      lost_reason: final === 'lost' ? pick(['Went with competitor', 'No budget', 'Unresponsive', 'Not a fit', 'Timing']) : null,
      first_contact_at: firstContact ? fmt(firstContact) : null,
      first_contact_by: firstContact ? agent : null,
      first_contact_method: firstContact ? pick(['call', 'call', 'sms', 'email']) : null,
      last_contact_at: firstContact ? fmt(new Date(Math.min(+now, +firstContact + between(0, 10) * 864e5))) : null,
      next_follow_up_at: !['won', 'lost'].includes(final) ? fmt(new Date(+now + between(-2, 7) * 864e5)) : null,
      tags: JSON.stringify(rnd() < 0.3 ? [pick(['vip', 'spanish', 'commercial', 'residential', 'repeat'])] : []),
      created_at: fmt(created), updated_at: fmt(created),
    });

    q.run('INSERT INTO activities (lead_id, user_id, type, subject, created_at) VALUES (?,?,?,?,?)', [leadId, creator, 'created', `Lead created via ${isPaid ? 'campaign' : 'manual entry'}`, fmt(created)]);
    // Stage history
    const path = final === 'won' || final === 'lost' ? [...STAGE_FLOW.slice(0, reach + 1), final] : STAGE_FLOW.slice(0, reach + 1);
    let t = +created;
    let prev = null;
    for (const s of path) {
      q.run('INSERT INTO stage_history (lead_id, from_stage, to_stage, user_id, created_at) VALUES (?,?,?,?,?)', [leadId, prev, s, prev ? agent : creator, fmt(new Date(Math.min(t, +now)))]);
      if (prev) q.run('INSERT INTO activities (lead_id, user_id, type, subject, created_at) VALUES (?,?,?,?,?)', [leadId, agent, 'stage_change', `Stage: ${prev} → ${s}`, fmt(new Date(Math.min(t, +now)))]);
      prev = s;
      t += between(0.5, 6) * 864e5;
    }
    if (firstContact) {
      const calls = 1 + Math.floor(rnd() * 4);
      for (let c = 0; c < calls; c++) {
        const at = new Date(Math.min(+now, +firstContact + c * between(0.5, 3) * 864e5));
        const outcome = pick(['connected', 'connected', 'voicemail', 'no_answer']);
        q.run('INSERT INTO activities (lead_id, user_id, type, direction, outcome, duration_sec, subject, created_at) VALUES (?,?,?,?,?,?,?,?)',
          [leadId, agent, c === 0 ? 'call' : pick(['call', 'sms', 'email']), 'outbound', outcome, outcome === 'connected' ? Math.round(between(60, 900)) : null, c === 0 ? 'First contact' : 'Follow-up', fmt(at)]);
      }
    }
    if (rnd() < 0.55) q.run('INSERT INTO lead_notes (lead_id, user_id, body, pinned, created_at) VALUES (?,?,?,?,?)', [leadId, agent, pick(noteBank), rnd() < 0.2 ? 1 : 0, fmt(new Date(+created + 3600e3))]);
  }

  for (const k of ['lead-scoring', 'duplicate-guard']) q.run('INSERT OR REPLACE INTO plugins (key, enabled, config) VALUES (?, 1, COALESCE((SELECT config FROM plugins WHERE key = ?), ?))', [k, k, '{}']);
  q.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('company_name', 'Grand Tartan')");
});

console.log(`\nSeeded demo data. Sign in with admin@example.com / ${PASSWORD}\n`);
