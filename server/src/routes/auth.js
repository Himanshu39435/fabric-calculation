import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../middleware/error.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as v from '../lib/validate.js';
import { startSession, clearCookie, COOKIE, hashToken } from '../lib/session.js';

const router = Router();
const limiter = rateLimit({
  windowMs: 15 * 60e3, limit: 50, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait 15 minutes.' },
});
// Compared when the user does not exist, so response time does not reveal valid usernames.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// Case, spaces and dashes do not matter when typing the code.
const hashCode = (c) => hashToken(c.replace(/[^A-Za-z0-9]/g, '').toUpperCase());

const ownerExists = async (db = { query }) =>
  (await db.query("SELECT 1 FROM users WHERE role = 'owner' LIMIT 1")).rowCount > 0;

router.get('/setup', async (_req, res) => {
  res.json({ needsSetup: !(await ownerExists()), tokenRequired: !!config.setupToken });
});

router.post('/setup', limiter, async (req, res) => {
  const body = v.parse(z.object({
    name: v.name, username: v.username, mobile: v.mobile, password: v.password,
    setupToken: z.string().max(200).optional(),
  }), req.body);
  if (config.setupToken) {
    const a = Buffer.from(hashToken(body.setupToken || ''));
    const b = Buffer.from(hashToken(config.setupToken));
    if (!crypto.timingSafeEqual(a, b)) throw new HttpError(403, 'Wrong setup token');
  }
  const hash = await bcrypt.hash(body.password, 12);
  const userId = await tx(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(727001)');
    if (await ownerExists(db)) throw new HttpError(403, 'Setup is already complete');
    const r = await db.query(
      `INSERT INTO users (name, username, mobile, password_hash, role)
       VALUES ($1,$2,$3,$4,'owner') RETURNING id`,
      [body.name, body.username, body.mobile, hash],
    );
    return r.rows[0].id;
  });
  await startSession(res, userId);
  res.status(201).json({ ok: true });
});

