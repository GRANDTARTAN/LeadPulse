import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Phone, MessageSquare, Mail, Pencil, Trash2, ArrowLeft, MapPin, Globe, Pin, PinOff, Send, Sparkles,
  CalendarClock, Users, ArrowRightLeft, UserPlus, Info, PhoneCall, Flag, Clock, Zap, StickyNote, Building2, AlertCircle,
} from 'lucide-react';
import { useApi, useApp } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import {
  money, pct, ago, date, dateTime, duration, seconds, fullName, telHref, smsHref, mapHref, toDate,
} from '../lib/format.js';
import { Card, StageBadge, TempBadge, Avatar, Spinner, Modal, Field, Empty, Tabs, Badge, UserTag, ChannelTag } from '../components/ui.jsx';
import LeadForm from '../components/LeadForm.jsx';
import { ScorePill } from './Leads.jsx';

export const ACTIVITY_META = {
  created: { icon: Sparkles, color: '#0d9488', label: 'Lead created' },
  call: { icon: Phone, color: '#22c55e', label: 'Call' },
  sms: { icon: MessageSquare, color: '#0ea5e9', label: 'Text message' },
  email: { icon: Mail, color: '#f59e0b', label: 'Email' },
  meeting: { icon: Users, color: '#f97316', label: 'Meeting' },
  stage_change: { icon: ArrowRightLeft, color: '#e11d48', label: 'Stage change' },
  assignment: { icon: UserPlus, color: '#14b8a6', label: 'Assignment' },
  note: { icon: StickyNote, color: '#eab308', label: 'Note' },
  system: { icon: Info, color: '#94a3b8', label: 'System' },
};

const OUTCOMES = {
  call: ['connected', 'voicemail', 'no_answer', 'busy', 'wrong_number'],
  sms: ['sent', 'replied'],
  email: ['sent', 'replied', 'bounced'],
  meeting: ['held', 'no_show', 'rescheduled'],
};

