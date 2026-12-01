import { useState } from 'react';
import { KeyRound, Plus, Trash2, Webhook, Send, BookOpen, ShieldCheck } from 'lucide-react';
import { useApi, useApp } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { ago } from '../lib/format.js';
import { Card, Spinner, Modal, Field, CopyField, Badge, Empty, Switch, Tabs } from '../components/ui.jsx';

const METHOD_COLORS = { GET: '#0ea5e9', POST: '#22c55e', PATCH: '#f59e0b', PUT: '#f97316', DELETE: '#ef4444' };

const ENDPOINTS = [
  ['GET', '/api/v1/leads', 'List leads. Filters: q, stage, channel_id, campaign_id, assigned_to, temperature, from, to, tag, uncontacted, follow_up_due; sort, order, page, limit'],
  ['POST', '/api/v1/leads', 'Create a lead. utm_campaign auto-links a campaign; utm_source auto-links a channel'],
  ['POST', '/api/v1/leads/bulk', 'Create many leads at once (array body)'],
  ['GET', '/api/v1/leads/:id', 'Lead with notes, activities, stage history, campaign and ROI'],
  ['PATCH', '/api/v1/leads/:id', 'Update fields, change stage, reassign, set revenue'],
  ['DELETE', '/api/v1/leads/:id', 'Soft-delete a lead'],
  ['POST', '/api/v1/leads/:id/notes', 'Add a note { body, pinned }'],
  ['POST', '/api/v1/leads/:id/activities', 'Log a call/sms/email/meeting { type, outcome, duration_sec, body }'],
  ['GET', '/api/v1/leads/export.csv', 'CSV export (same filters as list)'],
  ['GET', '/api/v1/campaigns', 'Campaigns with spend, leads, CPL, CPA, ROI'],
  ['POST', '/api/v1/campaigns', 'Create a campaign'],
  ['POST', '/api/v1/campaigns/:id/spend', 'Record daily spend { date, amount, clicks, impressions } or an array'],
  ['GET', '/api/v1/analytics/overview', 'KPIs, daily series, by-channel, by-rep, funnel. ?from=YYYY-MM-DD&to=YYYY-MM-DD'],
  ['GET', '/api/v1/analytics/campaigns', 'Campaign ROI leaderboard for a date range'],
  ['GET', '/api/v1/channels', 'Lead source channels'],
  ['GET', '/api/v1/users', 'Team members'],
  ['POST', '/api/inbound/:token', 'Public lead webhook per connected account (no API key - the token is the secret)'],
];

export default function Developers() {
  const [tab, setTab] = useState('keys');
  return (
    <>
      <div className="page-head">
        <div>
          <h1>API & Webhooks</h1>
          <p>Build on your CRM: REST API with keys, signed outbound webhooks, and inbound lead endpoints.</p>
        </div>
        <Tabs value={tab} onChange={setTab} options={[{ value: 'keys', label: 'API keys' }, { value: 'webhooks', label: 'Webhooks' }, { value: 'docs', label: 'Reference' }]} />
      </div>
      {tab === 'keys' && <Keys />}
      {tab === 'webhooks' && <Hooks />}
      {tab === 'docs' && <Docs />}
    </>
  );
}

