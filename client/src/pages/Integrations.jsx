import { useState } from 'react';
import { RefreshCw, Plug, Trash2, ExternalLink, CheckCircle2, AlertTriangle, PauseCircle, Webhook, KeyRound } from 'lucide-react';
import { useApi, useApp } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { money, num, ago } from '../lib/format.js';
import { Card, Spinner, Modal, Field, CopyField, Badge, Empty } from '../components/ui.jsx';

const Logo = ({ p, size = 44 }) => (
  <div className="tile-logo" style={{ background: `linear-gradient(135deg, ${p.color || p.provider_color}, ${(p.color || p.provider_color) + 'bb'})`, width: size, height: size, color: (p.color || p.provider_color) === '#fffc00' ? '#111' : '#fff' }}>
    {(p.name || p.provider_name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('')}
  </div>
);

export default function Integrations() {
  const { user, toast, refreshMeta } = useApp();
  const { data: providers } = useApi('/integrations/providers');
  const { data: list, reload } = useApi('/integrations');
  const [connecting, setConnecting] = useState(null);
  const [details, setDetails] = useState(null);
  const [syncing, setSyncing] = useState(null);
  const canEdit = user.role !== 'agent';

  if (!providers || !list) return <Spinner />;

  const sync = async (i) => {
    setSyncing(i.id);
    try {
      const r = await api.post(`/integrations/${i.id}/sync`, { days: 30 });
      toast(`Synced ${r.rows} spend rows across ${r.campaigns} campaigns`);
      reload();
      refreshMeta();
    } catch (e) {
      toast(e.message, 'error');
      reload();
    } finally {
      setSyncing(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Connected Accounts</h1>
          <p>Connect your ad & social accounts to pull spend automatically and receive leads by webhook - so every lead has a real cost.</p>
        </div>
      </div>

      <Card title="Your connections" pad={false}>
        {list.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Account</th><th>Status</th><th className="right">Campaigns</th><th className="right">Leads</th><th className="right">Spend synced</th><th>Last sync</th><th /></tr></thead>
              <tbody>
                {list.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <div className="row"><Logo p={i} size={34} /><div><div className="bold">{i.account_name}</div><div className="small muted">{i.provider_name}{i.account_id ? ` · ${i.account_id}` : ''}</div></div></div>
                    </td>
                    <td>
                      {i.status === 'connected' && <Badge color="#16a34a"><CheckCircle2 size={12} /> Connected</Badge>}
                      {i.status === 'error' && <Badge color="#dc2626"><AlertTriangle size={12} /> Error</Badge>}
                      {i.status === 'paused' && <Badge color="#d97706"><PauseCircle size={12} /> Paused</Badge>}
                      {i.last_error && <div className="small neg" style={{ maxWidth: 260 }}>{i.last_error}</div>}
                    </td>
                    <td className="right">{num(i.campaigns)}</td>
                    <td className="right">{num(i.leads)}</td>
                    <td className="right bold">{money(i.spend)}</td>
                    <td className="small muted">{i.last_sync_at ? ago(i.last_sync_at) : 'Never'}</td>
                    <td className="right nowrap">
                      <button className="btn btn-sm" onClick={() => setDetails(i)}><Webhook size={13} /> Lead webhook</button>{' '}
                      {canEdit && i.can_sync && <button className="btn btn-sm btn-primary" disabled={syncing === i.id} onClick={() => sync(i)}><RefreshCw size={13} className={syncing === i.id ? 'spin' : ''} /> {syncing === i.id ? 'Syncing…' : 'Sync spend'}</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={Plug} title="No accounts connected">Pick a platform below to get started. Try the Demo Ad Account to see the full flow.</Empty>}
      </Card>

      <h2 className="mt" style={{ margin: '26px 0 14px' }}>Add a connection</h2>
      <div className="grid g-4">
        {providers.map((p) => (
          <div key={p.key} className="card tile">
            <div className="row between">
              <Logo p={p} />
              {p.sync ? <Badge color="#16a34a">Auto spend sync</Badge> : <Badge color="#0d9488">Leads + manual spend</Badge>}
            </div>
            <div>
              <h3 style={{ fontSize: 15 }}>{p.name}</h3>
              <div className="small muted">{p.subtitle}</div>
            </div>
            <div className="row" style={{ marginTop: 'auto' }}>
              <button className="btn btn-sm btn-primary" disabled={!canEdit} onClick={() => setConnecting(p)}><Plug size={13} /> Connect</button>
              {p.docs && <a className="btn btn-sm btn-ghost" href={p.docs} target="_blank" rel="noreferrer">Docs <ExternalLink size={12} /></a>}
            </div>
          </div>
        ))}
      </div>

      {connecting && <ConnectModal provider={connecting} onClose={() => setConnecting(null)} onSaved={(i) => { setConnecting(null); reload(); setDetails(i); }} />}
      {details && <DetailsModal integration={details} canEdit={canEdit} onClose={() => setDetails(null)} onChanged={() => { setDetails(null); reload(); }} />}
    </>
  );
}

function ConnectModal({ provider, onClose, onSaved }) {
  const { toast, channels } = useApp();
  const [f, setF] = useState({ account_name: provider.name, account_id: '', channel_id: channels.find((c) => c.key === provider.channel)?.id || '', credentials: {} });
  const save = async () => {
    try {
      const i = await api.post('/integrations', { ...f, provider: provider.key });
      toast(`${provider.name} connected`);
      onSaved(i);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Modal title={`Connect ${provider.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}><Plug size={15} /> Connect</button></>}>
      <div className="stack">
        <div className="row"><Logo p={provider} /><div className="text-2 small">Credentials are encrypted at rest with your server's <code>APP_SECRET</code> (AES-256-GCM) and never sent back to the browser.</div></div>
        <Field label="Display name"><input value={f.account_name} onChange={(e) => setF({ ...f, account_name: e.target.value })} /></Field>
        <Field label={provider.accountIdLabel}><input value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })} /></Field>
        <Field label="Attribute leads to channel">
          <select value={f.channel_id} onChange={(e) => setF({ ...f, channel_id: e.target.value })}>
            {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        {provider.fields.map((fl) => (
          <Field key={fl.key} label={`${fl.label}${fl.required ? ' *' : ''}`}>
            <input type={fl.type === 'password' ? 'password' : 'text'} autoComplete="off" value={f.credentials[fl.key] || ''} onChange={(e) => setF({ ...f, credentials: { ...f.credentials, [fl.key]: e.target.value } })} />
          </Field>
        ))}
        {!provider.sync && <div className="small muted"><KeyRound size={12} /> Automatic spend sync for {provider.name} isn't built yet - you'll get a lead webhook now and can record spend manually or via the API.</div>}
      </div>
    </Modal>
  );
}

function DetailsModal({ integration: i, canEdit, onClose, onChanged }) {
  const { toast, user } = useApp();
  const example = `curl -X POST ${i.inbound_url} \\
  -H "Content-Type: application/json" \\
  -d '{"full_name":"Jane Doe","email":"jane@example.com","phone":"555-201-3344",
       "city":"Austin","utm_campaign":"spring_promo","form_name":"Website quote form"}'`;
  return (
    <Modal title={i.account_name} onClose={onClose} size="lg" footer={canEdit && <>
      {user.role === 'admin' && <button className="btn btn-danger" style={{ marginRight: 'auto' }} onClick={async () => { if (window.confirm('Disconnect this account? Synced campaigns and spend are kept.')) { await api.del(`/integrations/${i.id}`); toast('Disconnected'); onChanged(); } }}><Trash2 size={14} /> Disconnect</button>}
      <button className="btn" onClick={async () => { await api.patch(`/integrations/${i.id}`, { status: i.status === 'paused' ? 'connected' : 'paused' }); onChanged(); }}>{i.status === 'paused' ? 'Resume' : 'Pause'}</button>
      <button className="btn" onClick={async () => { if (window.confirm('Generate a new webhook URL? The old one stops working.')) { await api.post(`/integrations/${i.id}/rotate-token`); toast('Webhook URL rotated'); onChanged(); } }}>Rotate URL</button>
    </>}>
      <div className="stack">
        <h3>Inbound lead webhook</h3>
        <p className="text-2" style={{ margin: 0 }}>POST leads here from Zapier, Make, native lead-ad webhooks or your website forms. Leads are attributed to <b>{i.provider_name}</b> automatically; a matching <code>utm_campaign</code> or <code>campaign_id</code> links the campaign so cost per lead is exact.</p>
        <CopyField value={i.inbound_url} />
        <pre className="codeblock">{example}</pre>
        <p className="small muted" style={{ margin: 0 }}>Accepted fields: first_name, last_name, full_name/name, email, phone/phone_number, company, job_title, street/address, city, state, zip/postal_code, country, utm_*, landing_page, referrer, form_name, campaign_id, estimated_value, and any <code>custom_*</code> field.</p>
      </div>
    </Modal>
  );
}
