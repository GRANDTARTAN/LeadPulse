# LeadPulse CRM

**A self-hosted lead tracking CRM that tells you what every lead costs and what it's worth.**

Track each lead from first click to closed deal: how it was generated, who entered it, who it was assigned to, when it was first contacted, every call and note along the way, and the cost and ROI of that one lead. Connect ad accounts to pull spend automatically, and extend it with the REST API, webhooks and plugins.

---

## Features

| Area | What you get |
|---|---|
| **Leads** | Name, phone, alt phone, email, company, title, full address (with map link), tags, temperature, score, custom fields. Search, filter, sort, CSV import/export. |
| **Click to contact** | Big **Call / Text / Email** buttons (`tel:`, `sms:`, `mailto:`) that open your phone or softphone and then prompt you to log the outcome. |
| **Lifecycle** | Stage stepper (New → Contacted → Qualified → Proposal → Negotiation → Won/Lost), stage history with time spent in each stage, lost reasons. |
| **First contact & speed to lead** | First-contact time, who made it, and how (call/sms/email/meeting) are recorded automatically from the first logged touchpoint. Uncontacted leads are flagged with how long they've waited. |
| **Notes & activity** | Pinned notes, a full activity timeline (calls with outcome and duration, texts, emails, meetings, stage changes, assignments, system events). |
| **Attribution** | Channel, campaign, source detail, UTM tags, landing page, referrer, *created via* (manual / API / webhook / import), **input by** and **assigned to**. |
| **Cost per lead & ROI** | Each lead's cost is its explicit acquisition cost, or its campaign's spend split across the campaign's leads. Lead pages show cost, value, revenue, profit and ROI. |
| **Campaigns** | Budgets, daily spend entries, clicks and impressions, plus CPL, CPA, CTR and ROI for every campaign. |
| **Connected accounts** | Meta (Facebook/Instagram), Google Ads and TikTok spend sync; LinkedIn, Microsoft, X, Snapchat and YouTube connections with inbound lead webhooks; a **Demo** account to try the flow without credentials. Credentials are encrypted with AES-256-GCM. |
| **ROI & analytics** | KPIs, leads vs spend over time, CPL and ROI by channel, campaign leaderboard, funnel conversion, rep performance (win rate, contact rate, speed to lead). |
| **Pipeline** | Drag-and-drop kanban board with deal values per stage. |
| **Team** | Admin / manager / agent roles, per-rep stats. |
| **API & webhooks** | REST API (`/api/v1`) with scoped API keys, HMAC-signed outbound webhooks for 9 event types, public inbound lead endpoints for each connected account. |
| **Light & dark mode** | Follows your OS setting by default; toggle with the sun/moon button in the top bar. Your choice is remembered per browser. |
| **Plugins** | Drop-in JS plugins with config UI. Ships with Round-Robin Assignment, Lead Scoring, Slack Notifications and Duplicate Guard. |

## Tech stack

- **Server:** Node.js 22+, Express 5, SQLite through Node's built-in `node:sqlite` (no native build step), JWT auth.
- **Client:** React 19, Vite, React Router, Recharts, Lucide icons, plain CSS (no UI framework).
- **Deploy:** one Docker container with a volume for the database.

---

## Quick start (local)

Requires **Node.js 22.13 or newer**.

```bash
git clone https://github.com/<you>/leadpulse-crm.git
cd leadpulse-crm
npm install
cp .env.example .env        # then set APP_SECRET
npm run seed                # optional: demo data
npm run dev
```

- App: http://localhost:5173 (Vite dev server, proxies `/api` to the API)
- API: http://localhost:4000

With demo data loaded, sign in as **admin@example.com / password123**. Without demo data, the first visit asks you to create the admin account.

> The demo password is for local testing only. Change it or start from an empty database before you put the app on a network.

## Production / self-hosting

### Docker (recommended)

```bash
cp .env.example .env
# set APP_SECRET (openssl rand -base64 48) and PUBLIC_URL
docker compose up -d --build
```

Open http://your-server:4000. Data lives in the `leadpulse-data` volume (`/data/leadpulse.db`). Back it up by copying that file.

### Without Docker

```bash
npm install
npm run build      # builds the client into client/dist
npm start          # serves API + client on PORT (default 4000)
```

Put it behind a reverse proxy (Caddy, nginx, Traefik) for HTTPS. Set `PUBLIC_URL` to the public HTTPS address so inbound webhook URLs are correct.

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `APP_SECRET` | dev value | **Required in production.** Signs sessions and encrypts stored ad-platform credentials. Changing it logs everyone out and makes saved credentials unreadable. |
| `PUBLIC_URL` | `http://localhost:4000` | Base for inbound webhook URLs shown in the UI. |
| `PORT` | `4000` | HTTP port. |
| `DB_PATH` | `./data/leadpulse.db` | SQLite database file. |
| `JWT_TTL` | `7d` | Session length. |

---

## How cost per lead is calculated

1. **Per lead:** if a lead has an `acquisition_cost`, that's its cost (e.g. a $50 referral fee). Otherwise, if it belongs to a campaign, it gets an equal share of that campaign's total spend (minus any explicitly priced leads in the same campaign).
2. **Per period (analytics):** cost = ad spend recorded in the date range + explicit costs on leads without a campaign. CPL = cost ÷ leads, CPA = cost ÷ won, ROI = (revenue − cost) ÷ cost, ROAS = revenue ÷ cost. Revenue uses a cohort view: revenue from leads *created* in the period.

