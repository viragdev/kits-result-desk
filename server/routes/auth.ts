import crypto from 'node:crypto';
import { Router } from 'express';
import {
  clearSessionCookie,
  hashPassword,
  loadAuthUserById,
  requireAuth,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from '../auth';
import { getDb } from '../db';

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const { identifier, password } = (req.body || {}) as {
    identifier?: string;
    password?: string;
  };

  if (!identifier || !password || typeof identifier !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Please enter both your Roll Number (or Admin ID) and password.' });
    return;
  }

  const normalized = identifier.trim().toUpperCase();
  const normalizedEmail = identifier.trim().toLowerCase();

  const db = getDb();
  const userRow = db
    .prepare(
      `
      SELECT id, username, email, password_hash, role
      FROM users
      WHERE UPPER(username) = ? OR LOWER(email) = ?
      LIMIT 1
      `
    )
    .get(normalized, normalizedEmail) as
    | {
        id: number;
        username: string;
        email: string | null;
        password_hash: string;
        role: 'student' | 'admin';
      }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials. Check your Roll Number and password and try again.' });
    return;
  }

  const authUser = loadAuthUserById(userRow.id);
  if (!authUser) {
    res.status(500).json({ error: 'Unable to load account profile.' });
    return;
  }

  const token = setSessionCookie(res, userRow.id, userRow.role);
  res.json({ user: authUser, token });
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.authUser });
});

authRouter.post('/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword } = (req.body || {}) as {
    currentPassword?: string;
    newPassword?: string;
  };

  if (!currentPassword || !newPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(req.authUser!.id) as { id: number; password_hash: string } | undefined;

  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(
    hashPassword(newPassword),
    row.id
  );

  res.json({ ok: true, message: 'Password updated successfully.' });
});

authRouter.post('/forgot-password', (req, res) => {
  const { identifier, email } = (req.body || {}) as {
    identifier?: string;
    email?: string;
  };

  if (!identifier || !email) {
    res.status(400).json({ error: 'Enter both your Roll Number and registered college email.' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare(
      `
      SELECT id, username, email
      FROM users
      WHERE UPPER(username) = ? AND LOWER(email) = ?
      LIMIT 1
      `
    )
    .get(identifier.trim().toUpperCase(), email.trim().toLowerCase()) as
    | { id: number; username: string; email: string }
    | undefined;

  if (!user) {
    res.status(404).json({
      error: 'No account matched that Roll Number and email combination. Contact the examination coordinator if needed.',
    });
    return;
  }

  const rawToken = crypto.randomBytes(4).toString('hex').toUpperCase();
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(
    user.id,
    tokenHash,
    expiresAt
  );

  const isProd = process.env.NODE_ENV === 'production';
  res.json({
    ok: true,
    message: 'A 15-minute password reset verification code has been generated.',
    ...(isProd ? {} : { localVerificationCode: rawToken }),
  });
});

authRouter.post('/reset-password', (req, res) => {
  const { identifier, verificationCode, newPassword } = (req.body || {}) as {
    identifier?: string;
    verificationCode?: string;
    newPassword?: string;
  };

  if (!identifier || !verificationCode || !newPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Roll Number, verification code, and a new password (8+ chars) are required.' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id FROM users WHERE UPPER(username) = ? LIMIT 1')
    .get(identifier.trim().toUpperCase()) as { id: number } | undefined;

  if (!user) {
    res.status(400).json({ error: 'Invalid verification code or roll number.' });
    return;
  }

  const tokenHash = crypto.createHash('sha256').update(verificationCode.trim().toUpperCase()).digest('hex');
  const resetRow = db
    .prepare(
      `
      SELECT id, expires_at, used_at
      FROM password_resets
      WHERE user_id = ? AND token_hash = ?
      ORDER BY id DESC
      LIMIT 1
      `
    )
    .get(user.id, tokenHash) as { id: number; expires_at: string; used_at: string | null } | undefined;

  if (!resetRow || resetRow.used_at || new Date(resetRow.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Verification code is invalid or expired.' });
    return;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(
      hashPassword(newPassword),
      user.id
    );
    db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE id = ?").run(resetRow.id);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  res.json({ ok: true, message: 'Password has been reset. You can now sign in with your new password.' });
});
