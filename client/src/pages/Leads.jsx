import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Upload, Phone, ChevronUp, ChevronDown, Users, X, Filter } from 'lucide-react';
import { useApi, useApp, useDebounced } from '../lib/hooks.js';
import { api, qs } from '../lib/api.js';
import { money, ago, fullName, telHref, num } from '../lib/format.js';
import { Card, StageBadge, ChannelTag, UserTag, TempBadge, Spinner, Empty, Modal, Field } from '../components/ui.jsx';

const FILTER_KEYS = ['q', 'stage', 'channel_id', 'campaign_id', 'assigned_to', 'temperature', 'uncontacted', 'follow_up_due', 'tag'];

export default function Leads() {
  const { stages, channels, users, campaigns } = useApp();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [importing, setImporting] = useState(false);
  const nav = useNavigate();
  const debounced = useDebounced(search, 300);

  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, k === 'q' ? debounced : params.get(k) || '']));
  const sort = params.get('sort') || 'created_at';
  const order = params.get('order') || 'desc';
  const page = Number(params.get('page') || 1);
  const query = qs({ ...filters, sort, order, page, limit: 25 });
  const { data, loading, reload } = useApi(`/leads${query}`);

  const setParam = (k, v) => {
    const p = new URLSearchParams(params);
    if (v === '' || v == null) p.delete(k); else p.set(k, v);
    if (k !== 'page') p.delete('page');
    setParams(p, { replace: true });
  };
  const toggleSort = (k) => {
    const p = new URLSearchParams(params);
    p.set('sort', k);
    p.set('order', sort === k && order === 'desc' ? 'asc' : 'desc');
    setParams(p, { replace: true });
  };
  const activeFilters = FILTER_KEYS.filter((k) => k !== 'q' && params.get(k));

  const Th = ({ k, children, right }) => (
    <th className={`sortable ${right ? 'right' : ''}`} onClick={() => toggleSort(k)}>
      {children} {sort === k && (order === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
    </th>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Leads</h1>
          <p>{data ? `${num(data.total)} leads` : 'Loading…'} · every lead with its source, owner and cost.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setImporting(true)}><Upload size={16} /> Import CSV</button>
          <button className="btn" onClick={() => api.download(`/leads/export.csv${qs(filters)}`, 'leads.csv')}><Download size={16} /> Export</button>
        </div>
      </div>

      <Card pad={false}>
        <div className="card-body row row-wrap" style={{ gap: 8, borderBottom: '1px solid var(--border)' }}>
          <input style={{ maxWidth: 260 }} placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setParam('q', e.target.value); }} />
          <select style={{ width: 140 }} value={filters.stage} onChange={(e) => setParam('stage', e.target.value)}>
            <option value="">All stages</option>
            {stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <select style={{ width: 160 }} value={filters.channel_id} onChange={(e) => setParam('channel_id', e.target.value)}>
            <option value="">All channels</option>
            {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select style={{ width: 180 }} value={filters.campaign_id} onChange={(e) => setParam('campaign_id', e.target.value)}>
            <option value="">All campaigns</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select style={{ width: 160 }} value={filters.assigned_to} onChange={(e) => setParam('assigned_to', e.target.value)}>
            <option value="">Anyone</option>
            <option value="me">Assigned to me</option>
            <option value="none">Unassigned</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <select style={{ width: 120 }} value={filters.temperature} onChange={(e) => setParam('temperature', e.target.value)}>
            <option value="">Any temp</option>
            <option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option>
          </select>
          <button className={`btn btn-sm ${filters.uncontacted ? 'btn-pink' : ''}`} onClick={() => setParam('uncontacted', filters.uncontacted ? '' : '1')}>Never contacted</button>
          <button className={`btn btn-sm ${filters.follow_up_due ? 'btn-sky' : ''}`} onClick={() => setParam('follow_up_due', filters.follow_up_due ? '' : '1')}>Follow-up due</button>
          {activeFilters.length > 0 && (
            <button className="btn btn-sm btn-ghost" onClick={() => { setSearch(''); setParams({}, { replace: true }); }}><X size={14} /> Clear</button>
          )}
        </div>

        {loading && !data ? <Spinner /> : data?.data.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <Th k="name">Lead</Th>
                  <th>Phone</th>
                  <Th k="stage">Stage</Th>
                  <th>Source</th>
                  <th>Assigned to</th>
                  <th>Input by</th>
                  <Th k="cost" right>Cost</Th>
                  <Th k="estimated_value" right>Value</Th>
                  <Th k="score" right>Score</Th>
                  <Th k="created_at">Created</Th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((l) => (
                  <tr key={l.id} className="clickable" onClick={() => nav(`/leads/${l.id}`)}>
                    <td style={{ minWidth: 190 }}>
                      <div className="bold">{fullName(l)}</div>
                      <div className="small muted">{[l.company, l.city].filter(Boolean).join(' · ') || l.email || '—'}</div>
                    </td>
                    <td className="nowrap">
                      {l.phone ? (
                        <a href={telHref(l.phone)} onClick={(e) => e.stopPropagation()} className="row" style={{ gap: 6 }}>
                          <span className="kpi-icon" style={{ width: 24, height: 24, background: '#22c55e22', color: '#22c55e' }}><Phone size={12} /></span>
                          {l.phone}
                        </a>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td><div className="row" style={{ gap: 6 }}><StageBadge stage={l.stage} /><TempBadge t={l.temperature} /></div></td>
                    <td>
                      <ChannelTag name={l.channel_name} color={l.channel_color} />
                      {l.campaign_name && <div className="small muted">{l.campaign_name}</div>}
                    </td>
                    <td><UserTag name={l.assigned_to_name} color={l.assigned_to_color} /></td>
                    <td className="small text-2">{l.created_by_name || <span className="chip">{l.created_via}</span>}</td>
                    <td className="right">{money(l.cost, { cents: true })}</td>
                    <td className="right bold">{money(l.revenue || l.estimated_value)}</td>
                    <td className="right"><ScorePill v={l.score} /></td>
                    <td className="small muted nowrap">{ago(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon={activeFilters.length ? Filter : Users} title={activeFilters.length ? 'No leads match these filters' : 'No leads yet'}>
            Add one with “New Lead”, import a CSV, or connect an ad account.
          </Empty>
        )}

        {data && data.total > data.limit && (
          <div className="card-body row between" style={{ borderTop: '1px solid var(--border)' }}>
            <span className="small muted">Page {page} of {Math.ceil(data.total / data.limit)}</span>
            <div className="row">
              <button className="btn btn-sm" disabled={page <= 1} onClick={() => setParam('page', page - 1)}>Previous</button>
              <button className="btn btn-sm" disabled={page * data.limit >= data.total} onClick={() => setParam('page', page + 1)}>Next</button>
            </div>
          </div>
        )}
      </Card>

      {importing && <ImportModal onClose={() => setImporting(false)} onDone={() => { setImporting(false); reload(); }} />}
    </>
  );
}

export const ScorePill = ({ v }) => {
  const c = v >= 70 ? '#22c55e' : v >= 40 ? '#f59e0b' : '#94a3b8';
  return <span className="badge" style={{ background: c + '22', color: c, minWidth: 34, justifyContent: 'center' }}>{v ?? 0}</span>;
};

/** Minimal CSV parser (handles quotes). */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const IMPORT_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'company', 'job_title', 'street', 'city', 'state', 'zip', 'country', 'source_detail', 'utm_source', 'utm_medium', 'utm_campaign', 'estimated_value', 'acquisition_cost'];

function ImportModal({ onClose, onDone }) {
  const { channels, toast } = useApp();
  const [rows, setRows] = useState(null);
  const [channel, setChannel] = useState('');
  const [busy, setBusy] = useState(false);

  const onFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const [head, ...body] = parseCsv(await file.text());
    const keys = head.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'));
    setRows(body.map((r) => {
      const o = Object.fromEntries(keys.map((k, i) => [k, r[i]?.trim()]));
      if (!o.first_name && o.name) {
        const [first, ...rest] = o.name.split(' ');
        o.first_name = first;
        o.last_name = rest.join(' ');
      }
      return Object.fromEntries(IMPORT_FIELDS.filter((k) => o[k]).map((k) => [k, o[k]]));
    }));
  };

  async function run() {
    setBusy(true);
    try {
      const r = await api.post('/leads/bulk', rows.map((x) => ({ ...x, channel_id: channel || undefined })));
      toast(`Imported ${r.created} leads${r.errors.length ? `, ${r.errors.length} skipped` : ''}`);
      onDone();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Import leads from CSV" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!rows?.length || busy} onClick={run}>Import {rows?.length || ''} leads</button></>}>
      <div className="stack">
        <p className="text-2" style={{ margin: 0 }}>First row must be headers. Recognised columns: <code>{IMPORT_FIELDS.join(', ')}</code> (or <code>name</code>).</p>
        <input type="file" accept=".csv,text/csv" onChange={onFile} style={{ paddingTop: 7 }} />
        <Field label="Attribute all to channel (optional)">
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">— Keep from file / none —</option>
            {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        {rows && <div className="banner banner-info">{rows.length} rows ready · first: {rows[0]?.first_name} {rows[0]?.last_name}</div>}
      </div>
    </Modal>
  );
}
