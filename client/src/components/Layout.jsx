import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  LayoutDashboard, Users, KanbanSquare, Megaphone, Share2, BarChart3, UserCog, Code2, Puzzle, Settings,
  Search, Plus, LogOut, Activity, Menu,
} from 'lucide-react';
import { useApp, useDebounced } from '../lib/hooks.js';
import { api, auth } from '../lib/api.js';
import { fullName } from '../lib/format.js';
import { Avatar, StageBadge } from './ui.jsx';
import LeadForm from './LeadForm.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const NAV = [
  { section: 'Sell' },
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, color: '#2dd4bf', end: true },
  { to: '/leads', label: 'Leads', icon: Users, color: '#fb7185' },
  { to: '/pipeline', label: 'Pipeline', icon: KanbanSquare, color: '#2dd4bf' },
  { section: 'Marketing' },
  { to: '/campaigns', label: 'Campaigns', icon: Megaphone, color: '#fbbf24' },
  { to: '/integrations', label: 'Connected Accounts', icon: Share2, color: '#60a5fa' },
  { to: '/analytics', label: 'ROI & Analytics', icon: BarChart3, color: '#34d399' },
  { section: 'Workspace' },
  { to: '/team', label: 'Team', icon: UserCog, color: '#fb7185' },
  { to: '/developers', label: 'API & Webhooks', icon: Code2, color: '#fb923c', admin: true },
  { to: '/plugins', label: 'Plugins', icon: Puzzle, color: '#f87171' },
  { to: '/settings', label: 'Settings', icon: Settings, color: '#94a3b8' },
];

export default function Layout() {
  const { user, settings } = useApp();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);

  return (
    <div className="app">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-logo">
            <Activity size={19} color="#fff" strokeWidth={2.6} />
          </div>
          <div>
            <div className="brand-name">LeadPulse</div>
            <div className="brand-sub">{settings.company_name}</div>
          </div>
        </div>
        <nav>
          {NAV.filter((n) => !n.admin || user.role === 'admin').map((n, i) =>
            n.section ? (
              <div key={i} className="nav-section">{n.section}</div>
            ) : (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <span className="nav-icon" style={{ background: n.color + '33', color: n.color }}>
                  <n.icon size={16} />
                </span>
                {n.label}
              </NavLink>
            ),
          )}
        </nav>
        <div className="sidebar-foot">
          <div className="me">
            <Avatar name={user.name} color={user.color} size={34} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="me-name">{user.name}</div>
              <div className="me-role">{user.role}</div>
            </div>
            <button
              className="btn btn-ghost btn-icon"
              style={{ color: '#99f6e4' }}
              title="Sign out"
              onClick={() => {
                auth.clear();
                window.location.href = '/login';
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="btn btn-icon menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">
            <Menu size={18} />
          </button>
          <GlobalSearch />
          <div className="grow" />
          <ThemeToggle />
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus size={16} /> New Lead
          </button>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>

      {adding && (
        <LeadForm
          onClose={() => setAdding(false)}
          onSaved={(lead) => {
            setAdding(false);
            nav(`/leads/${lead.id}`);
          }}
        />
      )}
    </div>
  );
}

function GlobalSearch() {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState([]);
  const [focus, setFocus] = useState(false);
  const q = useDebounced(term, 200);
  const nav = useNavigate();

  useEffect(() => {
    if (q.length < 2) return setResults([]);
    api.get(`/leads?q=${encodeURIComponent(q)}&limit=7`).then((r) => setResults(r.data)).catch(() => {});
  }, [q]);

  return (
    <div className="search">
      <Search size={16} />
      <input
        placeholder="Search leads by name, phone, email, company…"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && term) {
            nav(`/leads?q=${encodeURIComponent(term)}`);
            setFocus(false);
          }
        }}
      />
      {focus && results.length > 0 && (
        <div className="search-results">
          {results.map((l) => (
            <Link key={l.id} to={`/leads/${l.id}`} onClick={() => setTerm('')}>
              <Avatar name={fullName(l)} color={l.channel_color || '#0d9488'} size={28} />
              <div className="grow">
                <div className="bold">{fullName(l)}</div>
                <div className="small muted">{[l.phone, l.email, l.company].filter(Boolean).join(' · ')}</div>
              </div>
              <StageBadge stage={l.stage} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