Spend gets in three ways: **Sync spend** on a connected account, manual entry on the Campaigns page, or `POST /api/v1/campaigns/:id/spend` from your own scripts.

Leads get linked to campaigns automatically when their `utm_campaign` matches a campaign's UTM value or name, or when an inbound webhook sends the platform's `campaign_id`.

## Connecting ad accounts

Go to **Connected Accounts → Connect**.

| Platform | Spend sync | What you need |
|---|---|---|
| Meta Ads | ✅ | Ad account ID + a system-user access token with `ads_read` |
| Google Ads | ✅ | Customer ID, developer token, OAuth access token (and MCC ID if applicable) |
| TikTok Ads | ✅ | Advertiser ID + access token |
| LinkedIn, Microsoft, X, Snapchat, YouTube | Webhook + manual/API spend | Account ID (token is stored for when sync is added) |
| Demo | ✅ simulated | Nothing - try the whole flow |

The live connectors follow each platform's published reporting APIs, but they haven't been run against real ad accounts yet. Test with your own credentials first and open an issue if a response format has changed. OAuth access tokens expire, so for production use a long-lived system-user token (Meta) or add a refresh flow (Google).

Every connection also gets an **inbound lead webhook** URL. Point Zapier, Make, a native lead-ad webhook or your website forms at it:

```bash
curl -X POST https://crm.example.com/api/inbound/<token> \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Jane Doe","phone":"555-201-3344","email":"jane@example.com","utm_campaign":"fb_spring"}'
```

## REST API

Create a key under **API & Webhooks → API keys**, then:

```bash
curl https://crm.example.com/api/v1/leads?stage=new \
  -H "X-API-Key: lp_xxxxxxxx"
```

Main endpoints (full list in the in-app **Reference** tab):

| Method | Path | |
|---|---|---|
| GET/POST | `/api/v1/leads` | List (filters: `q, stage, channel_id, campaign_id, assigned_to, from, to, tag…`) / create |
| GET/PATCH/DELETE | `/api/v1/leads/:id` | Read with notes, activities and stage history / update / soft delete |
| POST | `/api/v1/leads/bulk` | Bulk create |
| POST | `/api/v1/leads/:id/notes` | Add note |
| POST | `/api/v1/leads/:id/activities` | Log call/sms/email/meeting |
| GET/POST | `/api/v1/campaigns` | Campaigns with CPL/ROI |
| POST | `/api/v1/campaigns/:id/spend` | Record spend |
| GET | `/api/v1/analytics/overview` | KPIs, series, channels, reps, funnel |

### Outbound webhooks

Events: `lead.created`, `lead.updated`, `lead.stage_changed`, `lead.assigned`, `lead.won`, `lead.lost`, `lead.deleted`, `note.created`, `activity.logged`.

Each POST carries `X-LeadPulse-Event` and `X-LeadPulse-Signature: sha256=<HMAC of raw body with your endpoint secret>`.

## Writing a plugin

Create `server/src/plugins/custom/my-plugin.js`, restart, then enable it under **Plugins**:

```js
export default {
  key: 'vip-alert',
  name: 'VIP Alert',
  description: 'Flags high-value leads.',
  version: '1.0.0',
  icon: 'Crown',
  color: '#eab308',
  configSchema: [{ key: 'threshold', label: 'Minimum value', type: 'number', default: 10000 }],
  hooks: {
    'lead.created': async (lead, ctx) => {
      if (Number(lead.estimated_value) < ctx.config.threshold) return;
      ctx.updateLead(lead.id, { temperature: 'hot' });
      ctx.addActivity(lead.id, { type: 'system', subject: 'Flagged as VIP' });
    },
  },
};
```

`ctx` provides `config`, `db` (`all/get/run`), `log`, `updateLead(id, patch)` and `addActivity(leadId, activity)`. Plugins run inside the server process with full database access, so only install code you trust.

## Project structure

```
leadpulse-crm/
├── server/
│   └── src/
│       ├── index.js            # Express app, route mounting, static client
│       ├── db.js               # SQLite schema, cost-attribution views
│       ├── auth.js             # JWT + API key auth, roles
│       ├── events.js           # event bus → plugins + outbound webhooks
│       ├── services/leads.js   # lead create/update/activity logic
│       ├── routes/             # leads, analytics, campaigns, integrations, admin
│       ├── connectors/         # ad platform spend sync
│       ├── plugins/            # plugin manager, built-in and custom plugins
│       └── seed.js             # demo data
└── client/
    └── src/
        ├── pages/              # Dashboard, Leads, LeadDetail, Pipeline, Campaigns, …
        ├── components/         # Layout, LeadForm, UI kit
        └── lib/                # API client, formatters, hooks
```

## Roadmap ideas

- OAuth "Sign in with Meta/Google" flows instead of pasted tokens
- LinkedIn and Microsoft Ads spend sync
- Built-in calling and SMS through Twilio, with call recording
- Custom pipeline stages and custom field builder
- Email sync (IMAP/Gmail) into the activity timeline
- Postgres support for larger teams

## License

MIT
