import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..', '..');

export const config = {
  port: Number(process.env.PORT || 4000),
  dbPath: process.env.DB_PATH || path.join(ROOT, 'data', 'leadpulse.db'),
  appSecret: process.env.APP_SECRET || 'dev-insecure-secret-change-me',
  publicUrl: process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 4000}`,
  clientDist: path.join(ROOT, 'client', 'dist'),
  jwtTtl: process.env.JWT_TTL || '7d',
};

if (process.env.NODE_ENV === 'production' && config.appSecret.startsWith('dev-insecure')) {
  console.warn('\n⚠️  APP_SECRET is not set. Set a long random APP_SECRET in production.\n');
}
