import { useState } from 'react';
import { Save } from 'lucide-react';
import { Modal, Field } from './ui.jsx';
import { api } from '../lib/api.js';
import { useApp } from '../lib/hooks.js';
import { toInput, fromInput } from '../lib/format.js';

const BLANK = {
  first_name: '', last_name: '', email: '', phone: '', alt_phone: '', company: '', job_title: '', website: '',
  street: '', city: '', state: '', zip: '', country: '',
  stage: 'new', temperature: 'warm', channel_id: '', campaign_id: '', source_detail: '',
  utm_source: '', utm_medium: '', utm_campaign: '', landing_page: '',
  assigned_to: '', acquisition_cost: '', estimated_value: '', revenue: '', next_follow_up_at: '', tags: '',
};

/** Create or edit a lead. Pass `lead` to edit. */
export default function LeadForm({ lead, onClose, onSaved }) {
  const { stages, users, channels, campaigns, toast, settings } = useApp();
  const [f, setF] = useState(() =>
    lead
      ? { ...BLANK, ...Object.fromEntries(Object.entries(lead).map(([k, v]) => [k, v ?? ''])), tags: (lead.tags || []).join(', '), next_follow_up_at: toInput(lead.next_follow_up_at) }
      : { ...BLANK, country: settings.default_country || '' },
  );
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      const body = {};
      for (const k of Object.keys(BLANK)) body[k] = f[k] === '' ? null : f[k];
      body.tags = f.tags ? f.tags.split(',').map((t) => t.trim()).filter(Boolean) : [];
      body.next_follow_up_at = fromInput(f.next_follow_up_at);
      if (!lead && body.revenue == null) delete body.revenue;
      const saved = lead ? await api.patch(`/leads/${lead.id}`, body) : await api.post('/leads', body);
      toast(lead ? 'Lead updated' : 'Lead created');
      onSaved(saved);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const camps = campaigns.filter((c) => !f.channel_id || String(c.channel_id) === String(f.channel_id));

  return (
    <Modal
      title={lead ? 'Edit lead' : 'New lead'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !f.first_name} onClick={submit}>
            <Save size={16} /> {lead ? 'Save changes' : 'Create lead'}
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit}>
        <div className="form-section">Contact</div>
        <Field label="First name *"><input autoFocus value={f.first_name} onChange={set('first_name')} required /></Field>
        <Field label="Last name"><input value={f.last_name} onChange={set('last_name')} /></Field>
        <Field label="Phone"><input type="tel" value={f.phone} onChange={set('phone')} placeholder="(555) 123-4567" /></Field>
        <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Company"><input value={f.company} onChange={set('company')} /></Field>
        <Field label="Job title"><input value={f.job_title} onChange={set('job_title')} /></Field>

        <div className="form-section">Address</div>
        <Field label="Street" full><input value={f.street} onChange={set('street')} /></Field>
        <Field label="City"><input value={f.city} onChange={set('city')} /></Field>
        <Field label="State / Region"><input value={f.state} onChange={set('state')} /></Field>
        <Field label="ZIP / Postal code"><input value={f.zip} onChange={set('zip')} /></Field>
        <Field label="Country"><input value={f.country} onChange={set('country')} /></Field>

        <div className="form-section">Source & attribution</div>
        <Field label="Channel (how it was generated)">
          <select value={f.channel_id} onChange={set('channel_id')}>
            <option value="">— Select —</option>
            {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Campaign">
          <select value={f.campaign_id} onChange={set('campaign_id')}>
            <option value="">— None —</option>
            {camps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Source detail" hint="e.g. Lead form, Booth #12, referred by Jane"><input value={f.source_detail} onChange={set('source_detail')} /></Field>
        <Field label="UTM campaign" hint="Auto-matches a campaign if left blank above"><input value={f.utm_campaign} onChange={set('utm_campaign')} /></Field>

        <div className="form-section">Ownership & value</div>
        <Field label="Assigned to (who got the lead)">
          <select value={f.assigned_to} onChange={set('assigned_to')}>
            <option value="">Unassigned</option>
            {users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Field>
        <Field label="Stage">
          <select value={f.stage} onChange={set('stage')}>
            {stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Temperature">
          <select value={f.temperature} onChange={set('temperature')}>
            <option value="hot">🔥 Hot</option>
            <option value="warm">☀️ Warm</option>
            <option value="cold">❄️ Cold</option>
          </select>
        </Field>
        <Field label="Next follow-up"><input type="datetime-local" value={f.next_follow_up_at} onChange={set('next_follow_up_at')} /></Field>
        <Field label="Estimated deal value"><input type="number" min="0" step="any" value={f.estimated_value} onChange={set('estimated_value')} /></Field>
        <Field label="Acquisition cost override" hint="Leave blank to auto-allocate from campaign spend"><input type="number" min="0" step="any" value={f.acquisition_cost} onChange={set('acquisition_cost')} /></Field>
        {lead && <Field label="Revenue (closed)"><input type="number" min="0" step="any" value={f.revenue} onChange={set('revenue')} /></Field>}
        <Field label="Tags" hint="Comma separated" full={!lead}><input value={f.tags} onChange={set('tags')} placeholder="vip, commercial" /></Field>
      </form>
    </Modal>
  );
}
