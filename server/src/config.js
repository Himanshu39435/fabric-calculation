import 'dotenv/config';

const num = (v, d) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : d);
const isProd = process.env.NODE_ENV === 'production';

export const config = {
  isProd,
  port: num(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/pantcalc',
  dbSsl: process.env.DB_SSL === 'true',
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd,
  trustProxy: num(process.env.TRUST_PROXY, 0),
  idleMinutes: num(process.env.SESSION_IDLE_MINUTES, 30),
  maxSessionHours: num(process.env.SESSION_MAX_HOURS, 12),
  lockMinutes: num(process.env.LOCK_MINUTES, 15),
  maxAttempts: 5,
  setupToken: process.env.SETUP_TOKEN || '',
  timezone: process.env.APP_TZ || 'Asia/Kolkata',
};
