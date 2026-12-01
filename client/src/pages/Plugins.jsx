import { useState } from 'react';
import { Puzzle, Settings2, Shuffle, Gauge, MessageSquare, CopyCheck, Crown, Bell, Bot, Zap, Mail, Phone, Tag, Star, Shield, Webhook, Calendar, Sparkles } from 'lucide-react';

/** Icons plugins may reference by name (keep the bundle small - add more here if you need them). */
const ICONS = { Puzzle, Shuffle, Gauge, MessageSquare, CopyCheck, Crown, Bell, Bot, Zap, Mail, Phone, Tag, Star, Shield, Webhook, Calendar, Sparkles };
import { useApi, useApp } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { Card, Spinner, Switch, Modal, Field, Badge } from '../components/ui.jsx';

export default function Plugins() {
  const { user, toast } = useApp();
  const { data, reload } = useApi('/plugins');
  const [configuring, setConfiguring] = useState(null);
  if (!data) return <Spinner />;
  const isAdmin = user.role === 'admin';

  const toggle = async (p, enabled) => {
    await api.patch(`/plugins/${p.key}`, { enabled });
    toast(`${p.name} ${enabled ? 'enabled' : 'disabled'}`);
    reload();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Plugins</h1>
          <p>Extend LeadPulse with automations that react to lead events. Drop your own into <code>server/src/plugins/custom/</code>.</p>
        </div>
      </div>
      <div className="grid g-3">
        {data.map((p) => {
          const Icon = ICONS[p.icon] || Puzzle;
          return (
            <div key={p.key} className="card tile" style={{ borderTop: `4px solid ${p.color}` }}>
              <div className="row between">
                <div className="tile-logo" style={{ background: `linear-gradient(135deg, ${p.color}, ${p.color}aa)` }}><Icon size={22} /></div>
                <Switch on={p.enabled} disabled={!isAdmin} onChange={(v) => toggle(p, v)} />
              </div>
              <div>
                <div className="row" style={{ gap: 8 }}>
                  <h3 style={{ fontSize: 15 }}>{p.name}</h3>
                  <span className="small muted">v{p.version}</span>
                  {p.source === 'custom' && <Badge color="#f97316">custom</Badge>}
                </div>
                <p className="text-2 small" style={{ margin: '6px 0 0' }}>{p.description}</p>
              </div>
              <div className="row row-wrap" style={{ gap: 5 }}>
                {p.events.map((e) => <span key={e} className="chip">{e}</span>)}
              </div>
              {p.configSchema.length > 0 && isAdmin && (
                <button className="btn btn-sm" style={{ alignSelf: 'flex-start', marginTop: 'auto' }} onClick={() => setConfiguring(p)}><Settings2 size={13} /> Configure</button>
              )}
            </div>
          );
        })}
      </div>

      <Card title="Build your own plugin" className="mt">
        <p className="text-2" style={{ marginTop: 0 }}>A plugin is one JavaScript file that exports hooks. Save it to <code>server/src/plugins/custom/my-plugin.js</code>, restart the server, and enable it here.</p>
        <pre className="codeblock">{`export default {
  key: 'vip-alert',
  name: 'VIP Alert',
  description: 'Tags high-value leads and logs a system activity.',
  version: '1.0.0',
  icon: 'Crown',            // see ICONS in client/src/pages/Plugins.jsx
  color: '#eab308',
  configSchema: [{ key: 'threshold', label: 'Minimum value', type: 'number', default: 10000 }],
  hooks: {
    'lead.created': async (lead, ctx) => {
      if (Number(lead.estimated_value) < ctx.config.threshold) return;
      ctx.updateLead(lead.id, { temperature: 'hot', tags: JSON.stringify([...lead.tags, 'vip']) });
      ctx.addActivity(lead.id, { type: 'system', subject: 'Flagged as VIP' });
    },
  },
};`}</pre>
        <p className="small muted">Events: lead.created, lead.updated, lead.stage_changed, lead.assigned, lead.won, lead.lost, lead.deleted, note.created, activity.logged. <code>ctx</code> gives you <code>config</code>, <code>db</code> (all/get/run), <code>log</code>, <code>updateLead</code> and <code>addActivity</code>.</p>
      </Card>

      {configuring && <ConfigModal plugin={configuring} onClose={() => setConfiguring(null)} onSaved={() => { setConfiguring(null); reload(); }} />}
    </>
  );
}

function ConfigModal({ plugin, onClose, onSaved }) {
  const { toast } = useApp();
  const [cfg, setCfg] = useState(plugin.config);
  const save = async () => {
    await api.patch(`/plugins/${plugin.key}`, { config: cfg });
    toast('Plugin settings saved');
    onSaved();
  };
  return (
    <Modal title={`Configure ${plugin.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save</button></>}>
      <div className="stack">
        {plugin.configSchema.map((f) => (
          <Field key={f.key} label={f.label}>
            {f.type === 'boolean' ? (
              <Switch on={!!cfg[f.key]} onChange={(v) => setCfg({ ...cfg, [f.key]: v })} />
            ) : f.type === 'select' ? (
              <select value={cfg[f.key] ?? ''} onChange={(e) => setCfg({ ...cfg, [f.key]: e.target.value })}>
                {f.options.map((o) => <option key={o}>{o}</option>)}
              </select>
            ) : (
              <input type={f.type === 'password' ? 'password' : f.type === 'number' ? 'number' : 'text'} value={cfg[f.key] ?? ''} onChange={(e) => setCfg({ ...cfg, [f.key]: e.target.value })} />
            )}
          </Field>
        ))}
      </div>
    </Modal>
  );
}
