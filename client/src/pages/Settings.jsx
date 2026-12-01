import { useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { useApp } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { num } from '../lib/format.js';
import { Card, Field, Badge } from '../components/ui.jsx';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'MXN', 'BRL', 'INR', 'JPY', 'ZAR', 'CHF', 'SEK'];

export default function SettingsPage() {
  const { settings, channels, user, toast, refreshMeta } = useApp();
  const isAdmin = user.role === 'admin';
  const [s, setS] = useState({ company_name: settings.company_name, currency: settings.currency, timezone: settings.timezone, default_country: settings.default_country });
  const [ch, setCh] = useState({ name: '', kind: 'paid', color: '#0d9488' });
  const [pw, setPw] = useState({ current: '', next: '' });

  const saveSettings = async () => {
    try { await api.put('/settings', s); toast('Settings saved'); refreshMeta(); } catch (e) { toast(e.message, 'error'); }
  };
  const addChannel = async () => {
    try { await api.post('/channels', ch); setCh({ name: '', kind: 'paid', color: '#0d9488' }); toast('Channel added'); refreshMeta(); } catch (e) { toast(e.message, 'error'); }
  };
  const changePw = async () => {
    try { await api.post('/auth/password', pw); setPw({ current: '', next: '' }); toast('Password changed'); } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <>
      <div className="page-head"><div><h1>Settings</h1><p>Workspace preferences, lead sources and your account.</p></div></div>
      <div className="grid g-2" style={{ alignItems: 'start' }}>
        <Card title="Workspace">
          <div className="form-grid">
            <Field label="Company name" full><input value={s.company_name} disabled={!isAdmin} onChange={(e) => setS({ ...s, company_name: e.target.value })} /></Field>
            <Field label="Currency">
              <select value={s.currency} disabled={!isAdmin} onChange={(e) => setS({ ...s, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
            </Field>
            <Field label="Default country"><input value={s.default_country} disabled={!isAdmin} onChange={(e) => setS({ ...s, default_country: e.target.value })} /></Field>
            <Field label="Timezone" full><input value={s.timezone} disabled={!isAdmin} onChange={(e) => setS({ ...s, timezone: e.target.value })} placeholder="America/Chicago" /></Field>
          </div>
          {isAdmin && <button className="btn btn-primary mt" onClick={saveSettings}><Save size={15} /> Save</button>}
        </Card>

        <Card title="Your password">
          <div className="stack">
            <Field label="Current password"><input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="New password" hint="At least 8 characters"><input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={!pw.current || pw.next.length < 8} onClick={changePw}>Change password</button>
          </div>
        </Card>

        <Card title="Lead source channels" className="span-2" pad={false}>
          <div className="card-body row row-wrap" style={{ borderBottom: '1px solid var(--border)', alignItems: 'flex-end' }}>
            <Field label="Name"><input value={ch.name} onChange={(e) => setCh({ ...ch, name: e.target.value })} placeholder="Billboard, Radio, Nextdoor…" /></Field>
            <Field label="Type">
              <select value={ch.kind} onChange={(e) => setCh({ ...ch, kind: e.target.value })}>
                <option value="paid">Paid</option><option value="organic">Organic</option><option value="referral">Referral</option><option value="offline">Offline</option>
              </select>
            </Field>
            <Field label="Color"><input type="color" value={ch.color} onChange={(e) => setCh({ ...ch, color: e.target.value })} style={{ width: 60, padding: 3 }} /></Field>
            <button className="btn btn-primary" disabled={!ch.name || user.role === 'agent'} onClick={addChannel}><Plus size={15} /> Add channel</button>
          </div>
          <table>
            <thead><tr><th>Channel</th><th>Type</th><th>Color</th><th className="right">Leads</th></tr></thead>
            <tbody>
              {channels.map((c) => (
                <tr key={c.id}>
                  <td className="bold"><span className="dot" style={{ background: c.color, marginRight: 8 }} />{c.name}</td>
                  <td><Badge color={{ paid: '#e11d48', organic: '#22c55e', referral: '#f59e0b', offline: '#64748b' }[c.kind]}>{c.kind}</Badge></td>
                  <td>
                    <input type="color" value={c.color} disabled={user.role === 'agent'} style={{ width: 44, height: 28, padding: 2 }}
                      onChange={async (e) => { await api.patch(`/channels/${c.id}`, { color: e.target.value }); refreshMeta(); }} />
                  </td>
                  <td className="right">{num(c.lead_count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