export default function LeadDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { stages, users, toast } = useApp();
  const { data: lead, reload, loading } = useApi(`/leads/${id}`);
  const [editing, setEditing] = useState(false);
  const [logging, setLogging] = useState(null);
  const [tab, setTab] = useState('timeline');
  const [lostOpen, setLostOpen] = useState(false);

  if (loading && !lead) return <Spinner />;
  if (!lead) return <Empty title="Lead not found" />;

  const patch = async (body, msg) => {
    try {
      await api.patch(`/leads/${lead.id}`, body);
      msg && toast(msg);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const setStage = (s) => {
    if (s === lead.stage) return;
    if (s === 'lost') return setLostOpen(true);
    if (s === 'won') {
      const v = window.prompt('Closed revenue for this deal?', lead.revenue || lead.estimated_value || 0);
      if (v === null) return;
      return patch({ stage: 'won', revenue: Number(v) || 0 }, '🎉 Deal won!');
    }
    patch({ stage: s }, `Moved to ${stages.find((x) => x.key === s)?.label}`);
  };

  const startContact = (type) => {
    if (type === 'call') window.location.href = telHref(lead.phone);
    if (type === 'sms') window.location.href = smsHref(lead.phone);
    if (type === 'email') window.location.href = `mailto:${lead.email}`;
    setLogging(type);
  };

  const stageIdx = stages.findIndex((s) => s.key === lead.stage);
  const name = fullName(lead);

  return (
    <>
      <Link to="/leads" className="row small" style={{ gap: 6, marginBottom: 14, color: 'var(--text-2)' }}><ArrowLeft size={15} /> All leads</Link>

      <div className="card">
        <div className="lead-hero">
          <div className="row between row-wrap" style={{ gap: 18 }}>
            <div className="row" style={{ gap: 16 }}>
              <Avatar name={name} color={lead.channel_color || '#0d9488'} size={58} />
              <div>
                <div className="lead-name">{name}</div>
                <div className="text-2 row row-wrap" style={{ gap: 8, marginTop: 2 }}>
                  {(lead.job_title || lead.company) && <span className="row" style={{ gap: 5 }}><Building2 size={14} />{[lead.job_title, lead.company].filter(Boolean).join(' at ')}</span>}
                  <span className="muted">· Lead #{lead.id} · created {ago(lead.created_at)}</span>
                </div>
                <div className="row row-wrap" style={{ gap: 6, marginTop: 8 }}>
                  <StageBadge stage={lead.stage} />
                  <TempBadge t={lead.temperature} />
                  <span className="small muted">Score</span> <ScorePill v={lead.score} />
                  {lead.tags.map((t) => <span key={t} className="chip">#{t}</span>)}
                </div>
              </div>
            </div>
            <div className="contact-actions">
              <button className="btn btn-green btn-lg" disabled={!lead.phone} onClick={() => startContact('call')}><Phone size={18} /> Call</button>
              <button className="btn btn-sky btn-lg" disabled={!lead.phone} onClick={() => startContact('sms')}><MessageSquare size={18} /> Text</button>
              <button className="btn btn-pink btn-lg" disabled={!lead.email} onClick={() => startContact('email')}><Mail size={18} /> Email</button>
              <button className="btn btn-lg" onClick={() => setLogging('meeting')}><CalendarClock size={18} /> Log</button>
              <button className="btn btn-lg btn-icon" style={{ width: 44 }} onClick={() => setEditing(true)} title="Edit"><Pencil size={17} /></button>
              <button
                className="btn btn-lg btn-icon btn-danger" style={{ width: 44 }} title="Delete"
                onClick={async () => {
                  if (!window.confirm(`Delete ${name}? It will be removed from lists and reports.`)) return;
                  await api.del(`/leads/${lead.id}`);
                  toast('Lead deleted');
                  nav('/leads');
                }}
              ><Trash2 size={17} /></button>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="stepper">
            {stages.map((s, i) => {
              const isCur = s.key === lead.stage;
              const done = lead.stage !== 'lost' && i < stageIdx && s.key !== 'lost';
              return (
                <button key={s.key} className={`step ${isCur ? 'current' : ''} ${done ? 'done' : ''}`} style={isCur || done ? { background: s.color } : undefined} onClick={() => setStage(s.key)}>
                  {s.label}
                </button>
              );
            })}
          </div>
          {lead.stage === 'lost' && lead.lost_reason && <div className="small muted" style={{ marginTop: 8 }}>Lost reason: <b>{lead.lost_reason}</b></div>}
        </div>
      </div>

      <div className="grid g-3 mt" style={{ alignItems: 'start' }}>
        <div className="span-2 stack" style={{ gap: 18 }}>
          <NoteComposer leadId={lead.id} onSaved={reload} />
          <Card
            title={<Tabs value={tab} onChange={setTab} options={[{ value: 'timeline', label: `Activity (${lead.activities.length})` }, { value: 'notes', label: `Notes (${lead.notes.length})` }, { value: 'lifecycle', label: 'Lifecycle' }]} />}
            action={<button className="btn btn-sm" onClick={() => setLogging('call')}><PhoneCall size={14} /> Log activity</button>}
          >
            {tab === 'timeline' && <Timeline items={lead.activities} />}
            {tab === 'notes' && <Notes lead={lead} reload={reload} />}
            {tab === 'lifecycle' && <Lifecycle history={lead.stage_history} />}
          </Card>
        </div>

        <div className="stack" style={{ gap: 18 }}>
          <FirstContact lead={lead} onLog={() => setLogging('call')} />
          <Card title="Contact">
            <dl className="info-list">
              <dt>Phone</dt><dd>{lead.phone ? <a href={telHref(lead.phone)}>{lead.phone}</a> : '—'}</dd>
              {lead.alt_phone && (<><dt>Alt. phone</dt><dd><a href={telHref(lead.alt_phone)}>{lead.alt_phone}</a></dd></>)}
              <dt>Email</dt><dd>{lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : '—'}</dd>
              <dt>Address</dt>
              <dd>
                {lead.street || lead.city ? (
                  <a href={mapHref(lead)} target="_blank" rel="noreferrer" className="row" style={{ alignItems: 'flex-start', gap: 6 }}>
                    <MapPin size={14} style={{ marginTop: 3, flexShrink: 0 }} />
                    <span>{lead.street}{lead.street && <br />}{[lead.city, lead.state].filter(Boolean).join(', ')} {lead.zip}{lead.country && ` · ${lead.country}`}</span>
                  </a>
                ) : '—'}
              </dd>
              {lead.website && (<><dt>Website</dt><dd><a href={lead.website} target="_blank" rel="noreferrer"><Globe size={13} /> {lead.website}</a></dd></>)}
              <dt>Follow-up</dt><dd>{lead.next_follow_up_at ? <span className={toDate(lead.next_follow_up_at) < new Date() ? 'neg' : ''}>{dateTime(lead.next_follow_up_at)}</span> : '—'}</dd>
            </dl>
          </Card>

          <Economics lead={lead} />

          <Card title="Source & ownership">
            <dl className="info-list">
              <dt>Channel</dt><dd><ChannelTag name={lead.channel_name} color={lead.channel_color} /></dd>
              <dt>Campaign</dt><dd>{lead.campaign_name || '—'}</dd>
              <dt>Source detail</dt><dd>{lead.source_detail || '—'}</dd>
              <dt>Created via</dt><dd><span className="chip">{lead.created_via}</span></dd>
              <dt>Input by</dt><dd><UserTag name={lead.created_by_name} fallback="Automated" /></dd>
              <dt>Created</dt><dd>{dateTime(lead.created_at)}</dd>
              <dt>Assigned to</dt>
              <dd>
                <select value={lead.assigned_to || ''} onChange={(e) => patch({ assigned_to: e.target.value || null }, 'Lead reassigned')} style={{ height: 32 }}>
                  <option value="">Unassigned</option>
                  {users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
                {lead.assigned_at && <div className="small muted" style={{ marginTop: 4 }}>since {dateTime(lead.assigned_at)}</div>}
              </dd>
              {(lead.utm_source || lead.utm_campaign) && (
                <>
                  <dt>UTM</dt>
                  <dd className="small">
                    {['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].filter((k) => lead[k]).map((k) => <div key={k}><span className="muted">{k.slice(4)}:</span> {lead[k]}</div>)}
                  </dd>
                </>
              )}
              {lead.landing_page && (<><dt>Landing page</dt><dd className="small"><a href={lead.landing_page} target="_blank" rel="noreferrer">{lead.landing_page}</a></dd></>)}
            </dl>
          </Card>
        </div>
      </div>

      {editing && <LeadForm lead={lead} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
      {logging && <LogActivity lead={lead} type={logging} onClose={() => setLogging(null)} onSaved={() => { setLogging(null); reload(); }} />}
      {lostOpen && <LostModal onClose={() => setLostOpen(false)} onSave={(reason) => { setLostOpen(false); patch({ stage: 'lost', lost_reason: reason }, 'Marked as lost'); }} />}
    </>
  );
}

function FirstContact({ lead, onLog }) {
  if (!lead.first_contact_at) {
    const waited = (Date.now() - toDate(lead.created_at)) / 60000;
    return (
      <div className="card card-pad alert-warn">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <span className="kpi-icon" style={{ background: '#ef444422', color: '#ef4444' }}><AlertCircle size={16} /></span>
          <div className="grow">
            <h3>Not contacted yet</h3>
            <div className="small text-2">Waiting <b>{duration(waited)}</b> since the lead came in. Speed to lead wins deals.</div>
            <button className="btn btn-sm btn-green" style={{ marginTop: 10 }} onClick={onLog}><PhoneCall size={13} /> Log first contact</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="card card-pad alert-ok">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span className="kpi-icon" style={{ background: '#22c55e22', color: '#22c55e' }}><Zap size={16} /></span>
        <div className="grow">
          <h3>First contact</h3>
          <div className="small text-2" style={{ marginTop: 2 }}>
            {dateTime(lead.first_contact_at)} by <b>{lead.first_contact_by_name || '—'}</b> via <b>{lead.first_contact_method}</b>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <Badge color="#16a34a"><Clock size={12} /> {duration(lead.minutes_to_first_contact)} speed to lead</Badge>
            {lead.last_contact_at && <span className="small muted">Last: {ago(lead.last_contact_at)}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Economics({ lead }) {
  const c = lead.campaign;
  return (
    <Card title="Lead economics">
      <div className="econ">
        <div className="econ-item"><div className="l">Cost to acquire</div><div className="v" style={{ color: '#e11d48' }}>{money(lead.cost, { cents: true })}</div></div>
        <div className="econ-item"><div className="l">Est. value</div><div className="v">{money(lead.estimated_value)}</div></div>
        <div className="econ-item"><div className="l">Revenue</div><div className="v" style={{ color: '#0d9488' }}>{money(lead.revenue)}</div></div>
        <div className="econ-item"><div className="l">ROI</div><div className={`v ${lead.roi == null ? '' : lead.roi >= 0 ? 'pos' : 'neg'}`}>{lead.roi == null ? '—' : pct(lead.roi, 0)}</div></div>
      </div>
      <div className="small muted" style={{ marginTop: 12 }}>
        <Info size={12} style={{ verticalAlign: -2 }} />{' '}
        {lead.acquisition_cost != null
          ? 'Cost set manually on this lead.'
          : c
            ? <>Allocated from <b>{c.name}</b>: {money(c.spend)} spend ÷ {c.lead_count} leads.</>
            : 'No campaign or cost set - attach a campaign or set an acquisition cost to track ROI.'}
        {' '}Profit: <b className={lead.profit >= 0 ? 'pos' : 'neg'}>{money(lead.profit)}</b>
      </div>
    </Card>
  );
}

function NoteComposer({ leadId, onSaved }) {
  const { toast } = useApp();
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const save = async () => {
    if (!body.trim()) return;
    try {
      await api.post(`/leads/${leadId}/notes`, { body, pinned });
      setBody('');
      setPinned(false);
      toast('Note added');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <div className="card card-pad note-composer">
      <textarea
        placeholder="Write a note… (⌘/Ctrl + Enter to save)"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && save()}
        style={{ minHeight: 70, background: 'transparent' }}
      />
      <div className="row between" style={{ marginTop: 10 }}>
        <label className="row small text-2" style={{ gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Pin to top
        </label>
        <button className="btn btn-primary btn-sm" disabled={!body.trim()} onClick={save}><Send size={14} /> Add note</button>
      </div>
    </div>
  );
}

function Notes({ lead, reload }) {
  if (!lead.notes.length) return <Empty icon={StickyNote} title="No notes yet" />;
  return (
    <div className="stack">
      {lead.notes.map((n) => (
        <div key={n.id} className={`note ${n.pinned ? 'pinned' : ''}`}>
          <div className="row between" style={{ marginBottom: 6 }}>
            <div className="row small" style={{ gap: 7 }}>
              <Avatar name={n.user_name} color={n.user_color} size={22} />
              <b>{n.user_name}</b><span className="muted">{ago(n.created_at)}</span>
              {!!n.pinned && <Badge color="#d97706"><Pin size={11} /> Pinned</Badge>}
            </div>
            <div className="row" style={{ gap: 2 }}>
              <button className="btn btn-ghost btn-sm btn-icon" title={n.pinned ? 'Unpin' : 'Pin'} onClick={() => api.patch(`/leads/${lead.id}/notes/${n.id}`, { pinned: !n.pinned }).then(reload)}>{n.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
              <button className="btn btn-ghost btn-sm btn-icon" title="Delete" onClick={() => window.confirm('Delete this note?') && api.del(`/leads/${lead.id}/notes/${n.id}`).then(reload)}><Trash2 size={14} /></button>
            </div>
          </div>
          <div className="note-body">{n.body}</div>
        </div>
      ))}
    </div>
  );
}

function Timeline({ items }) {
  if (!items.length) return <Empty title="No activity yet" />;
  return (
    <div className="timeline">
      {items.map((a) => {
        const m = ACTIVITY_META[a.type] || ACTIVITY_META.system;
        return (
          <div key={a.id} className="tl-item">
            <span className="tl-icon" style={{ background: m.color }}><m.icon size={12} /></span>
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div>
                <div className="tl-title">
                  {a.subject || m.label}
                  {a.outcome && <> <Badge color={a.outcome === 'connected' || a.outcome === 'replied' || a.outcome === 'held' ? '#16a34a' : '#64748b'}>{a.outcome.replace('_', ' ')}</Badge></>}
                  {a.duration_sec ? <span className="small muted"> · {seconds(a.duration_sec)}</span> : null}
                </div>
                {a.body && <div className="text-2" style={{ whiteSpace: 'pre-wrap', marginTop: 2 }}>{a.body}</div>}
                <div className="tl-meta">{m.label}{a.direction && ['call', 'sms', 'email'].includes(a.type) ? ` · ${a.direction}` : ''} · {a.user_name || 'System'}</div>
              </div>
              <span className="small muted nowrap" title={dateTime(a.created_at)}>{ago(a.created_at)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Lifecycle({ history }) {
  const { stages } = useApp();
  return (
    <div className="timeline">
      {history.map((h, i) => {
        const s = stages.find((x) => x.key === h.to_stage) || {};
        const next = history[i + 1];
        const mins = ((next ? toDate(next.created_at) : new Date()) - toDate(h.created_at)) / 60000;
        return (
          <div key={h.id} className="tl-item">
            <span className="tl-icon" style={{ background: s.color }}><Flag size={11} /></span>
            <div className="row between">
              <div>
                <div className="tl-title">{s.label || h.to_stage}</div>
                <div className="tl-meta">{date(h.created_at)} · {h.user_name || 'System'}</div>
              </div>
              <Badge color={s.color || '#94a3b8'}>{next ? '' : 'current · '}{duration(mins)} in stage</Badge>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LogActivity({ lead, type: initial, onClose, onSaved }) {
  const { toast } = useApp();
  const [f, setF] = useState({ type: initial, outcome: OUTCOMES[initial]?.[0] || '', direction: 'outbound', minutes: '', subject: '', body: '' });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'type' ? { outcome: OUTCOMES[e.target.value]?.[0] || '' } : {}) }));
  const save = async () => {
    try {
      await api.post(`/leads/${lead.id}/activities`, {
        type: f.type, outcome: f.outcome, direction: f.direction, subject: f.subject || undefined, body: f.body,
        duration_sec: f.minutes ? Math.round(Number(f.minutes) * 60) : undefined,
      });
      toast('Activity logged');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Modal title={`Log ${ACTIVITY_META[f.type]?.label.toLowerCase()} with ${lead.first_name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save activity</button></>}>
      <div className="form-grid">
        <Field label="Type">
          <select value={f.type} onChange={set('type')}>
            {['call', 'sms', 'email', 'meeting'].map((t) => <option key={t} value={t}>{ACTIVITY_META[t].label}</option>)}
          </select>
        </Field>
        <Field label="Outcome">
          <select value={f.outcome} onChange={set('outcome')}>
            {(OUTCOMES[f.type] || []).map((o) => <option key={o} value={o}>{o.replace('_', ' ')}</option>)}
          </select>
        </Field>
        <Field label="Direction">
          <select value={f.direction} onChange={set('direction')}><option value="outbound">Outbound</option><option value="inbound">Inbound</option></select>
        </Field>
        {(f.type === 'call' || f.type === 'meeting') && <Field label="Duration (minutes)"><input type="number" min="0" step="0.5" value={f.minutes} onChange={set('minutes')} /></Field>}
        <Field label="Subject" full><input value={f.subject} onChange={set('subject')} placeholder={f.type === 'call' ? 'Discovery call' : ''} /></Field>
        <Field label="Notes" full><textarea value={f.body} onChange={set('body')} placeholder="What happened? Next steps?" /></Field>
      </div>
      {!lead.first_contact_at && <div className="small" style={{ marginTop: 12, color: '#16a34a' }}><Zap size={12} /> This will be recorded as the first contact.</div>}
    </Modal>
  );
}

function LostModal({ onClose, onSave }) {
  const [reason, setReason] = useState('Went with competitor');
  const opts = ['Went with competitor', 'No budget', 'Unresponsive', 'Not a fit', 'Timing', 'Other'];
  return (
    <Modal title="Mark lead as lost" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => onSave(reason)}>Mark lost</button></>}>
      <Field label="Reason">
        <select value={opts.includes(reason) ? reason : 'Other'} onChange={(e) => setReason(e.target.value === 'Other' ? '' : e.target.value)}>
          {opts.map((o) => <option key={o}>{o}</option>)}
        </select>
      </Field>
      {!opts.slice(0, -1).includes(reason) && <div style={{ marginTop: 10 }}><input placeholder="Describe the reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>}
    </Modal>
  );
}
