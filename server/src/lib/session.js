import crypto from 'node:crypto';
import { query } from '../db.js';
import { config } from '../config.js';

export const COOKIE = 'pfc_session';
export const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');
const cookieOptions = () => ({ httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', path: '/' });

export async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await query('DELETE FROM sessions WHERE expires_at < now()');
  await query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(hours => $3))`,
    [hashToken(token), userId, config.maxSessionHours],
  );
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: config.maxSessionHours * 3600e3 });
}

export const clearCookie = (res) => res.clearCookie(COOKIE, cookieOptions());
