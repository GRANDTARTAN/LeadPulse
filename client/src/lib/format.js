let currency = 'USD';
export const setCurrency = (c) => { currency = c || 'USD'; };

export const money = (n, { compact = false, cents = false } = {}) => {
  if (n == null || isNaN(n)) return '—';
  return new Intl.NumberFormat(undefined, {
    style: 'currency', currency,
    notation: compact && Math.abs(n) >= 10000 ? 'compact' : 'standard',
    maximumFractionDigits: cents ? 2 : Math.abs(n) < 100 ? 2 : 0,
    minimumFractionDigits: 0,
  }).format(n);
};

export const num = (n) => (n == null ? '—' : new Intl.NumberFormat().format(n));
export const pct = (n, digits = 1) => (n == null ? '—' : `${Number(n).toFixed(digits)}%`);

/** Parse SQLite UTC "YYYY-MM-DD HH:MM:SS" or ISO strings. */
export const toDate = (s) => {
  if (!s) return null;
  if (s instanceof Date) return s;
  const iso = String(s).includes('T') ? s : String(s).replace(' ', 'T') + 'Z';
  return new Date(iso);
};

export const date = (s) => (s ? toDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
export const dateTime = (s) => (s ? toDate(s).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

export const ago = (s) => {
  if (!s) return '—';
  const diff = (Date.now() - toDate(s).getTime()) / 1000;
  const abs = Math.abs(diff);
  const fut = diff < 0;
  const [v, u] = abs < 60 ? [abs, 'second'] : abs < 3600 ? [abs / 60, 'minute'] : abs < 86400 ? [abs / 3600, 'hour'] : abs < 2592000 ? [abs / 86400, 'day'] : abs < 31536000 ? [abs / 2592000, 'month'] : [abs / 31536000, 'year'];
  return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(fut ? v : -v), u);
};

export const duration = (minutes) => {
  if (minutes == null) return '—';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)}h`;
  return `${(minutes / 1440).toFixed(1)}d`;
};

export const seconds = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '');

export const fullName = (l) => [l?.first_name, l?.last_name].filter(Boolean).join(' ');
export const initials = (name = '') => name.split(' ').map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

export const telHref = (p) => `tel:${String(p || '').replace(/[^\d+]/g, '')}`;
export const smsHref = (p) => `sms:${String(p || '').replace(/[^\d+]/g, '')}`;
export const mapHref = (l) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([l.street, l.city, l.state, l.zip, l.country].filter(Boolean).join(', '))}`;

/** Local datetime-input value <-> SQLite UTC string */
export const toInput = (s) => {
  const d = toDate(s);
  if (!d) return '';
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d - off).toISOString().slice(0, 16);
};
export const fromInput = (v) => (v ? new Date(v).toISOString().replace('T', ' ').slice(0, 19) : null);
