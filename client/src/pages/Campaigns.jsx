import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Megaphone, DollarSign, Trash2, Pencil } from 'lucide-react';
import { useApi, useApp } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { money, num, pct, date } from '../lib/format.js';
import { Card, Spinner, Empty, Modal, Field, ChannelTag, Badge, Kpi, Bar } from '../components/ui.jsx';

export default function Campaigns() {
  const { refreshMeta, user } = useApp();
  const { data, reload } = useApi('/campaigns');
  const [editing, setEditing] = useState(null);
  const [spendFor, setSpendFor] = useState(null);
  const canEdit = user.role !== 'agent';

  if (!data) return <Spinner />;
  const totals = data.reduce((a, c) => ({ spend: a.spend + c.spend, leads: a.leads + c.lead_count, won: a.won + c.won, revenue: a.revenue + c.revenue }), { spend: 0, leads: 0, won: 0, revenue: 0 });
  const done = () => { reload(); refreshMeta(); };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Campaigns</h1>
          <p>Spend, leads, cost per lead and ROI for every campaign - all time.</p>
        </div>
        {canEdit && <button className="btn btn-primary" onClick={() => setEditing({})}><Plus size={16} /> New campaign</button>}
      </div>

      <div className="grid g-4">
        <Kpi label="Total spend" value={money(totals.spend, { compact: true })} icon={DollarSign} color="#e11d48" />
        <Kpi label="Leads" value={num(totals.leads)} sub={`${money(totals.leads ? totals.spend / totals.leads : null, { cents: true })} avg CPL`} icon={Megaphone} color="#0d9488" />
        <Kpi label="Won" value={num(totals.won)} sub={`${money(totals.won ? totals.spend / totals.won : null)} per acquisition`} icon={Megaphone} color="#22c55e" />
        <Kpi label="Campaign ROI" value={pct(totals.spend ? ((totals.revenue - totals.spend) / totals.spend) * 100 : null, 0)} sub={`${money(totals.revenue, { compact: true })} revenue`} icon={Megaphone} color="#14b8a6" />
      </div>

      <Card pad={false} className="mt">
        {data.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Campaign</th><th>Channel</th><th>Status</th><th className="right">Spend</th><th>Budget</th>
                  <th className="right">Clicks</th><th className="right">Leads</th><th className="right">CPL</th>
                  <th className="right">Won</th><th className="right">Revenue</th><th className="right">ROI</th><th />
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link to={`/leads?campaign_id=${c.id}`} className="bold">{c.name}</Link>
                      <div className="small muted">{c.integration_name ? `Synced · ${c.integration_name}` : c.utm_campaign ? `utm: ${c.utm_campaign}` : `Since ${date(c.start_date || c.created_at)}`}</div>
                    </td>
                    <td><ChannelTag name={c.channel_name} color={c.channel_color} /></td>
                    <td><Badge color={c.status === 'active' ? '#22c55e' : c.status === 'paused' ? '#f59e0b' : '#94a3b8'}>{c.status}</Badge></td>
                    <td className="right bold">{money(c.spend)}</td>
                    <td style={{ minWidth: 110 }}>
                      {c.budget ? <><Bar value={c.spend} max={c.budget} color={c.budget_used > 100 ? '#ef4444' : '#0d9488'} /><div className="small muted">{pct(c.budget_used, 0)} of {money(c.budget, { compact: true })}</div></> : <span className="muted">—</span>}
                    </td>
                    <td className="right">{num(c.clicks)}</td>
                    <td className="right">{num(c.lead_count)}</td>
                    <td className="right bold">{money(c.cpl, { cents: true })}</td>
                    <td className="right">{num(c.won)}</td>
                    <td className="right">{money(c.revenue)}</td>
                    <td className="right"><span className={c.roi == null ? 'muted' : c.roi >= 0 ? 'pos bold' : 'neg bold'}>{pct(c.roi, 0)}</span></td>
                    <td className="nowrap right">
                      {canEdit && (
                        <>
                          <button className="btn btn-sm" onClick={() => setSpendFor(c)}><DollarSign size={13} /> Spend</button>{' '}
                          <button className="btn btn-sm btn-icon" onClick={() => setEditing(c)}><Pencil size={13} /></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon={Megaphone} title="No campaigns yet">Create one, or connect an ad account to import campaigns automatically.</Empty>
        )}
      </Card>

      {editing && <CampaignForm campaign={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); done(); }} />}
      {spendFor && <SpendModal campaign={spendFor} onClose={() => { setSpendFor(null); done(); }} />}
    </>
  );
}

