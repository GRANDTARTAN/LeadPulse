import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone } from 'lucide-react';
import { useApi, useApp } from '../lib/hooks.js';
import { api, qs } from '../lib/api.js';
import { money, fullName, ago, telHref } from '../lib/format.js';
import { Spinner, Avatar, TempBadge } from '../components/ui.jsx';

export default function Pipeline() {
  const { stages, users, toast } = useApp();
  const [owner, setOwner] = useState('');
  const { data, setData } = useApi(`/leads${qs({ limit: 500, sort: 'updated_at', assigned_to: owner })}`);
  const [over, setOver] = useState(null);
  const [dragId, setDragId] = useState(null);

  if (!data) return <Spinner />;

  const move = async (id, stage) => {
    const lead = data.data.find((l) => l.id === id);
    if (!lead || lead.stage === stage) return;
    let revenue;
    if (stage === 'won') {
      const v = window.prompt('Closed revenue for this deal?', lead.estimated_value || 0);
      if (v === null) return;
      revenue = Number(v) || 0;
    }
    setData({ ...data, data: data.data.map((l) => (l.id === id ? { ...l, stage, ...(revenue != null ? { revenue } : {}) } : l)) });
    try {
      await api.patch(`/leads/${id}`, { stage, ...(revenue != null ? { revenue } : {}) });
      toast(`${fullName(lead)} → ${stages.find((s) => s.key === stage).label}`);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pipeline</h1>
          <p>Drag leads between stages. Every move is recorded in the lead's lifecycle.</p>
        </div>
        <select style={{ width: 200 }} value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">Everyone's leads</option>
          <option value="me">My leads</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>
      <div className="board">
        {stages.map((s) => {
          const items = data.data.filter((l) => l.stage === s.key);
          const total = items.reduce((a, l) => a + (s.key === 'won' ? l.revenue || 0 : l.estimated_value || 0), 0);
          return (
            <div
              key={s.key}
              className={`col ${over === s.key ? 'over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(s.key); }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); move(Number(e.dataTransfer.getData('id')), s.key); }}
            >
              <div className="col-head" style={{ borderTopColor: s.color }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className="dot" style={{ background: s.color }} />
                  <b>{s.label}</b>
                  <span className="badge col-count">{items.length}</span>
                </div>
                <span className="small bold text-2">{money(total, { compact: true })}</span>
              </div>
              <div className="col-body">
                {items.map((l) => (
                  <div
                    key={l.id}
                    className={`kcard ${dragId === l.id ? 'dragging' : ''}`}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData('id', l.id); setDragId(l.id); }}
                    onDragEnd={() => setDragId(null)}
                  >
                    <div className="row between" style={{ alignItems: 'flex-start' }}>
                      <Link to={`/leads/${l.id}`} className="bold" style={{ color: 'var(--text)' }}>{fullName(l)}</Link>
                      {l.phone && <a href={telHref(l.phone)} title={`Call ${l.phone}`} style={{ color: '#16a34a' }}><Phone size={14} /></a>}
                    </div>
                    {l.company && <div className="small muted">{l.company}</div>}
                    <div className="row between" style={{ marginTop: 8 }}>
                      <span className="row small" style={{ gap: 5 }}>
                        <span className="dot" style={{ background: l.channel_color || '#cbd5e1' }} />
                        <span className="text-2">{l.channel_name || 'Unattributed'}</span>
                      </span>
                      <b className="small">{money(s.key === 'won' ? l.revenue : l.estimated_value, { compact: true })}</b>
                    </div>
                    <div className="row between" style={{ marginTop: 8 }}>
                      <span className="row" style={{ gap: 6 }}>
                        {l.assigned_to_name && <Avatar name={l.assigned_to_name} color={l.assigned_to_color} size={20} />}
                        <TempBadge t={l.temperature} />
                      </span>
                      <span className="small muted">{ago(l.updated_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