function Keys() {
  const { toast } = useApp();
  const { data, reload } = useApi('/api-keys');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState({ read: true, write: true });
  const [created, setCreated] = useState(null);
  if (!data) return <Spinner />;
  const create = async () => {
    const r = await api.post('/api-keys', { name, scopes: Object.keys(scopes).filter((s) => scopes[s]) });
    setCreated(r);
    setCreating(false);
    setName('');
    reload();
  };
  return (
    <>
      <Card title="API keys" action={<button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> Create key</button>} pad={false}>
        {data.length ? (
          <table>
            <thead><tr><th>Name</th><th>Key</th><th>Scopes</th><th>Created by</th><th>Last used</th><th /></tr></thead>
            <tbody>
              {data.map((k) => (
                <tr key={k.id} style={{ opacity: k.revoked_at ? 0.5 : 1 }}>
                  <td className="bold"><KeyRound size={14} style={{ verticalAlign: -2, color: '#f59e0b' }} /> {k.name}</td>
                  <td><code>{k.prefix}…</code></td>
                  <td>{k.scopes.map((s) => <Badge key={s} color={s === 'write' ? '#f59e0b' : '#0ea5e9'}>{s}</Badge>)}</td>
                  <td className="small">{k.created_by_name}</td>
                  <td className="small muted">{k.last_used_at ? ago(k.last_used_at) : 'Never'}</td>
                  <td className="right">{k.revoked_at ? <Badge color="#94a3b8">revoked</Badge> : <button className="btn btn-sm btn-danger" onClick={async () => { if (window.confirm('Revoke this key? Apps using it will stop working.')) { await api.del(`/api-keys/${k.id}`); toast('Key revoked'); reload(); } }}>Revoke</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty icon={KeyRound} title="No API keys">Create a key to connect Zapier, your website, or custom scripts.</Empty>}
      </Card>
      <Card title="Quick start" className="mt">
        <pre className="codeblock">{`# Create a lead
curl -X POST ${window.location.origin}/api/v1/leads \\
  -H "X-API-Key: lp_your_key" -H "Content-Type: application/json" \\
  -d '{"first_name":"Jane","last_name":"Doe","phone":"555-201-3344","utm_source":"facebook","utm_campaign":"fb_spring"}'

# Record yesterday's ad spend for campaign 3
curl -X POST ${window.location.origin}/api/v1/campaigns/3/spend \\
  -H "X-API-Key: lp_your_key" -H "Content-Type: application/json" \\
  -d '{"date":"2026-11-30","amount":182.40,"clicks":96}'`}</pre>
      </Card>

      {creating && (
        <Modal title="Create API key" onClose={() => setCreating(false)} footer={<><button className="btn" onClick={() => setCreating(false)}>Cancel</button><button className="btn btn-primary" onClick={create}>Create</button></>}>
          <div className="stack">
            <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Zapier, Website form…" autoFocus /></Field>
            <div className="row">
              {['read', 'write'].map((s) => (
                <label key={s} className="row small bold" style={{ gap: 6 }}><input type="checkbox" checked={scopes[s]} onChange={(e) => setScopes({ ...scopes, [s]: e.target.checked })} />{s}</label>
              ))}
            </div>
            <div className="small muted">Keys act with your permissions. Read-only keys can only make GET requests.</div>
          </div>
        </Modal>
      )}
      {created && (
        <Modal title="Your new API key" onClose={() => setCreated(null)} footer={<button className="btn btn-primary" onClick={() => setCreated(null)}>Done</button>}>
          <div className="stack">
            <div className="banner banner-warn">Copy this key now - it won't be shown again.</div>
            <CopyField value={created.key} />
          </div>
        </Modal>
      )}
    </>
  );
}

function Hooks() {
  const { toast } = useApp();
  const { data, reload } = useApi('/webhooks');
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ url: '', events: [] });
  if (!data) return <Spinner />;
  const add = async () => {
    try {
      await api.post('/webhooks', f);
      setAdding(false);
      setF({ url: '', events: [] });
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <>
      <Card title="Outbound webhooks" action={<button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}><Plus size={14} /> Add endpoint</button>}>
        {data.data.length ? (
          <div className="stack">
            {data.data.map((w) => (
              <div key={w.id} className="card card-pad" style={{ boxShadow: 'none' }}>
                <div className="row between row-wrap">
                  <div className="row" style={{ minWidth: 0 }}>
                    <Webhook size={18} color="#f97316" />
                    <code className="bold" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{w.url}</code>
                  </div>
                  <div className="row">
                    {w.last_status != null && <Badge color={w.last_status >= 200 && w.last_status < 300 ? '#16a34a' : '#dc2626'}>last: {w.last_status || 'failed'} · {ago(w.last_delivery_at)}</Badge>}
                    <button className="btn btn-sm" onClick={async () => { try { const r = await api.post(`/webhooks/${w.id}/test`); toast(`Ping returned ${r.status}`); } catch (e) { toast(e.message, 'error'); } reload(); }}><Send size={13} /> Test</button>
                    <Switch on={!!w.active} onChange={async (v) => { await api.patch(`/webhooks/${w.id}`, { active: v }); reload(); }} />
                    <button className="btn btn-sm btn-icon btn-danger" onClick={async () => { if (window.confirm('Delete webhook?')) { await api.del(`/webhooks/${w.id}`); reload(); } }}><Trash2 size={13} /></button>
                  </div>
                </div>
                <div className="row row-wrap small" style={{ marginTop: 10, gap: 6 }}>
                  {w.events.map((e) => <span key={e} className="chip">{e === '*' ? 'all events' : e}</span>)}
                </div>
                <div className="small muted" style={{ marginTop: 10 }}>Signing secret:</div>
                <CopyField value={w.secret} />
              </div>
            ))}
          </div>
        ) : <Empty icon={Webhook} title="No webhooks">Send lead events to your own systems in real time.</Empty>}
      </Card>
      <Card title={<span className="row"><ShieldCheck size={17} color="#16a34a" /> Verifying signatures</span>} className="mt">
        <p className="text-2" style={{ marginTop: 0 }}>Every delivery includes <code>X-LeadPulse-Event</code> and <code>X-LeadPulse-Signature: sha256=&lt;hmac&gt;</code> computed over the raw body with your endpoint's secret.</p>
        <pre className="codeblock">{`import crypto from 'node:crypto';
const expected = 'sha256=' + crypto.createHmac('sha256', process.env.WEBHOOK_SECRET).update(rawBody).digest('hex');
const valid = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.get('x-leadpulse-signature')));`}</pre>
      </Card>
      {adding && (
        <Modal title="Add webhook endpoint" onClose={() => setAdding(false)} footer={<><button className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn-primary" onClick={add}>Add</button></>}>
          <div className="stack">
            <Field label="Endpoint URL"><input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://example.com/hooks/leadpulse" autoFocus /></Field>
            <div className="field" style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--text-2)' }}>Events (none selected = all)</div>
            <div className="grid g-2" style={{ gap: 8 }}>
              {data.events.map((ev) => (
                <label key={ev} className="row small" style={{ gap: 6 }}>
                  <input type="checkbox" checked={f.events.includes(ev)} onChange={(e) => setF({ ...f, events: e.target.checked ? [...f.events, ev] : f.events.filter((x) => x !== ev) })} />
                  <code>{ev}</code>
                </label>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function Docs() {
  return (
    <>
      <Card title={<span className="row"><BookOpen size={17} color="#0d9488" /> Authentication</span>}>
        <p className="text-2" style={{ margin: 0 }}>
          Send your key as <code>X-API-Key: lp_…</code> or <code>Authorization: Bearer lp_…</code>. Base URL: <code>{window.location.origin}/api/v1</code>. All bodies are JSON. Errors return <code>{'{ "error": "message" }'}</code> with a 4xx/5xx status.
        </p>
      </Card>
      <Card title="Endpoints" className="mt" pad={false}>
        <table>
          <tbody>
            {ENDPOINTS.map(([m, p, d]) => (
              <tr key={m + p}>
                <td style={{ width: 80 }}><span className="method" style={{ background: METHOD_COLORS[m] }}>{m}</span></td>
                <td className="nowrap"><code className="bold">{p}</code></td>
                <td className="text-2 small">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
