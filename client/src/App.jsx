import { useCallback, useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { api, auth } from './lib/api.js';
import { AppContext } from './lib/hooks.js';
import { setCurrency } from './lib/format.js';
import { Spinner } from './components/ui.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Leads from './pages/Leads.jsx';
import LeadDetail from './pages/LeadDetail.jsx';
import Pipeline from './pages/Pipeline.jsx';
import Campaigns from './pages/Campaigns.jsx';
import Integrations from './pages/Integrations.jsx';
import Analytics from './pages/Analytics.jsx';
import Team from './pages/Team.jsx';
import Developers from './pages/Developers.jsx';
import Plugins from './pages/Plugins.jsx';
import SettingsPage from './pages/Settings.jsx';

export default function App() {
  const [state, setState] = useState({ ready: false, user: null });
  const [meta, setMeta] = useState({ settings: {}, stages: [], users: [], channels: [], campaigns: [] });
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((msg, type = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  /** Shared lookup data used across pages (users, channels, campaigns, settings). */
  const refreshMeta = useCallback(async () => {
    const [settings, users, channels, campaigns] = await Promise.all([
      api.get('/settings'), api.get('/users'), api.get('/channels'), api.get('/campaigns'),
    ]);
    setCurrency(settings.currency);
    setMeta({ settings, stages: settings.stages, users, channels, campaigns });
  }, []);

  useEffect(() => {
    if (!auth.token) return setState({ ready: true, user: null });
    api.get('/auth/me')
      .then(async (user) => {
        await refreshMeta();
        setState({ ready: true, user });
      })
      .catch(() => setState({ ready: true, user: null }));
  }, [refreshMeta]);

  const onLogin = async (token, user) => {
    auth.set(token);
    await refreshMeta();
    setState({ ready: true, user });
  };

  if (!state.ready) return <Spinner />;

  return (
    <AppContext.Provider value={{ user: state.user, ...meta, refreshMeta, toast }}>
      <Routes>
        <Route path="/login" element={state.user ? <Navigate to="/" /> : <Login onLogin={onLogin} />} />
        {state.user ? (
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="leads" element={<Leads />} />
            <Route path="leads/:id" element={<LeadDetail />} />
            <Route path="pipeline" element={<Pipeline />} />
            <Route path="campaigns" element={<Campaigns />} />
            <Route path="integrations" element={<Integrations />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="team" element={<Team />} />
            <Route path="developers" element={<Developers />} />
            <Route path="plugins" element={<Plugins />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Route>
        ) : (
          <Route path="*" element={<Navigate to="/login" />} />
        )}
      </Routes>
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>
            {t.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} color="#4ade80" />}
            {t.msg}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
