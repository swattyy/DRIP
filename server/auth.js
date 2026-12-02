// Single-owner auth: scrypt password hash in env, HMAC-signed HttpOnly session cookie.
import crypto from 'crypto';

const COOKIE = 'drip_session';
const MAX_AGE_S = 30 * 24 * 3600;
const SECRET = process.env.SESSION_SECRET || '';
const HASH = process.env.ADMIN_PASSWORD_HASH || '';

if (!SECRET || SECRET.length < 32) throw new Error('SESSION_SECRET must be set (32+ chars)');
if (!HASH.startsWith('scrypt:')) throw new Error('ADMIN_PASSWORD_HASH must be set (run: node scripts/hash-password.js)');

// Hash format (made by scripts/hash-password.js): scrypt:N:r:p:saltB64:hashB64
// ':' separators because docker compose env files interpolate '$'.
export function verifyPassword(password, stored) {
  const [, N, r, p, saltB64, hashB64] = stored.split(':');
  const expected = Buffer.from(hashB64, 'base64');
  const key = crypto.scryptSync(String(password), Buffer.from(saltB64, 'base64'), expected.length,
    { N: Number(N), r: Number(r), p: Number(p) });
  return crypto.timingSafeEqual(key, expected);
}

function sign(payload) {
  return crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
}

function makeToken() {
  const payload = `${Math.floor(Date.now() / 1000) + MAX_AGE_S}.${crypto.randomBytes(12).toString('base64url')}`;
  return `${payload}.${sign(payload)}`;
}

function validToken(token) {
  if (!token) return false;
  const i = token.lastIndexOf('.');
  if (i < 0) return false;
  const payload = token.slice(0, i);
  const sig = Buffer.from(token.slice(i + 1));
  const good = Buffer.from(sign(payload));
  if (sig.length !== good.length || !crypto.timingSafeEqual(sig, good)) return false;
  return Number(payload.split('.')[0]) > Date.now() / 1000;
}

function readCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

function isHttps(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setCookie(req, res, value, maxAge) {
  const parts = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (isHttps(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export const isLoggedIn = (req) => validToken(readCookie(req));

// Simple per-IP throttle: 10 failed attempts per 15 minutes.
const failures = new Map();
function throttled(ip) {
  const now = Date.now();
  const list = (failures.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  failures.set(ip, list);
  return list.length >= 10;
}

export function loginHandler(req, res) {
  const ip = req.ip;
  if (throttled(ip)) return res.status(429).json({ error: 'Too many attempts, try again later' });
  if (!verifyPassword(req.body?.password || '', HASH)) {
    failures.get(ip).push(Date.now());
    return res.status(401).json({ error: 'Wrong password' });
  }
  failures.delete(ip);
  setCookie(req, res, makeToken(), MAX_AGE_S);
  res.json({ ok: true });
}

export function logoutHandler(req, res) {
  setCookie(req, res, '', 0);
  res.json({ ok: true });
}

export function sessionHandler(req, res) {
  res.json({ loggedIn: isLoggedIn(req) });
}

// Every non-GET API call needs a valid session, except login/logout and the read-only randomizer.
// Same-origin check on top of SameSite=Strict.
const OPEN_WRITES = new Set(['/login', '/logout', '/randomize']);
export function requireAuth(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.headers.origin;
  if (origin) {
    let host;
    try { host = new URL(origin).host; } catch { host = null; }
    if (host !== req.headers.host) return res.status(403).json({ error: 'Cross-origin request refused' });
  }
  if (OPEN_WRITES.has(req.path)) return next();
  if (isLoggedIn(req)) return next();
  res.status(401).json({ error: 'Login required' });
}
