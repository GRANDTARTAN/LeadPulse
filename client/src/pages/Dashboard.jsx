import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Cell,
} from 'recharts';
import { Users, DollarSign, Target, Trophy, TrendingUp, Wallet, Clock, PhoneCall, CalendarClock } from 'lucide-react';
import { useApi, useApp } from '../lib/hooks.js';
import { money, num, pct, duration, ago, fullName, telHref, dateTime } from '../lib/format.js';
import { Card, Kpi, Spinner, Tabs, Avatar, Empty, StageBadge, Bar as Meter } from '../components/ui.jsx';
import { ACTIVITY_META } from './LeadDetail.jsx';

export const RANGES = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: '90', label: '90D' },
  { value: '365', label: '1Y' },
];
export const rangeQuery = (days) => {
  const to = new Date();
  const from = new Date(Date.now() - (Number(days) - 1) * 864e5);
  return `from=${from.toISOString().slice(0, 10)}&to=${to.toISOString().slice(0, 10)}`;
};

export function Funnel({ funnel }) {
  const max = funnel[0]?.count || 1;
  return funnel.map((s, i) => (
    <div key={s.key} className="funnel-row">
      <span className="small bold text-2">{s.label}</span>
      <div><div className="funnel-bar" style={{ width: `${Math.max(6, (s.count / max) * 100)}%`, background: s.color }}>{num(s.count)}</div></div>
      <span className="small muted right">{i === 0 ? '100%' : pct((s.count / max) * 100, 0)}</span>
    </div>
  ));
}

