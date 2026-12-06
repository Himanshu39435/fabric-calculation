import { query } from '../db.js';
import { config } from '../config.js';
import { HttpError } from './error.js';
import { COOKIE, hashToken, clearCookie } from '../lib/session.js';

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) throw new HttpError(401, 'Please log in');
  const hash = hashToken(token);
  const { rows } = await query(
    `UPDATE sessions s SET last_seen = now() FROM users u
     WHERE s.token_hash = $1 AND u.id = s.user_id AND u.active
       AND s.expires_at > now() AND s.last_seen > now() - make_interval(mins => $2)
     RETURNING u.id, u.name, u.username, u.mobile, u.role,
       u.recovery_hash IS NOT NULL AS has_recovery`,
    [hash, config.idleMinutes],
  );
  if (!rows[0]) {
    clearCookie(res);
    throw new HttpError(401, 'Your session has expired. Please log in again.');
  }
  req.user = rows[0];
  req.sessionHash = hash;
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user?.role)) throw new HttpError(403, 'You do not have permission for this action');
  next();
};

/** CSRF defence: browsers cannot add this header cross-site without a CORS preflight, which we never allow. */
export function requireAppHeader(req, _res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-requested-with') !== 'pfc') {
    throw new HttpError(403, 'Request blocked');
  }
  next();
}
