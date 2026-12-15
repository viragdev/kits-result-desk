import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AuthUser, UserRole } from '../shared/types';
import { getDb } from './db';

const SESSION_COOKIE_NAME = 'kits_result_desk_session';
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update('kits-result-desk-default-session-key-v1').digest('hex');

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

interface SessionPayload {
  userId: number;
  role: UserRole;
  exp: number;
}

function signPayload(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (typeof parsed.userId !== 'number' || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createSessionToken(userId: number, role: UserRole): string {
  return signPayload({
    userId,
    role,
    exp: Date.now() + SESSION_TTL_MS,
  });
}

export function setSessionCookie(res: Response, userId: number, role: UserRole, existingToken?: string): string {
  const token = existingToken || createSessionToken(userId, role);

  const req = res.req;
  const isHttps = Boolean(req?.secure || req?.headers?.['x-forwarded-proto'] === 'https');

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    maxAge: SESSION_TTL_MS,
    path: '/',
  });

  return token;
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

export function loadAuthUserById(userId: number): AuthUser | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        u.id,
        u.username,
        u.role,
        u.must_change_password,
        p.student_id,
        s.roll_number,
        s.full_name
      FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id
      LEFT JOIN students s ON s.id = p.student_id
      WHERE u.id = ?
      `
    )
    .get(userId) as
    | {
        id: number;
        username: string;
        role: UserRole;
        must_change_password: number;
        student_id: number | null;
        roll_number: string | null;
        full_name: string | null;
      }
    | undefined;

  if (!row) return null;

  return {
    id: row.id,
    username: row.username,
    role: row.role,
    studentId: row.student_id,
    rollNumber: row.roll_number,
    fullName: row.role === 'admin' ? 'Examination Administrator' : row.full_name || row.username,
    mustChangePassword: Boolean(row.must_change_password),
  };
}

function extractTokenFromRequest(req: Request): string | undefined {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (cookieToken) return cookieToken;

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return undefined;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    clearSessionCookie(res);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const user = loadAuthUserById(payload.userId);
  if (!user) {
    clearSessionCookie(res);
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }

  req.authUser = user;
  next();
}

export function requireStudent(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'student' || !req.authUser.studentId) {
    res.status(403).json({ error: 'Student profile access is restricted to student accounts.' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Administrator privileges required.' });
    return;
  }
  next();
}
