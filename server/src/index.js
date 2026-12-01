import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { migrate, q, insert } from './db.js';
import { authenticate, scopeGuard } from './auth.js';
import { plugins } from './plugins/manager.js';
import { DEFAULT_CHANNELS } from './constants.js';

import leads from './routes/leads.js';
import analytics from './routes/analytics.js';
import campaigns, { channels } from './routes/campaigns.js';
import integrations, { inbound } from './routes/integrations.js';
import { authPublic, authPrivate, users, apiKeys, webhooks, pluginRoutes, settings } from './routes/admin.js';

migrate();
for (const ch of DEFAULT_CHANNELS) {
  if (!q.get('SELECT id FROM channels WHERE key = ?', [ch.key])) insert('channels', ch);
}
await plugins.load();

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (req, res) => res.json({ ok: true, version: '1.0.0' }));

// Public endpoints
app.use('/api/auth', authPublic);
app.use('/api/inbound', inbound);

// Everything below requires a session or API key. /api/v1 is an alias for API consumers.
const api = express.Router();
api.use(authenticate, scopeGuard);
api.use('/auth', authPrivate);
api.use('/leads', leads);
api.use('/analytics', analytics);
api.use('/campaigns', campaigns);
api.use('/channels', channels);
api.use('/integrations', integrations);
api.use('/users', users);
api.use('/api-keys', apiKeys);
api.use('/webhooks', webhooks);
api.use('/plugins', pluginRoutes);
api.use('/settings', settings);
app.use('/api/v1', api);
app.use('/api', api);

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Serve the built React app in production
if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message || 'Server error' });
});

app.listen(config.port, () => {
  console.log(`\n  LeadPulse CRM running on http://localhost:${config.port}\n`);
});