router.post('/login', limiter, async (req, res) => {
  const { identifier, password } = v.parse(z.object({
    identifier: z.string().trim().min(1, 'Enter your mobile number or username').max(60),
    password: z.string().min(1, 'Enter your password').max(200),
  }), req.body);

  // The row lock stops parallel guesses from slipping past the attempt counter.
  const result = await tx(async (db) => {
    const { rows } = await db.query(
      `SELECT *, (locked_until > now()) AS is_locked FROM users
       WHERE lower(username) = lower($1) OR mobile = $1 FOR UPDATE`, [identifier]);
    const user = rows[0];
    const log = (success, reason) => db.query(
      `INSERT INTO login_history (user_id, identifier, success, reason, ip, user_agent)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [user?.id ?? null, identifier, success, reason, req.ip, (req.get('user-agent') || '').slice(0, 300)]);

    if (user?.is_locked) {
      await log(false, 'Account locked');
      return { status: 423, error: `Account is temporarily locked. Try again after ${config.lockMinutes} minutes.` };
    }
    const match = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
    if (!user || !match) {
      let locked = false;
      if (user) {
        const attempts = user.failed_attempts + 1;
        locked = attempts >= config.maxAttempts;
        await db.query(
          `UPDATE users SET failed_attempts = $2,
             locked_until = CASE WHEN $3 THEN now() + make_interval(mins => $4) ELSE NULL END
           WHERE id = $1`,
          [user.id, locked ? 0 : attempts, locked, config.lockMinutes]);
      }
      await log(false, locked ? 'Wrong password - account locked' : 'Wrong credentials');
      return locked
        ? { status: 423, error: `Too many failed attempts. Account locked for ${config.lockMinutes} minutes.` }
        : { status: 401, error: 'Wrong mobile number/username or password' };
    }
    if (!user.active) {
      await log(false, 'Account disabled');
      return { status: 403, error: 'This account is disabled. Contact the owner.' };
    }
    await db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL, reset_requested_at = NULL WHERE id = $1', [user.id]);
    await log(true, 'Login successful');
    return { user: { id: user.id, name: user.name, username: user.username, mobile: user.mobile, role: user.role } };
  });

  if (result.error) throw new HttpError(result.status, result.error);
  await startSession(res, result.user.id);
  res.json({ user: result.user, idleMinutes: config.idleMinutes });
});

router.post('/logout', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) await query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  clearCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user, idleMinutes: config.idleMinutes }));

router.post('/change-password', limiter, requireAuth, async (req, res) => {
  const body = v.parse(z.object({ currentPassword: z.string().min(1).max(200), newPassword: v.password }), req.body);
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(body.currentPassword, rows[0].password_hash))) {
    throw new HttpError(400, 'Current password is wrong');
  }
  await query('UPDATE users SET password_hash = $2, reset_requested_at = NULL WHERE id = $1',
    [req.user.id, await bcrypt.hash(body.newPassword, 12)]);
  await query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [req.user.id, req.sessionHash]);
  res.json({ ok: true });
});

const identifierSchema = z.string().trim().min(1, 'Enter your mobile number or username').max(60);

// Employee: send a reset request to the Owner. The reply never reveals whether the account exists.
router.post('/forgot', limiter, async (req, res) => {
  const { identifier } = v.parse(z.object({ identifier: identifierSchema }), req.body);
  await query(
    `UPDATE users SET reset_requested_at = now()
     WHERE (lower(username) = lower($1) OR mobile = $1) AND role = 'employee' AND active`, [identifier]);
  res.json({ ok: true });
});

// Owner: set a new password with the one-time recovery code.
router.post('/recover', limiter, async (req, res) => {
  const b = v.parse(z.object({
    identifier: identifierSchema, recoveryCode: z.string().min(1, 'Enter the recovery code').max(60),
    newPassword: v.password,
  }), req.body);
  const newHash = await bcrypt.hash(b.newPassword, 12);
  const result = await tx(async (db) => {
    const { rows } = await db.query(
      `SELECT *, (locked_until > now()) AS is_locked FROM users
       WHERE (lower(username) = lower($1) OR mobile = $1) AND role = 'owner' FOR UPDATE`, [b.identifier]);
    const user = rows[0];
    const log = (success, reason) => db.query(
      `INSERT INTO login_history (user_id, identifier, success, reason, ip, user_agent)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [user?.id ?? null, b.identifier, success, reason, req.ip, (req.get('user-agent') || '').slice(0, 300)]);
    if (user?.is_locked) {
      await log(false, 'Account locked');
      return { status: 423, error: `Account is temporarily locked. Try again after ${config.lockMinutes} minutes.` };
    }
    if (!user?.recovery_hash || user.recovery_hash !== hashCode(b.recoveryCode)) {
      if (user) {
        const attempts = user.failed_attempts + 1;
        const locked = attempts >= config.maxAttempts;
        await db.query(
          `UPDATE users SET failed_attempts = $2,
             locked_until = CASE WHEN $3 THEN now() + make_interval(mins => $4) ELSE NULL END
           WHERE id = $1`, [user.id, locked ? 0 : attempts, locked, config.lockMinutes]);
      }
      await log(false, 'Wrong recovery code');
      return { status: 400, error: 'Wrong username or recovery code' };
    }
    await db.query(
      `UPDATE users SET password_hash = $2, recovery_hash = NULL, failed_attempts = 0, locked_until = NULL
       WHERE id = $1`, [user.id, newHash]);
    await db.query('DELETE FROM sessions WHERE user_id = $1', [user.id]);
    await log(true, 'Password reset with recovery code');
    return {};
  });
  if (result.error) throw new HttpError(result.status, result.error);
  res.json({ ok: true });
});

// Owner: create a new recovery code. Shown once; only its hash is stored.
router.post('/recovery-code', limiter, requireAuth, requireRole('owner'), async (req, res) => {
  const { currentPassword } = v.parse(z.object({ currentPassword: z.string().min(1).max(200) }), req.body);
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
    throw new HttpError(400, 'Current password is wrong');
  }
  const recoveryCode = crypto.randomBytes(10).toString('hex').toUpperCase().match(/.{4}/g).join('-');
  await query('UPDATE users SET recovery_hash = $2 WHERE id = $1', [req.user.id, hashCode(recoveryCode)]);
  res.json({ recoveryCode });
});

export default router;
