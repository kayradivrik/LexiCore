import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Normalizes invite codes safely for both Turkish (İ/ı) and English (I/i) keyboards.
 * Both "LEXİCORE2027" and "LEXICORE2027" (any casing) normalize to "LEXICORE2027".
 */
export function normalizeInviteCode(raw) {
  return String(raw || '')
    .trim()
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'I')
    .replace(/i/g, 'I')
    .toUpperCase();
}

export function getAllowedInviteCodes(overrideList) {
  const source =
    overrideList ||
    process.env.INVITE_CODES ||
    'LEXİCORE2027,LEXICORE2027';

  const items = Array.isArray(source) ? source : String(source).split(',');
  return Array.from(new Set(items.map(normalizeInviteCode).filter(Boolean)));
}

function sha256Buf(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest();
}

/**
 * Constant-time invite code verification (compares SHA-256 digests so timing/length never leak).
 */
export function isValidInviteCode(input, overrideList) {
  const normalized = normalizeInviteCode(input);
  if (!normalized) return false;
  const inputHash = sha256Buf(normalized);
  const allowed = getAllowedInviteCodes(overrideList);

  let matched = false;
  for (const code of allowed) {
    const codeHash = sha256Buf(code);
    if (crypto.timingSafeEqual(inputHash, codeHash)) {
      matched = true;
    }
  }
  return matched;
}

/**
 * Validates strong password policy (min 8 chars, at least 1 letter & 1 digit, max 128).
 */
export function validatePasswordStrength(password) {
  const pwd = String(password || '');
  if (pwd.length < 8 || pwd.length > 128) {
    return 'Şifre en az 8, en fazla 128 karakter olmalıdır.';
  }
  if (!/[A-Za-z]/.test(pwd) || !/[0-9]/.test(pwd)) {
    return 'Şifre en az 1 harf ve 1 rakam içermelidir.';
  }
  return null;
}

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, SCRYPT_PARAMS).toString('hex');
  return `${salt}:${derived}`;
}

// Dummy hash used when username/email doesn't exist to prevent timing-based user enumeration
const DUMMY_HASH = hashPassword('LexiCoreDummyTimingGuard2027!');

export function verifyPassword(password, storedHash) {
  const target = storedHash && String(storedHash).includes(':') ? String(storedHash) : DUMMY_HASH;
  const parts = target.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(String(password || ''), salt, 64, SCRYPT_PARAMS);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  const ok = crypto.timingSafeEqual(derived, storedBuf);
  return Boolean(storedHash) && ok;
}

function base64UrlEncode(input) {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function loadOrCreateJwtSecret(dataDir) {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 32) {
    return process.env.JWT_SECRET.trim();
  }
  fs.mkdirSync(dataDir, { recursive: true });
  const secretPath = path.join(dataDir, '.jwt-secret');
  if (fs.existsSync(secretPath)) {
    const existing = fs.readFileSync(secretPath, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export function signJwt(payload, secret) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: nowSec,
      exp: nowSec + TOKEN_TTL_SECONDS,
    })
  );
  const signingInput = `${header}.${body}`;
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(signingInput).digest()
  );
  return `${signingInput}.${signature}`;
}

export function verifyJwt(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;

  // Enforce algorithm check to prevent alg=none downgrade attacks
  try {
    const parsedHeader = JSON.parse(base64UrlDecode(header));
    if (parsedHeader?.alg !== 'HS256' || parsedHeader?.typ !== 'JWT') {
      return null;
    }
  } catch {
    return null;
  }

  const signingInput = `${header}.${body}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(signingInput).digest()
  );

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(base64UrlDecode(body));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof decoded.exp !== 'number' || decoded.exp < nowSec) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}