function CampaignForm({ campaign, onClose, onSaved }) {
  const { channels, toast, user } = useApp();
  const [f, setF] = useState({ name: '', channel_id: '', status: 'active', budget: '', start_date: '', end_date: '', utm_campaign: '', notes: '', ...campaign });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    try {
      const body = { name: f.name, channel_id: f.channel_id || null, status: f.status, budget: f.budget || null, start_date: f.start_date || null, end_date: f.end_date || null, utm_campaign: f.utm_campaign || null, notes: f.notes || null };
      campaign.id ? await api.patch(`/campaigns/${campaign.id}`, body) : await api.post('/campaigns', body);
      toast('Campaign saved');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Modal
      title={campaign.id ? 'Edit campaign' : 'New campaign'} onClose={onClose}
      footer={<>
        {campaign.id && user.role === 'admin' && <button className="btn btn-danger" style={{ marginRight: 'auto' }} onClick={async () => { if (window.confirm('Delete this campaign? Leads keep their channel.')) { await api.del(`/campaigns/${campaign.id}`); onSaved(); } }}><Trash2 size={14} /> Delete</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!f.name} onClick={save}>Save</button>
      </>}
    >
      <div className="form-grid">
        <Field label="Name *" full><input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Channel">
          <select value={f.channel_id || ''} onChange={set('channel_id')}>
            <option value="">—</option>
            {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select value={f.status} onChange={set('status')}><option value="active">Active</option><option value="paused">Paused</option><option value="ended">Ended</option></select>
        </Field>
        <Field label="Budget"><input type="number" value={f.budget || ''} onChange={set('budget')} /></Field>
        <Field label="UTM campaign value" hint="Leads with this utm_campaign auto-attach"><input value={f.utm_campaign || ''} onChange={set('utm_campaign')} /></Field>
        <Field label="Start date"><input type="date" value={f.start_date || ''} onChange={set('start_date')} /></Field>
        <Field label="End date"><input type="date" value={f.end_date || ''} onChange={set('end_date')} /></Field>
        <Field label="Notes" full><textarea value={f.notes || ''} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  );
}

function SpendModal({ campaign, onClose }) {
  const { toast } = useApp();
  const { data, reload } = useApi(`/campaigns/${campaign.id}`);
  const [f, setF] = useState({ date: new Date().toISOString().slice(0, 10), amount: '', clicks: '', impressions: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async () => {
    try {
      await api.post(`/campaigns/${campaign.id}/spend`, f);
      setF({ ...f, amount: '', clicks: '', impressions: '' });
      toast('Spend recorded');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Modal title={`Spend · ${campaign.name}`} onClose={onClose} size="lg">
      <div className="row row-wrap" style={{ alignItems: 'flex-end' }}>
        <Field label="Date"><input type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Amount"><input type="number" step="0.01" value={f.amount} onChange={set('amount')} placeholder="0.00" /></Field>
        <Field label="Clicks"><input type="number" value={f.clicks} onChange={set('clicks')} /></Field>
        <Field label="Impressions"><input type="number" value={f.impressions} onChange={set('impressions')} /></Field>
        <button className="btn btn-primary" disabled={!f.amount} onClick={add}><Plus size={15} /> Add</button>
      </div>
      <p className="small muted">Entering a date that already has manual spend replaces it. Synced spend from connected accounts is kept separately.</p>
      {!data ? <Spinner /> : (
        <div className="table-wrap" style={{ maxHeight: 340, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 12 }}>
          <table>
            <thead><tr><th>Date</th><th className="right">Amount</th><th className="right">Clicks</th><th className="right">Impr.</th><th>Source</th><th /></tr></thead>
            <tbody>
              {data.spend_entries.map((s) => (
                <tr key={s.id}>
                  <td>{s.date}</td><td className="right bold">{money(s.amount, { cents: true })}</td><td className="right">{num(s.clicks)}</td><td className="right">{num(s.impressions)}</td>
                  <td><span className="chip">{s.source}</span></td>
                  <td className="right"><button className="btn btn-ghost btn-sm btn-icon" onClick={() => api.del(`/campaigns/${campaign.id}/spend/${s.id}`).then(reload)}><Trash2 size={13} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.spend_entries.length && <Empty title="No spend recorded" />}
        </div>
      )}
    </Modal>
  );
}
