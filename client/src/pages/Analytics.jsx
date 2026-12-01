import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, PieChart, Pie, CartesianGrid, ReferenceLine } from 'recharts';
import { Target, Wallet, TrendingUp, MousePointerClick, Timer, Percent } from 'lucide-react';
import { useApi } from '../lib/hooks.js';
import { money, num, pct, duration } from '../lib/format.js';
import { Card, Kpi, Spinner, Tabs, Avatar, ChannelTag, Empty, Badge } from '../components/ui.jsx';
import { RANGES, rangeQuery, Funnel } from './Dashboard.jsx';

const RoiCell = ({ v }) => <span className={v == null ? 'muted' : v >= 0 ? 'pos bold' : 'neg bold'}>{pct(v, 0)}</span>;

export default function Analytics() {
  const [days, setDays] = useState('90');
  const rq = rangeQuery(days);
  const { data } = useApi(`/analytics/overview?${rq}`);
  const { data: camps } = useApi(`/analytics/campaigns?${rq}`);
  if (!data) return <Spinner />;
  const k = data.kpis;
  const roiData = data.by_channel.filter((c) => c.roi != null);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>ROI & Analytics</h1>
          <p>Cost per lead, cost per acquisition and return on every channel, campaign and rep.</p>
        </div>
        <Tabs value={days} onChange={setDays} options={RANGES} />
      </div>

      <div className="grid g-6">
        <Kpi label="Total cost" value={money(k.cost, { compact: true })} sub="Ad spend + direct lead costs" icon={Wallet} color="#e11d48" />
        <Kpi label="Cost per lead" value={money(k.cpl, { cents: true })} sub={`${num(k.leads)} leads`} icon={Target} color="#f59e0b" />
        <Kpi label="Cost per acquisition" value={money(k.cpa)} sub={`${num(k.won)} won`} icon={Target} color="#0d9488" />
        <Kpi label="ROI" value={pct(k.roi, 0)} sub={`${money(k.profit, { compact: true })} profit`} icon={TrendingUp} color="#22c55e" />
        <Kpi label="Click → lead" value={pct(k.click_to_lead)} sub={`${num(k.clicks)} clicks · ${money(k.cpc, { cents: true })} CPC`} icon={MousePointerClick} color="#0ea5e9" />
        <Kpi label="Speed to lead" value={duration(k.avg_minutes_to_first_contact)} sub={`${pct(k.contact_rate, 0)} contacted`} icon={Timer} color="#f97316" />
      </div>

      <Card title="Channel performance" className="mt" pad={false}>
        {data.by_channel.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Channel</th><th className="right">Leads</th><th className="right">Cost</th><th className="right">CPL</th><th className="right">Contact rate</th>
                  <th className="right">Won</th><th className="right">Conv.</th><th className="right">CPA</th><th className="right">Revenue</th><th className="right">ROAS</th><th className="right">ROI</th>
                </tr>
              </thead>
              <tbody>
                {data.by_channel.map((c) => (
                  <tr key={c.name}>
                    <td><Link to={c.id ? `/leads?channel_id=${c.id}` : '/leads'}><ChannelTag name={c.name} color={c.color} /></Link></td>
                    <td className="right">{num(c.leads)}</td>
                    <td className="right">{money(c.cost)}</td>
                    <td className="right bold">{money(c.cpl, { cents: true })}</td>
                    <td className="right">{pct(c.contact_rate, 0)}</td>
                    <td className="right">{num(c.won)}</td>
                    <td className="right">{pct(c.conversion_rate)}</td>
                    <td className="right">{money(c.cpa)}</td>
                    <td className="right bold">{money(c.revenue)}</td>
                    <td className="right">{c.roas != null ? `${c.roas}x` : '—'}</td>
                    <td className="right"><RoiCell v={c.roi} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title="No leads in this range" />}
      </Card>

      <div className="grid g-2 mt">
        <Card title="ROI by channel">
          {roiData.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={roiData}>
                <CartesianGrid vertical={false} stroke="#eef0f6" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#8a93ad' }} tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" height={50} />
                <YAxis tick={{ fontSize: 11, fill: '#8a93ad' }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} width={50} />
                <ReferenceLine y={0} stroke="#cbd5e1" />
                <Tooltip formatter={(v) => `${v}%`} contentStyle={{ borderRadius: 12 }} />
                <Bar dataKey="roi" name="ROI" radius={[6, 6, 0, 0]} maxBarSize={40}>
                  {roiData.map((c) => <Cell key={c.name} fill={c.roi >= 0 ? c.color : '#ef4444'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Empty title="Add costs to see ROI" />}
        </Card>
        <Card title="Lead share by channel">
          <div className="row" style={{ alignItems: 'center' }}>
            <ResponsiveContainer width="55%" height={260}>
              <PieChart>
                <Pie data={data.by_channel} dataKey="leads" nameKey="name" innerRadius={60} outerRadius={105} paddingAngle={2}>
                  {data.by_channel.map((c) => <Cell key={c.name} fill={c.color} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="stack grow" style={{ gap: 7 }}>
              {data.by_channel.slice(0, 8).map((c) => (
                <div key={c.name} className="row between small">
                  <ChannelTag name={c.name} color={c.color} />
                  <b>{pct((c.leads / (k.leads || 1)) * 100, 0)}</b>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid g-3 mt">
        <Card title="Campaign leaderboard" className="span-2" pad={false}>
          {camps?.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Campaign</th><th className="right">Spend</th><th className="right">Leads</th><th className="right">CPL</th><th className="right">Won</th><th className="right">Revenue</th><th className="right">ROI</th></tr></thead>
                <tbody>
                  {camps.map((c, i) => (
                    <tr key={c.id}>
                      <td>
                        <div className="row" style={{ gap: 8 }}>
                          {i < 3 && c.roi != null && <Badge color={['#f59e0b', '#94a3b8', '#d97706'][i]} solid>#{i + 1}</Badge>}
                          <div><Link to={`/leads?campaign_id=${c.id}`} className="bold">{c.name}</Link><div className="small"><ChannelTag name={c.channel_name} color={c.channel_color} /></div></div>
                        </div>
                      </td>
                      <td className="right">{money(c.spend)}</td><td className="right">{num(c.leads)}</td><td className="right bold">{money(c.cpl, { cents: true })}</td>
                      <td className="right">{num(c.won)}</td><td className="right">{money(c.revenue)}</td><td className="right"><RoiCell v={c.roi} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="No campaigns" />}
        </Card>
        <Card title="Funnel conversion">
          <Funnel funnel={data.funnel} />
        </Card>
      </div>

      <Card title="Rep performance" className="mt" pad={false}>
        {data.by_rep.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Rep</th><th className="right">Leads</th><th className="right">Contact rate</th><th className="right">Avg. speed to lead</th><th className="right">Won</th><th className="right">Win rate</th><th className="right">Open pipeline</th><th className="right">Revenue</th></tr></thead>
              <tbody>
                {data.by_rep.map((r) => (
                  <tr key={r.id}>
                    <td><div className="row"><Avatar name={r.name} color={r.color} size={28} /><b>{r.name}</b></div></td>
                    <td className="right">{num(r.leads)}</td>
                    <td className="right">{pct(r.contact_rate, 0)}</td>
                    <td className="right">{duration(r.avg_minutes_to_first_contact)}</td>
                    <td className="right">{num(r.won)}</td>
                    <td className="right bold">{pct(r.win_rate)}</td>
                    <td className="right">{money(r.pipeline)}</td>
                    <td className="right bold">{money(r.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title="No assigned leads in range" />}
      </Card>
      <p className="small muted mt"><Percent size={12} /> Cost = ad spend recorded in the period + direct acquisition costs on leads without a campaign. Revenue counts leads created in the period (cohort view). ROI = (revenue − cost) ÷ cost.</p>
    </>
  );
}
