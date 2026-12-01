import { useEffect, useState } from 'react';
import { X, Inbox, Copy, Check } from 'lucide-react';
import { initials } from '../lib/format.js';
import { useApp } from '../lib/hooks.js';

export const Card = ({ title, action, children, className = '', pad = true, style }) => (
  <div className={`card ${className}`} style={style}>
    {(title || action) && (
      <div className="card-head">
        {typeof title === 'string' ? <h2>{title}</h2> : title}
        {action}
      </div>
    )}
    {pad ? <div className="card-body">{children}</div> : children}
  </div>
);

export const Kpi = ({ label, value, sub, icon: Icon, color = '#0d9488' }) => (
  <div className="card kpi" style={{ '--accent': color }}>
    <div className="kpi-label">
      {Icon && (
        <span className="kpi-icon" style={{ background: color + '1a', color }}>
          <Icon size={16} />
        </span>
      )}
      {label}
    </div>
    <div className="kpi-value">{value}</div>
    {sub && <div className="kpi-sub">{sub}</div>}
  </div>
);

export const Badge = ({ color = '#0d9488', children, solid = false }) => (
  <span className={`badge ${solid ? 'solid' : ''}`} style={{ '--badge': color }}>
    {children}
  </span>
);

export function StageBadge({ stage }) {
  const { stages } = useApp();
  const s = stages.find((x) => x.key === stage) || { label: stage, color: '#94a3b8' };
  return <Badge color={s.color}>{s.label}</Badge>;
}

export const TEMP_COLORS = { hot: '#ef4444', warm: '#f59e0b', cold: '#0ea5e9' };
export const TempBadge = ({ t }) => (t ? <Badge color={TEMP_COLORS[t]}>{t === 'hot' ? '🔥' : t === 'cold' ? '❄️' : '☀️'} {t}</Badge> : null);

export const ChannelTag = ({ name, color }) =>
  name ? (
    <span className="row nowrap" style={{ gap: 6 }}>
      <span className="dot" style={{ background: color }} />
      {name}
    </span>
  ) : (
    <span className="muted">—</span>
  );

export const Avatar = ({ name, color = '#0d9488', size = 28 }) => (
  <span className="avatar" title={name} style={{ width: size, height: size, background: color, fontSize: size * 0.38 }}>
    {initials(name || '?')}
  </span>
);

export const UserTag = ({ name, color, fallback = 'Unassigned' }) =>
  name ? (
    <span className="row nowrap" style={{ gap: 7 }}>
      <Avatar name={name} color={color} size={22} />
      {name}
    </span>
  ) : (
    <span className="muted">{fallback}</span>
  );

export function Modal({ title, onClose, children, footer, size }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${size === 'lg' ? 'modal-lg' : ''}`}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export const Field = ({ label, children, full, hint }) => (
  <label className={`field ${full ? 'full' : ''}`}>
    {label}
    {children}
    {hint && <span className="muted small" style={{ fontWeight: 500 }}>{hint}</span>}
  </label>
);

export const Empty = ({ icon: Icon = Inbox, title = 'Nothing here yet', children }) => (
  <div className="empty">
    <Icon size={40} />
    <div className="bold" style={{ color: 'var(--text-2)' }}>{title}</div>
    {children && <div className="small" style={{ marginTop: 4 }}>{children}</div>}
  </div>
);

export const Spinner = () => <div className="spinner" />;

export const Switch = ({ on, onChange, disabled }) => (
  <button type="button" className={`switch ${on ? 'on' : ''}`} onClick={() => !disabled && onChange(!on)} aria-pressed={on} disabled={disabled} />
);

export const Tabs = ({ value, onChange, options }) => (
  <div className="tabs">
    {options.map((o) => (
      <button key={o.value} className={`tab ${value === o.value ? 'active' : ''}`} onClick={() => onChange(o.value)}>
        {o.label}
      </button>
    ))}
  </div>
);

export function CopyField({ value }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copy">
      <code>{value}</code>
      <button
        className="btn btn-sm"
        onClick={() => {
          navigator.clipboard?.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
      >
        {done ? <Check size={14} /> : <Copy size={14} />} {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export const Bar = ({ value, max, color }) => (
  <div className="bar">
    <span style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%`, background: color }} />
  </div>
);

export const Delta = ({ value, suffix = '%' }) =>
  value == null ? <span className="muted">—</span> : <span className={value >= 0 ? 'pos bold' : 'neg bold'}>{value >= 0 ? '+' : ''}{value}{suffix}</span>;
