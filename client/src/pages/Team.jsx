import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, Pencil } from 'lucide-react';
import { useApp } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { num, date } from '../lib/format.js';
import { Card, Avatar, Badge, Modal, Field } from '../components/ui.jsx';

const ROLE_COLORS = { admin: '#f97316', manager: '#0ea5e9', agent: '#14b8a6' };

export default function Team() {
  const { users, user, refreshMeta } = useApp();
  const [editing, setEditing] = useState(null);
  const isAdmin = user.role === 'admin';

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Team</h1>
          <p>Who inputs leads, who works them, and how they're doing.</p>
        </div>
        {isAdmin && <button className="btn btn-primary" onClick={() => setEditing({})}><UserPlus size={16} /> Add teammate</button>}
      </div>
      <div className="grid g-3">
        {users.map((u) => (
          <div key={u.id} className="card card-pad" style={{ opacity: u.active ? 1 : 0.55 }}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <Avatar name={u.name} color={u.color} size={46} />
              <div className="grow">
                <div className="row between">
                  <h3 style={{ fontSize: 15 }}>{u.name}</h3>
                  {isAdmin && <button className="btn btn-ghost btn-sm btn-icon" onClick={() => setEditing(u)}><Pencil size={14} /></button>}
                </div>
                <div className="small muted">{u.email}{u.phone ? ` · ${u.phone}` : ''}</div>
                <div className="row" style={{ marginTop: 6, gap: 6 }}>
                  <Badge color={ROLE_COLORS[u.role]}>{u.role}</Badge>
                  {!u.active && <Badge color="#94a3b8">inactive</Badge>}
                </div>
              </div>
            </div>
            <div className="grid g-3" style={{ marginTop: 16, gap: 8 }}>
              {[['Assigned', u.assigned, `/leads?assigned_to=${u.id}`], ['Won', u.won, `/leads?assigned_to=${u.id}&stage=won`], ['Input', u.created, `/leads?created_by=${u.id}`]].map(([l, v, to]) => (
                <Link key={l} to={to} className="econ-item" style={{ textAlign: 'center', color: 'var(--text)' }}>
                  <div className="l">{l}</div><div className="v">{num(v)}</div>
                </Link>
              ))}
            </div>
            <div className="small muted" style={{ marginTop: 10 }}>Joined {date(u.created_at)}</div>
          </div>
        ))}
      </div>
      {editing && <UserForm u={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refreshMeta(); }} />}
    </>
  );
}

function UserForm({ u, onClose, onSaved }) {
  const { toast } = useApp();
  const [f, setF] = useState({ name: '', email: '', phone: '', role: 'agent', password: '', active: 1, ...u });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    try {
      const body = { name: f.name, email: f.email, phone: f.phone, role: f.role, active: Number(f.active) };
      if (f.password) body.password = f.password;
      u.id ? await api.patch(`/users/${u.id}`, body) : await api.post('/users', body);
      toast('Saved');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Modal title={u.id ? 'Edit teammate' : 'Add teammate'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <Field label="Name"><input value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone"><input value={f.phone || ''} onChange={set('phone')} /></Field>
        <Field label="Role">
          <select value={f.role} onChange={set('role')}>
            <option value="agent">Agent - works assigned leads</option>
            <option value="manager">Manager - campaigns & integrations</option>
            <option value="admin">Admin - everything</option>
          </select>
        </Field>
        <Field label={u.id ? 'New password (optional)' : 'Password'} hint="At least 8 characters"><input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
        {u.id && <Field label="Status"><select value={f.active} onChange={set('active')}><option value={1}>Active</option><option value={0}>Inactive</option></select></Field>}
      </div>
    </Modal>
  );
}
