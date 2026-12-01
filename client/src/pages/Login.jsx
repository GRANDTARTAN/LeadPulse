import { useEffect, useState } from 'react';
import { Activity, PhoneCall, PieChart, Share2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { Field } from '../components/ui.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function Login({ onLogin }) {
  const [status, setStatus] = useState(null);
  const [f, setF] = useState({ name: '', email: '', password: '', company_name: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => { api.get('/auth/status').then(setStatus).catch(() => setStatus({})); }, []);
  const setup = status?.needs_setup;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await api.post(setup ? '/auth/setup' : '/auth/login', f);
      await onLogin(r.token, r.user);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-art">
        <div className="auth-blob" style={{ width: 380, height: 380, background: '#fb7185', right: -120, top: -80 }} />
        <div className="auth-blob" style={{ width: 300, height: 300, background: '#60a5fa', left: -100, bottom: -60 }} />
        <div className="row" style={{ position: 'relative' }}>
          <div className="brand-logo"><Activity size={19} color="#fff" strokeWidth={2.6} /></div>
          <span className="brand-name" style={{ fontSize: 20 }}>LeadPulse</span>
        </div>
        <div style={{ position: 'relative' }}>
          <h1>Know what every lead costs - and what it's worth.</h1>
          <p>Track every lead from first click to closed deal. Connect your ad accounts, measure cost per lead and ROI by channel, and give your team one place to call, note and follow up.</p>
          <div className="stack" style={{ marginTop: 28, gap: 14 }}>
            {[[Share2, 'Connect Meta, Google, TikTok & more'], [PieChart, 'Cost per lead & ROI on every lead'], [PhoneCall, 'Click-to-call, notes & full lifecycle']].map(([I, t]) => (
              <div key={t} className="row"><span className="kpi-icon" style={{ background: 'rgba(255,255,255,.15)' }}><I size={16} /></span>{t}</div>
            ))}
          </div>
        </div>
        <div className="small" style={{ opacity: 0.7, position: 'relative' }}>Self-hosted · Your data stays on your server</div>
      </div>

      <div className="auth-form">
        <ThemeToggle className="auth-theme" />
        <form className="auth-card stack" onSubmit={submit} style={{ gap: 16 }}>
          <div>
            <h1>{setup ? 'Set up your CRM' : 'Welcome back'}</h1>
            <p className="text-2" style={{ marginTop: 6 }}>{setup ? 'Create the first admin account.' : `Sign in to ${status?.company_name || 'LeadPulse'}.`}</p>
          </div>
          {setup && (
            <>
              <Field label="Company name"><input value={f.company_name} onChange={set('company_name')} placeholder="Acme Inc." /></Field>
              <Field label="Your name"><input value={f.name} onChange={set('name')} required /></Field>
            </>
          )}
          <Field label="Email"><input type="email" value={f.email} onChange={set('email')} required autoFocus /></Field>
          <Field label="Password" hint={setup ? 'At least 8 characters' : null}><input type="password" value={f.password} onChange={set('password')} required /></Field>
          {err && <div className="banner banner-error">{err}</div>}
          <button className="btn btn-primary btn-lg" disabled={busy}>{setup ? 'Create account' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  );
}
