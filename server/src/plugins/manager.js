import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { q } from '../db.js';
import { makeContext } from './context.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Plugin contract (see README "Writing a plugin"):
 *   export default {
 *     key, name, description, version, author, icon, color,
 *     configSchema: [{ key, label, type: 'text'|'number'|'boolean'|'select'|'password', options?, default? }],
 *     hooks: { 'lead.created': async (payload, ctx) => {...}, ... }
 *   }
 * ctx = { config, db, log, updateLead(id, patch), addActivity(leadId, activity) }
 *
 * Plugins load from ./builtin and from ./custom (drop your own files in).
 */
class PluginManager {
  registry = new Map();

  async load() {
    for (const dir of ['builtin', 'custom']) {
      const full = path.join(__dirname, dir);
      if (!fs.existsSync(full)) continue;
      for (const file of fs.readdirSync(full).filter((f) => f.endsWith('.js'))) {
        try {
          const mod = (await import(pathToFileURL(path.join(full, file)).href)).default;
          if (!mod?.key) continue;
          this.registry.set(mod.key, { ...mod, source: dir });
          q.run('INSERT OR IGNORE INTO plugins (key, enabled, config) VALUES (?, 0, ?)', [
            mod.key,
            JSON.stringify(Object.fromEntries((mod.configSchema || []).map((f) => [f.key, f.default ?? null]))),
          ]);
        } catch (e) {
          console.error(`[plugins] failed to load ${file}:`, e.message);
        }
      }
    }
    console.log(`[plugins] loaded ${this.registry.size} plugin(s)`);
  }

  get(key) {
    return this.registry.get(key);
  }

  list() {
    return [...this.registry.values()].map((p) => {
      const row = q.get('SELECT * FROM plugins WHERE key = ?', [p.key]) || {};
      const config = JSON.parse(row.config || '{}');
      for (const f of p.configSchema || []) if (f.type === 'password' && config[f.key]) config[f.key] = '********';
      return {
        key: p.key, name: p.name, description: p.description, version: p.version,
        author: p.author, icon: p.icon, color: p.color, source: p.source,
        events: Object.keys(p.hooks || {}), configSchema: p.configSchema || [],
        enabled: !!row.enabled, config,
      };
    });
  }

  async dispatch(event, payload) {
    for (const p of this.registry.values()) {
      const fn = p.hooks?.[event];
      if (!fn) continue;
      const row = q.get('SELECT enabled, config FROM plugins WHERE key = ?', [p.key]);
      if (!row?.enabled) continue;
      try {
        await fn(payload, makeContext(p.key, JSON.parse(row.config || '{}')));
      } catch (e) {
        console.error(`[plugin:${p.key}] ${event}:`, e.message);
      }
    }
  }
}

export const plugins = new PluginManager();
