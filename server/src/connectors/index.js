/**
 * Ad-platform connectors.
 *
 * Each connector describes the credentials it needs and (optionally) implements
 *   fetchSpend({ accountId, credentials, from, to }) -> [{ external_id, name, date, amount, impressions, clicks }]
 * which the sync endpoint upserts into campaigns + campaign_spend.
 *
 * Every connector also gets an inbound lead webhook URL, so lead-form tools
 * (Zapier, Make, native lead-ad webhooks, your website) can push leads in.
 *
 * NOTE: the live API calls below follow each platform's documented reporting
 * endpoints but require your own developer app / tokens. Use the "demo"
 * provider to try the full flow without credentials.
 */

const iso = (d) => d.toISOString().slice(0, 10);

async function getJson(url, init) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.error?.message || body?.message || `HTTP ${r.status}`);
  return body;
}

const meta = {
  key: 'meta_ads',
  name: 'Meta Ads',
  subtitle: 'Facebook & Instagram',
  channel: 'facebook',
  color: '#1877f2',
  docs: 'https://developers.facebook.com/docs/marketing-api/insights',
  fields: [
    { key: 'access_token', label: 'System user access token', type: 'password', required: true },
  ],
  accountIdLabel: 'Ad account ID (numbers only, without act_)',
  sync: true,
  async fetchSpend({ accountId, credentials, from, to }) {
    const params = new URLSearchParams({
      level: 'campaign',
      fields: 'campaign_id,campaign_name,spend,impressions,clicks',
      time_increment: '1',
      time_range: JSON.stringify({ since: from, until: to }),
      limit: '500',
      access_token: credentials.access_token,
    });
    let url = `https://graph.facebook.com/v21.0/act_${accountId}/insights?${params}`;
    const rows = [];
    while (url) {
      const body = await getJson(url);
      for (const r of body.data || []) {
        rows.push({
          external_id: r.campaign_id, name: r.campaign_name, date: r.date_start,
          amount: Number(r.spend || 0), impressions: Number(r.impressions || 0), clicks: Number(r.clicks || 0),
        });
      }
      url = body.paging?.next || null;
    }
    return rows;
  },
};

const google = {
  key: 'google_ads',
  name: 'Google Ads',
  subtitle: 'Search, Display & YouTube',
  channel: 'google',
  color: '#ea4335',
  docs: 'https://developers.google.com/google-ads/api/rest/overview',
  fields: [
    { key: 'developer_token', label: 'Developer token', type: 'password', required: true },
    { key: 'access_token', label: 'OAuth access token', type: 'password', required: true },
    { key: 'login_customer_id', label: 'Manager (MCC) customer ID (optional)', type: 'text' },
  ],
  accountIdLabel: 'Customer ID (no dashes)',
  sync: true,
  async fetchSpend({ accountId, credentials, from, to }) {
    const headers = {
      'content-type': 'application/json',
      'developer-token': credentials.developer_token,
      authorization: `Bearer ${credentials.access_token}`,
    };
    if (credentials.login_customer_id) headers['login-customer-id'] = credentials.login_customer_id;
    const query = `SELECT campaign.id, campaign.name, segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks
                   FROM campaign WHERE segments.date BETWEEN '${from}' AND '${to}'`;
    const body = await getJson(`https://googleads.googleapis.com/v18/customers/${accountId}/googleAds:searchStream`, {
      method: 'POST', headers, body: JSON.stringify({ query }),
    });
    const rows = [];
    for (const chunk of Array.isArray(body) ? body : [body]) {
      for (const r of chunk.results || []) {
        rows.push({
          external_id: String(r.campaign.id), name: r.campaign.name, date: r.segments.date,
          amount: Number(r.metrics.costMicros || 0) / 1e6,
          impressions: Number(r.metrics.impressions || 0), clicks: Number(r.metrics.clicks || 0),
        });
      }
    }
    return rows;
  },
};