export default function Dashboard() {
  const { user } = useApp();
  const [days, setDays] = useState('30');
  const { data } = useApi(`/analytics/overview?${rangeQuery(days)}`);
  const { data: feed } = useApi('/analytics/activity?limit=12');
  const { data: due } = useApi('/leads?assigned_to=me&follow_up_due=1&sort=next_follow_up_at&order=asc&limit=8');

  const series = useMemo(() => {
    if (!data) return [];
    // Aggregate to weeks for long ranges
    if (data.series.length <= 45) return data.series.map((d) => ({ ...d, label: d.date.slice(5) }));
    const out = [];
    data.series.forEach((d, i) => {
      if (i % 7 === 0) out.push({ label: d.date.slice(5), leads: 0, spend: 0, won: 0 });
      const w = out[out.length - 1];
      w.leads += d.leads; w.spend += d.spend; w.won += d.won;
    });
    return out.map((w) => ({ ...w, spend: Math.round(w.spend) }));
  }, [data]);

  if (!data) return <Spinner />;
  const k = data.kpis;
  const paid = data.by_channel.filter((c) => c.cost > 0 && c.leads > 0).sort((a, b) => a.cpl - b.cpl);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, {user.name.split(' ')[0]} 👋</h1>
          <p>Here's how your leads are performing.</p>
        </div>
        <Tabs value={days} onChange={setDays} options={RANGES} />
      </div>

      <div className="grid g-6">
        <Kpi label="New leads" value={num(k.leads)} sub={`${pct(k.contact_rate, 0)} contacted`} icon={Users} color="#0d9488" />
        <Kpi label="Total cost" value={money(k.cost, { compact: true })} sub={`${money(k.spend, { compact: true })} ad spend`} icon={Wallet} color="#e11d48" />
        <Kpi label="Cost per lead" value={money(k.cpl, { cents: true })} sub={`${money(k.cpc, { cents: true })} per click`} icon={Target} color="#f59e0b" />
        <Kpi label="Deals won" value={num(k.won)} sub={`${pct(k.conversion_rate)} conversion`} icon={Trophy} color="#22c55e" />
        <Kpi label="Revenue" value={money(k.revenue, { compact: true })} sub={`${money(k.pipeline, { compact: true })} open pipeline`} icon={DollarSign} color="#14b8a6" />
        <Kpi label="ROI" value={pct(k.roi, 0)} sub={`${k.roas ?? '—'}x ROAS · ${money(k.cpa)} CPA`} icon={TrendingUp} color="#f97316" />
      </div>

      <div className="grid g-3 mt">
        <Card title="Leads & spend" className="span-2" action={<span className="small muted">{data.range.from} → {data.range.to}</span>}>
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={series}>
              <defs>
                <linearGradient id="gLeads" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2dd4bf" /><stop offset="1" stopColor="#0d9488" stopOpacity={0.7} /></linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#eef0f6" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8a93ad' }} tickLine={false} axisLine={false} minTickGap={16} />
              <YAxis yAxisId="l" tick={{ fontSize: 11, fill: '#8a93ad' }} tickLine={false} axisLine={false} allowDecimals={false} width={30} />
              <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 11, fill: '#8a93ad' }} tickLine={false} axisLine={false} tickFormatter={(v) => money(v, { compact: true })} width={56} />
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e6e8f0' }} formatter={(v, n) => (n === 'Spend' ? money(v) : v)} />
              <Bar yAxisId="l" dataKey="leads" name="Leads" fill="url(#gLeads)" radius={[6, 6, 0, 0]} maxBarSize={26} />
              <Bar yAxisId="l" dataKey="won" name="Won" fill="#22c55e" radius={[6, 6, 0, 0]} maxBarSize={26} />
              <Line yAxisId="r" dataKey="spend" name="Spend" stroke="#e11d48" strokeWidth={2.5} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Lead funnel">
          <Funnel funnel={data.funnel} />
          <div className="row between small mt" style={{ marginTop: 14 }}>
            <span className="muted"><Clock size={13} style={{ verticalAlign: -2 }} /> Avg. time to first contact</span>
            <b>{duration(k.avg_minutes_to_first_contact)}</b>
          </div>
        </Card>
      </div>

      <div className="grid g-3 mt">
        <Card title="Cost per lead by channel" action={<Link to="/analytics" className="small">Full report →</Link>}>
          {paid.length ? (
            <ResponsiveContainer width="100%" height={Math.max(160, paid.length * 36)}>
              <BarChart data={paid} layout="vertical" margin={{ left: 0, right: 16 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12, fill: '#4b5470' }} tickLine={false} axisLine={false} />
                <Tooltip formatter={(v) => money(v, { cents: true })} contentStyle={{ borderRadius: 12 }} />
                <Bar dataKey="cpl" name="CPL" radius={[0, 6, 6, 0]} barSize={18} label={{ position: 'right', fontSize: 11, formatter: (v) => money(v) }}>
                  {paid.map((c) => <Cell key={c.name} fill={c.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Empty title="No cost data yet">Connect an ad account or add campaign spend.</Empty>}
        </Card>

        <Card title="Top reps">
          {data.by_rep.length ? (
            <div className="stack">
              {data.by_rep.slice(0, 6).map((r) => (
                <div key={r.id} className="row">
                  <Avatar name={r.name} color={r.color} size={32} />
                  <div className="grow">
                    <div className="row between"><b>{r.name}</b><b>{money(r.revenue, { compact: true })}</b></div>
                    <div className="row between small muted"><span>{r.won}/{r.leads} won · {pct(r.win_rate, 0)}</span><span>{duration(r.avg_minutes_to_first_contact)} to contact</span></div>
                    <Meter value={r.revenue} max={data.by_rep[0].revenue} color={r.color} />
                  </div>
                </div>
              ))}
            </div>
          ) : <Empty title="No assigned leads in range" />}
        </Card>

        <Card title="My follow-ups" action={<Link className="small" to="/leads?assigned_to=me&follow_up_due=1">View all →</Link>}>
          {due?.data?.length ? (
            <div className="stack" style={{ gap: 10 }}>
              {due.data.map((l) => (
                <div key={l.id} className="row">
                  <span className="kpi-icon" style={{ background: '#f59e0b22', color: '#f59e0b' }}><CalendarClock size={15} /></span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <Link to={`/leads/${l.id}`} className="bold">{fullName(l)}</Link>
                    <div className="small muted">{dateTime(l.next_follow_up_at)}</div>
                  </div>
                  <StageBadge stage={l.stage} />
                  {l.phone && <a className="btn btn-sm btn-green" href={telHref(l.phone)}><PhoneCall size={13} /></a>}
                </div>
              ))}
            </div>
          ) : <Empty icon={CalendarClock} title="You're all caught up" />}
        </Card>
      </div>

      <Card title="Recent activity" className="mt">
        {feed?.length ? (
          <div className="grid g-2" style={{ gap: '8px 28px' }}>
            {feed.map((a) => {
              const m = ACTIVITY_META[a.type] || ACTIVITY_META.system;
              return (
                <div key={a.id} className="row">
                  <span className="kpi-icon" style={{ background: m.color + '1f', color: m.color }}><m.icon size={14} /></span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="nowrap" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <Link to={`/leads/${a.lead_id}`} className="bold">{a.first_name} {a.last_name}</Link> <span className="text-2">· {a.subject || m.label}</span>
                    </div>
                    <div className="small muted">{a.user_name || 'System'} · {ago(a.created_at)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : <Empty title="No activity yet" />}
      </Card>
    </>
  );
}