const tiktok = {
  key: 'tiktok_ads',
  name: 'TikTok Ads',
  subtitle: 'TikTok for Business',
  channel: 'tiktok',
  color: '#fe2c55',
  docs: 'https://business-api.tiktok.com/portal/docs',
  fields: [{ key: 'access_token', label: 'Access token', type: 'password', required: true }],
  accountIdLabel: 'Advertiser ID',
  sync: true,
  async fetchSpend({ accountId, credentials, from, to }) {
    const params = new URLSearchParams({
      advertiser_id: accountId,
      report_type: 'BASIC',
      data_level: 'AUCTION_CAMPAIGN',
      dimensions: JSON.stringify(['campaign_id', 'stat_time_day']),
      metrics: JSON.stringify(['campaign_name', 'spend', 'impressions', 'clicks']),
      start_date: from,
      end_date: to,
      page_size: '1000',
    });
    const body = await getJson(`https://business-api.tiktok.com/open_api/v1.3/report/integrated/get/?${params}`, {
      headers: { 'Access-Token': credentials.access_token },
    });
    if (body.code && body.code !== 0) throw new Error(body.message);
    return (body.data?.list || []).map((r) => ({
      external_id: r.dimensions.campaign_id, name: r.metrics.campaign_name,
      date: r.dimensions.stat_time_day.slice(0, 10), amount: Number(r.metrics.spend || 0),
      impressions: Number(r.metrics.impressions || 0), clicks: Number(r.metrics.clicks || 0),
    }));
  },
};

/** Platforms where we accept inbound leads + manual/CSV/API spend (live sync on the roadmap). */
const simple = (key, name, subtitle, channel, color, docs) => ({
  key, name, subtitle, channel, color, docs,
  fields: [{ key: 'access_token', label: 'Access token (stored for future sync)', type: 'password' }],
  accountIdLabel: 'Account ID',
  sync: false,
});

const demo = {
  key: 'demo',
  name: 'Demo Ad Account',
  subtitle: 'Simulated spend - try the flow',
  channel: 'facebook',
  color: '#0284c7',
  docs: null,
  fields: [],
  accountIdLabel: 'Any label',
  sync: true,
  async fetchSpend({ from, to }) {
    const rows = [];
    const camps = [
      { external_id: 'demo-1', name: 'Demo - Retargeting' },
      { external_id: 'demo-2', name: 'Demo - Lookalike Audiences' },
    ];
    for (let d = new Date(from); d <= new Date(to); d.setDate(d.getDate() + 1)) {
      for (const c of camps) {
        const clicks = 20 + Math.floor(Math.random() * 80);
        rows.push({ ...c, date: iso(d), amount: +(clicks * (0.6 + Math.random())).toFixed(2), impressions: clicks * 45, clicks });
      }
    }
    return rows;
  },
};

export const CONNECTORS = [
  meta,
  google,
  tiktok,
  simple('linkedin_ads', 'LinkedIn Ads', 'Campaign Manager', 'linkedin', '#0a66c2', 'https://learn.microsoft.com/en-us/linkedin/marketing/'),
  simple('microsoft_ads', 'Microsoft Ads', 'Bing search network', 'bing', '#00a4ef', 'https://learn.microsoft.com/en-us/advertising/guides/'),
  simple('x_ads', 'X Ads', 'Promoted posts', 'x', '#334155', 'https://developer.x.com/en/docs/x-ads-api'),
  simple('snapchat_ads', 'Snapchat Ads', 'Snap Ads Manager', 'website', '#fffc00', 'https://marketingapi.snapchat.com/docs/'),
  simple('youtube', 'YouTube', 'Channel & video leads', 'youtube', '#ff0000', 'https://developers.google.com/youtube'),
  demo,
];

export const getConnector = (key) => CONNECTORS.find((c) => c.key === key);

export const publicConnector = ({ fetchSpend, ...rest }) => rest;
