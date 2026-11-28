import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hashPassword,
  loadOrCreateJwtSecret,
  normalizeInviteCode,
  signJwt,
  validatePasswordStrength,
  verifyJwt,
  verifyPassword,
} from './auth.mjs';
import { createDatabase } from './db.mjs';
import { validateEnglishOnlyMessage } from './englishGuard.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const MAX_AUTH_BODY_BYTES = 16 * 1024;
const MAX_PROFILE_BODY_BYTES = 2 * 1024 * 1024; // 2 MB max for profile + avatar + Steam banner
const MAX_CHAT_BODY_BYTES = 2 * 1024 * 1024; // 2 MB max for chat/feed message + compressed image
const MAX_SYNC_BODY_BYTES = 25 * 1024 * 1024; // 25 MB max (supports rich notes with images!)

const VALID_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const VALID_AVATAR_FRAMES = new Set([
  'frame:none',
  'frame:signal',
  'frame:cyan',
  'frame:gold',
  'frame:violet',
  'frame:emerald',
  'frame:crimson',
  'frame:holo',
]);
const VALID_PROFILE_THEMES = new Set(['orange', 'cyan', 'emerald', 'violet', 'rose', 'amber']);
const VALID_FEED_CATEGORIES = new Set(['daily', 'it', 'word', 'question', 'win']);

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: https://api.dictionaryapi.dev https://*.dictionaryapi.dev",
  "connect-src 'self' https://api.dictionaryapi.dev https://fonts.googleapis.com https://fonts.gstatic.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

function getBaseSecurityHeaders(isHtml = false) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  if (isHtml) headers['Content-Security-Policy'] = CSP_HEADER;
  return headers;
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    ...getBaseSecurityHeaders(false),
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('INVALID_JSON'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', reject);
  });
}

function createRateLimiter({ maxAttempts = 20, windowMs = 15 * 60 * 1000, maxKeys = 5000 } = {}) {
  const hits = new Map();
  return function check(key) {
    const now = Date.now();
    if (hits.size > maxKeys) {
      for (const [k, timestamps] of hits) {
        const fresh = timestamps.filter((ts) => now - ts < windowMs);
        if (fresh.length === 0) hits.delete(k);
        else hits.set(k, fresh);
      }
      if (hits.size > maxKeys) hits.clear();
    }

    const list = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (list.length >= maxAttempts) {
      const oldest = list[0];
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      hits.set(key, list);
      return { allowed: false, retryAfterSec };
    }
    list.push(now);
    hits.set(key, list);
    return { allowed: true, retryAfterSec: 0 };
  };
}

function getClientIp(req, trustProxy) {
  if (trustProxy) {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim();
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

function getBearerToken(req) {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return null;
  const match = auth.match(/^Bearer\s+([^\s]+)$/i);
  return match ? match[1].trim() : null;
}

function isOriginAllowed(req, allowedOrigins) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (allowedOrigins.size > 0 && allowedOrigins.has(origin)) return true;

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    return Boolean(reqHost) && originHost === reqHost;
  } catch {
    return false;
  }
}

/**
 * Validates avatar value strictly: either safe preset ID or compressed raster image Data URL.
 * Rejects SVG data URLs to prevent XSS.
 */
function isValidAvatar(value) {
  if (typeof value !== 'string') return false;
  if (/^preset:[a-z0-9_-]{2,24}$/.test(value)) return true;
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) &&
    value.length <= 360_000
  ) {
    return true;
  }
  return false;
}

/**
 * Validates chat image Data URL strictly (raster JPEG/PNG/WebP only; blocks SVG to prevent XSS).
 */
function isValidChatImage(value) {
  if (typeof value !== 'string' || !value) return false;
  return (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) &&
    value.length <= 1_400_000
  );
}

function isValidProfileBanner(value) {
  if (typeof value !== 'string') return false;
  if (/^banner:[a-z0-9_-]{2,32}$/.test(value)) return true;
  return (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) &&
    value.length <= 1_200_000
  );
}

function makeDmRoomId(userA, userB) {
  return userA < userB ? `dm:${userA}:${userB}` : `dm:${userB}:${userA}`;
}

function validateSyncSnapshot(snapshot) {
  if (
    !snapshot ||
    typeof snapshot !== 'object' ||
    snapshot.app !== 'LexiCore' ||
    !Array.isArray(snapshot.decks) ||
    !Array.isArray(snapshot.cards)
  ) {
    return 'Geçersiz LexiCore senkronizasyon verisi.';
  }
  if (snapshot.decks.length > 300) return 'Maksimum deste sayısı (300) aşıldı.';
  if (snapshot.cards.length > 20_000) return 'Maksimum kart sayısı (20.000) aşıldı.';
  if (Array.isArray(snapshot.notes) && snapshot.notes.length > 5_000) {
    return 'Maksimum not sayısı (5.000) aşıldı.';
  }
  if (Array.isArray(snapshot.reviewLogs) && snapshot.reviewLogs.length > 100_000) {
    return 'Maksimum tekrar kaydı limiti aşıldı.';
  }
  if (Array.isArray(snapshot.practiceLogs) && snapshot.practiceLogs.length > 100_000) {
    return 'Maksimum pratik kaydı limiti aşıldı.';
  }
  if (Array.isArray(snapshot.quizMistakes) && snapshot.quizMistakes.length > 10_000) {
    return 'Maksimum hata kaydı limiti aşıldı.';
  }
  return null;
}

function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'user',
    displayName: user.displayName || user.username,
    avatar: user.avatar || 'preset:fox',
    avatarFrame: user.avatarFrame || 'frame:none',
    profileBanner: user.profileBanner || 'banner:obsidian-ember',
    profileTheme: user.profileTheme || 'orange',
    statusText: user.statusText || '',
    showcaseQuote: user.showcaseQuote || '',
    bio: user.bio || '',
    englishLevel: user.englishLevel || 'B1',
    profileCompleted: Boolean(user.profileCompleted),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function createAppServer(options = {}) {
  const dataDir = options.dataDir || process.env.DATA_DIR || path.join(ROOT_DIR, 'data');
  const distDir = options.distDir || path.join(ROOT_DIR, 'dist');
  const dbPath = options.dbPath || process.env.DB_PATH || path.join(dataDir, 'lexicore.db');
  const trustProxy =
    options.trustProxy ?? String(process.env.TRUST_PROXY || 'false').toLowerCase() === 'true';

  const failDelayMs = options.failDelayMs ?? 450;

  const adminEmails = new Set(
    String(options.adminEmails || process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const adminUsernames = new Set(
    String(options.adminUsernames || process.env.ADMIN_USERNAMES || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );

  const allowedOrigins = new Set(
    String(options.allowedOrigins || process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const db = createDatabase(dbPath, { inviteCodes: options.inviteCodes });
  const jwtSecret = options.jwtSecret || loadOrCreateJwtSecret(dataDir);

  // Secure Admin Account Bootstrap (supports pre-hashed scrypt hash OR env password hashed immediately on init)
  const bootstrapEmail = String(
    options.adminBootstrapEmail || process.env.ADMIN_BOOTSTRAP_EMAIL || ''
  )
    .trim()
    .toLowerCase();
  const bootstrapUsername = String(
    options.adminBootstrapUsername || process.env.ADMIN_BOOTSTRAP_USERNAME || 'kayra'
  ).trim();
  const bootstrapHash = String(
    options.adminBootstrapPasswordHash || process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH || ''
  ).trim();
  const bootstrapPlain = String(
    options.adminBootstrapPassword || process.env.ADMIN_BOOTSTRAP_PASSWORD || ''
  );

  if (bootstrapEmail && (bootstrapHash || bootstrapPlain)) {
    const existingAdmin = db.findUserByIdentifier(bootstrapEmail);
    if (!existingAdmin) {
      const passwordHash =
        bootstrapHash && bootstrapHash.includes(':')
          ? bootstrapHash
          : hashPassword(bootstrapPlain);
      db.createUser({
        username: bootstrapUsername,
        email: bootstrapEmail,
        passwordHash,
        inviteCode: 'ADMIN_BOOTSTRAP',
        role: 'admin',
      });
    } else if (existingAdmin.role !== 'admin') {
      db.updateUserAdminFields(existingAdmin.id, { role: 'admin', isDisabled: false });
    }
  }

  // Live Server-Sent Events (SSE) clients registry: userId -> Set<http.ServerResponse>
  const sseClients = new Map();

  function pushSseToUser(userId, eventName, payload) {
    const clients = sseClients.get(userId);
    if (!clients || clients.size === 0) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of clients) {
      try {
        res.write(frame);
      } catch {
        clients.delete(res);
      }
    }
  }

  function broadcastSse(eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const clients of sseClients.values()) {
      for (const res of clients) {
        try {
          res.write(frame);
        } catch {
          clients.delete(res);
        }
      }
    }
  }

  const sseHeartbeat = setInterval(() => {
    for (const clients of sseClients.values()) {
      for (const res of clients) {
        try {
          res.write(': ping\n\n');
        } catch {
          clients.delete(res);
        }
      }
    }
  }, 25_000);
  sseHeartbeat.unref?.();

  const accountLockCfg = {
    windowMs: 30 * 60 * 1000,
    threshold: options.lockoutMaxFails ?? 5,
    lockMs: 15 * 60 * 1000,
    severeThreshold: (options.lockoutMaxFails ?? 5) * 2,
    severeLockMs: 60 * 60 * 1000,
  };

  const ipBanCfg = {
    windowMs: 15 * 60 * 1000,
    threshold: options.ipBanThreshold ?? 10,
    lockMs: 30 * 60 * 1000,
    severeThreshold: (options.ipBanThreshold ?? 10) * 2,
    severeLockMs: 2 * 60 * 60 * 1000,
  };

  const syncRateLimit = createRateLimiter({
    maxAttempts: options.syncRateLimitMax ?? 120,
    windowMs: 10 * 60 * 1000,
  });

  const chatRateLimit = createRateLimiter({
    maxAttempts: 40,
    windowMs: 60 * 1000,
  });

  const nudgeRateLimit = createRateLimiter({
    maxAttempts: 10,
    windowMs: 5 * 60 * 1000,
  });

  async function applyFailPenalty() {
    if (failDelayMs > 0) {
      const jitter = Math.floor(Math.random() * 200);
      await sleep(failDelayMs + jitter);
    }
  }

  function authenticateFromToken(token) {
    const claims = verifyJwt(token, jwtSecret);
    if (!claims || !claims.sub) return null;
    const user = db.findUserById(claims.sub);
    if (!user || user.isDisabled || Number(claims.tv || 1) !== user.tokenVersion) {
      return null;
    }
    return user;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);
      const method = (req.method || 'GET').toUpperCase();

      // =====================================================================
      // API ROUTES
      // =====================================================================
      if (pathname.startsWith('/api/')) {
        if (
          (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
          !isOriginAllowed(req, allowedOrigins)
        ) {
          return sendJson(res, 403, { error: 'Yetkisiz kaynak (Origin) isteği engellendi.' });
        }

        if (pathname === '/api/health' && method === 'GET') {
          return sendJson(res, 200, { ok: true, service: 'LexiCore API' });
        }

        const clientIp = getClientIp(req, trustProxy);
        const ipLockKey = `ip:${clientIp}`;

        // -------------------------------------------------------------------
        // GET /api/events?token=... (Live Server-Sent Events for Chat & Notifs)
        // -------------------------------------------------------------------
        if (pathname === '/api/events' && method === 'GET') {
          const qsToken = url.searchParams.get('token') || getBearerToken(req);
          const sseUser = authenticateFromToken(qsToken);
          if (!sseUser) {
            return sendJson(res, 401, { error: 'Yetkisiz SSE bağlantısı.' });
          }

          res.writeHead(200, {
            ...getBaseSecurityHeaders(false),
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });
          res.write(`event: connected\ndata: ${JSON.stringify({ userId: sseUser.id })}\n\n`);

          if (!sseClients.has(sseUser.id)) sseClients.set(sseUser.id, new Set());
          sseClients.get(sseUser.id).add(res);

          req.on('close', () => {
            const set = sseClients.get(sseUser.id);
            if (set) {
              set.delete(res);
              if (set.size === 0) sseClients.delete(sseUser.id);
            }
          });
          return;
        }

        // -------------------------------------------------------------------
        // POST /api/auth/register
        // -------------------------------------------------------------------
        if (pathname === '/api/auth/register' && method === 'POST') {
          const ipStatus = db.checkLockout(ipLockKey);
          if (ipStatus.locked) {
            return sendJson(
              res,
              429,
              {
                error: `Çok fazla başarısız deneme nedeniyle IP adresiniz geçici olarak engellendi (${Math.ceil(ipStatus.retryAfterSec / 60)} dk).`,
              },
              { 'Retry-After': String(ipStatus.retryAfterSec) }
            );
          }

          let body;
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            return sendJson(res, 400, { error: 'Geçersiz istek gövdesi.' });
          }

          const username = String(body.username || '').trim();
          const email = String(body.email || '').trim().toLowerCase();
          const password = String(body.password || '');
          const inviteCodeInput = String(body.inviteCode || '');

          const inviteRecord = db.validateAndGetInviteCode(inviteCodeInput);
          if (!inviteRecord) {
            const failState = db.recordAuthFailure(ipLockKey, 'ip', ipBanCfg);
            db.logSecurityEvent({
              eventType: failState.locked ? 'IP_BANNED' : 'INVITE_REJECTED',
              ip: clientIp,
              identifier: email || username,
              details: `Geçersiz davet kodu denemesi (${failState.failCount}. hata)`,
            });
            await applyFailPenalty();
            return sendJson(res, 403, {
              error: 'Geçersiz veya kullanım limiti dolmuş davet kodu.',
            });
          }

          if (username.length < 3 || username.length > 24 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
            return sendJson(res, 400, {
              error: 'Kullanıcı adı 3–24 karakter olmalı ve yalnızca harf, rakam, . _ - içermelidir.',
            });
          }

          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
            return sendJson(res, 400, { error: 'Geçerli bir e-posta adresi girin.' });
          }

          const pwdErr = validatePasswordStrength(password);
          if (pwdErr) {
            return sendJson(res, 400, { error: pwdErr });
          }

          if (db.findUserByIdentifier(email) || db.findUserByIdentifier(username)) {
            return sendJson(res, 409, {
              error: 'Bu e-posta veya kullanıcı adı zaten kayıtlı.',
            });
          }

          const isFirstUser = db.getUsersCount() === 0;
          const isEnvAdmin =
            adminEmails.has(email) || adminUsernames.has(username.toLowerCase());
          const assignedRole = isFirstUser || isEnvAdmin ? 'admin' : 'user';

          const passwordHash = hashPassword(password);
          const user = db.createUser({
            username,
            email,
            passwordHash,
            inviteCode: inviteRecord.code,
            role: assignedRole,
          });
          db.incrementInviteUsage(inviteRecord.code);
          db.clearLockout(ipLockKey);

          db.logSecurityEvent({
            eventType: 'REGISTER_SUCCESS',
            ip: clientIp,
            identifier: user.username,
            details: `Davet: ${inviteRecord.code} • Rol: ${assignedRole}`,
          });

          const token = signJwt(
            { sub: user.id, tv: user.tokenVersion, role: user.role, username: user.username },
            jwtSecret
          );

          return sendJson(res, 201, { token, user: toPublicUser(user) });
        }

        // -------------------------------------------------------------------
        // POST /api/auth/login
        // -------------------------------------------------------------------
        if (pathname === '/api/auth/login' && method === 'POST') {
          const ipStatus = db.checkLockout(ipLockKey);
          if (ipStatus.locked) {
            return sendJson(
              res,
              429,
              {
                error: `Brute-force koruması: IP adresiniz ${Math.ceil(ipStatus.retryAfterSec / 60)} dk boyunca engellendi.`,
              },
              { 'Retry-After': String(ipStatus.retryAfterSec) }
            );
          }

          let body;
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            return sendJson(res, 400, { error: 'Geçersiz istek gövdesi.' });
          }

          const identifier = String(body.identifier || body.email || '').trim();
          const password = String(body.password || '');

          if (!identifier || !password) {
            return sendJson(res, 400, { error: 'Kullanıcı adı/e-posta ve şifre zorunludur.' });
          }

          const acctLockKey = `acct:${identifier.toLowerCase()}`;
          const acctStatus = db.checkLockout(acctLockKey);
          if (acctStatus.locked) {
            db.logSecurityEvent({
              eventType: 'LOGIN_LOCKED',
              ip: clientIp,
              identifier,
              details: 'Kilitli hesaba giriş denemesi engellendi',
            });
            return sendJson(
              res,
              429,
              {
                error: `Çok fazla hatalı şifre denemesi. Güvenlik için ${Math.ceil(acctStatus.retryAfterSec / 60)} dk bekleyin.`,
              },
              { 'Retry-After': String(acctStatus.retryAfterSec) }
            );
          }

          const user = db.findUserByIdentifier(identifier);
          const valid = verifyPassword(password, user ? user.passwordHash : null);

          if (!user || !valid) {
            const acctFail = db.recordAuthFailure(acctLockKey, 'account', accountLockCfg);
            const ipFail = db.recordAuthFailure(ipLockKey, 'ip', ipBanCfg);
            db.logSecurityEvent({
              eventType: acctFail.locked ? 'LOGIN_LOCKED' : ipFail.locked ? 'IP_BANNED' : 'LOGIN_FAIL',
              ip: clientIp,
              identifier,
              details: `Hatalı giriş (hesap #${acctFail.failCount}, ip #${ipFail.failCount})`,
            });
            await applyFailPenalty();
            return sendJson(res, 401, { error: 'Kullanıcı adı/e-posta veya şifre hatalı.' });
          }

          if (user.isDisabled) {
            db.logSecurityEvent({
              eventType: 'LOGIN_BLOCKED_DISABLED',
              ip: clientIp,
              identifier: user.username,
              details: 'Pasif hesapla giriş engellendi',
            });
            return sendJson(res, 403, {
              error: 'Hesabınız yönetici tarafından devre dışı bırakılmış.',
            });
          }

          db.clearLockout(acctLockKey);
          db.touchLogin(user.id);
          db.logSecurityEvent({
            eventType: 'LOGIN_SUCCESS',
            ip: clientIp,
            identifier: user.username,
            details: `Rol: ${user.role}`,
          });

          const token = signJwt(
            { sub: user.id, tv: user.tokenVersion, role: user.role, username: user.username },
            jwtSecret
          );
          const snap = db.getSnapshot(user.id);

          return sendJson(res, 200, {
            token,
            user: toPublicUser({ ...user, lastLoginAt: Date.now() }),
            hasSnapshot: Boolean(snap),
            snapshotUpdatedAt: snap?.updatedAt ?? null,
          });
        }

        // ===================================================================
        // AUTHENTICATED ROUTES
        // ===================================================================
        const authedUser = authenticateFromToken(getBearerToken(req));
        if (!authedUser) {
          return sendJson(res, 401, {
            error: 'Oturum geçersiz veya sonlandırılmış. Tekrar giriş yapın.',
          });
        }

        if (pathname === '/api/auth/me' && method === 'GET') {
          const snap = db.getSnapshot(authedUser.id);
          return sendJson(res, 200, {
            user: toPublicUser(authedUser),
            hasSnapshot: Boolean(snap),
            snapshotUpdatedAt: snap?.updatedAt ?? null,
            snapshotVersion: snap?.version ?? 0,
          });
        }

        // PUT /api/profile (Post-registration profile creation & settings edit)
        if (pathname === '/api/profile' && method === 'PUT') {
          let body;
          try {
            body = await readJsonBody(req, MAX_PROFILE_BODY_BYTES);
          } catch (err) {
            if (err?.message === 'BODY_TOO_LARGE') {
              return sendJson(res, 413, { error: 'Profil fotoğrafı boyutu çok büyük.' });
            }
            return sendJson(res, 400, { error: 'Geçersiz profil verisi.' });
          }

          const displayName = String(body.displayName || '').trim();
          const avatar = String(body.avatar || authedUser.avatar || 'preset:fox').trim();
          const avatarFrame = VALID_AVATAR_FRAMES.has(String(body.avatarFrame || ''))
            ? String(body.avatarFrame)
            : authedUser.avatarFrame || 'frame:none';
          const profileBanner =
            body.profileBanner !== undefined
              ? String(body.profileBanner).trim()
              : authedUser.profileBanner || 'banner:obsidian-ember';
          const profileTheme = VALID_PROFILE_THEMES.has(String(body.profileTheme || ''))
            ? String(body.profileTheme)
            : authedUser.profileTheme || 'orange';
          const statusText =
            body.statusText !== undefined
              ? String(body.statusText).trim().slice(0, 80)
              : authedUser.statusText || '';
          const showcaseQuote =
            body.showcaseQuote !== undefined
              ? String(body.showcaseQuote).trim().slice(0, 180)
              : authedUser.showcaseQuote || '';
          const bio = String(body.bio ?? authedUser.bio ?? '').trim().slice(0, 240);
          const englishLevel = VALID_LEVELS.has(String(body.englishLevel || '').toUpperCase())
            ? String(body.englishLevel).toUpperCase()
            : authedUser.englishLevel || 'B1';

          if (displayName.length < 2 || displayName.length > 32) {
            return sendJson(res, 400, {
              error: 'Görünen isim 2–32 karakter arasında olmalıdır.',
            });
          }

          if (!isValidAvatar(avatar)) {
            return sendJson(res, 400, {
              error: 'Geçersiz profil fotoğrafı formatı. Varsayılan avatar seçin veya JPEG/PNG/WebP yükleyin.',
            });
          }

          if (!isValidProfileBanner(profileBanner)) {
            return sendJson(res, 400, {
              error: 'Geçersiz profil arka planı formatı veya boyutu.',
            });
          }

          const updated = db.updateUserProfile(authedUser.id, {
            displayName,
            avatar,
            avatarFrame,
            profileBanner,
            profileTheme,
            statusText,
            showcaseQuote,
            bio,
            englishLevel,
          });
          return sendJson(res, 200, { user: toPublicUser(updated) });
        }

        // GET /api/users/:id/profile (Public Steam-style profile + stats)
        const publicProfMatch = pathname.match(/^\/api\/users\/([^/]+)\/profile$/);
        if (publicProfMatch && method === 'GET') {
          const targetProfile = db.getPublicProfileWithStats(publicProfMatch[1]);
          if (!targetProfile) {
            return sendJson(res, 404, { error: 'Kullanıcı profili bulunamadı.' });
          }
          return sendJson(res, 200, { profile: targetProfile });
        }

        if (pathname === '/api/auth/logout-all' && method === 'POST') {
          db.revokeAllSessions(authedUser.id);
          db.logSecurityEvent({
            eventType: 'LOGOUT_ALL',
            ip: clientIp,
            identifier: authedUser.username,
            details: 'Tüm cihaz oturumları sonlandırıldı',
          });
          return sendJson(res, 200, { ok: true });
        }

        if (pathname === '/api/auth/change-password' && method === 'POST') {
          let body;
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            return sendJson(res, 400, { error: 'Geçersiz istek gövdesi.' });
          }

          const currentPassword = String(body.currentPassword || '');
          const newPassword = String(body.newPassword || '');

          if (!verifyPassword(currentPassword, authedUser.passwordHash)) {
            await applyFailPenalty();
            return sendJson(res, 401, { error: 'Mevcut şifreniz hatalı.' });
          }

          const pwdErr = validatePasswordStrength(newPassword);
          if (pwdErr) return sendJson(res, 400, { error: pwdErr });

          const nextTv = db.updatePassword(authedUser.id, hashPassword(newPassword));
          db.logSecurityEvent({
            eventType: 'PASSWORD_CHANGED',
            ip: clientIp,
            identifier: authedUser.username,
            details: 'Şifre güncellendi, eski tokenlar iptal edildi',
          });
          const freshToken = signJwt(
            { sub: authedUser.id, tv: nextTv, role: authedUser.role, username: authedUser.username },
            jwtSecret
          );
          return sendJson(res, 200, { ok: true, token: freshToken });
        }

        // DELETE /api/account (Self-service permanent account deletion with password confirmation)
        if (pathname === '/api/account' && method === 'DELETE') {
          let body;
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            return sendJson(res, 400, { error: 'Geçersiz istek gövdesi.' });
          }

          const password = String(body.password || '');
          if (!verifyPassword(password, authedUser.passwordHash)) {
            await applyFailPenalty();
            return sendJson(res, 401, { error: 'Şifreniz hatalı. Hesap silme işlemi iptal edildi.' });
          }

          db.logSecurityEvent({
            eventType: 'ACCOUNT_SELF_DELETED',
            ip: clientIp,
            identifier: authedUser.username,
            details: 'Kullanıcı kendi hesabını kalıcı olarak sildi',
          });
          db.deleteUser(authedUser.id);
          return sendJson(res, 200, { ok: true });
        }

        // ===================================================================
        // SUPPORT TICKETS & BUG REPORTING (Notifies all Admins live!)
        // ===================================================================
        if (pathname === '/api/tickets' && method === 'GET') {
          return sendJson(res, 200, { tickets: db.listUserTickets(authedUser.id) });
        }

        if (pathname === '/api/tickets' && method === 'POST') {
          const trl = nudgeRateLimit(`ticket:${authedUser.id}`);
          if (!trl.allowed) {
            return sendJson(res, 429, {
              error: 'Çok sık destek talebi gönderdiniz. Lütfen birkaç dakika bekleyin.',
            });
          }

          let body;
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            return sendJson(res, 400, { error: 'Geçersiz destek talebi.' });
          }

          const allowedCats = new Set(['bug', 'feature', 'account', 'other']);
          const category = allowedCats.has(String(body.category)) ? String(body.category) : 'bug';
          const subject = String(body.subject || '').trim();
          const message = String(body.message || '').trim();

          if (subject.length < 3 || subject.length > 100) {
            return sendJson(res, 400, { error: 'Konu başlığı 3–100 karakter olmalıdır.' });
          }
          if (message.length < 8 || message.length > 1500) {
            return sendJson(res, 400, { error: 'Açıklama 8–1500 karakter olmalıdır.' });
          }

          const ticket = db.createSupportTicket({
            userId: authedUser.id,
            category,
            subject,
            message,
          });

          // Notify every Admin via persistent Notification + Real-Time SSE!
          const senderName = authedUser.displayName || authedUser.username;
          const catTr =
            category === 'bug'
              ? 'Hata Bildirimi'
              : category === 'feature'
                ? 'Öneri'
                : category === 'account'
                  ? 'Hesap Sorunu'
                  : 'Destek';

          for (const adminId of db.listAdminUserIds()) {
            const notif = db.createNotification({
              userId: adminId,
              type: 'support_ticket',
              fromUserId: authedUser.id,
              title: `Yeni ${catTr}: ${subject}`,
              body: `${senderName} (@${authedUser.username}): ${message.slice(0, 100)}`,
            });
            pushSseToUser(adminId, 'notification', notif);
          }

          return sendJson(res, 201, { ticket });
        }

        // ===================================================================
        // FRIENDS & USER SEARCH ROUTES
        // ===================================================================
        if (pathname === '/api/users/search' && method === 'GET') {
          const q = (url.searchParams.get('q') || '').trim();
          if (q.length < 1) return sendJson(res, 200, { users: [] });
          const users = db.searchUsers(authedUser.id, q);
          return sendJson(res, 200, { users });
        }

        if (pathname === '/api/friends' && method === 'GET') {
          const list = db.listUserFriendships(authedUser.id);
          return sendJson(res, 200, {
            friends: list.filter((f) => f.status === 'accepted'),
            incoming: list.filter((f) => f.status === 'pending' && f.direction === 'incoming'),
            outgoing: list.filter((f) => f.status === 'pending' && f.direction === 'outgoing'),
          });
        }

        if (pathname === '/api/friends/request' && method === 'POST') {
          let body;
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            return sendJson(res, 400, { error: 'Geçersiz istek.' });
          }

          const targetId = String(body.targetUserId || '').trim();
          const targetUsername = String(body.username || '').trim();
          const target = targetId
            ? db.findUserById(targetId)
            : targetUsername
              ? db.findUserByIdentifier(targetUsername)
              : null;

          if (!target || target.isDisabled) {
            return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
          }
          if (target.id === authedUser.id) {
            return sendJson(res, 400, { error: 'Kendinize arkadaşlık isteği gönderemezsiniz.' });
          }

          const existing = db.findFriendshipBetween(authedUser.id, target.id);
          if (existing) {
            return sendJson(res, 409, {
              error:
                existing.status === 'accepted'
                  ? 'Bu kullanıcıyla zaten arkadaşsınız.'
                  : 'Bu kullanıcıyla bekleyen bir arkadaşlık isteği zaten var.',
            });
          }

          const fr = db.createFriendRequest(authedUser.id, target.id);
          const senderName = authedUser.displayName || authedUser.username;
          const notif = db.createNotification({
            userId: target.id,
            type: 'friend_request',
            fromUserId: authedUser.id,
            title: 'Yeni Arkadaşlık İsteği',
            body: `${senderName} (@${authedUser.username}) seni arkadaş olarak eklemek istiyor.`,
          });
          pushSseToUser(target.id, 'notification', notif);
          pushSseToUser(target.id, 'friends_updated', { reason: 'request' });

          return sendJson(res, 201, { friendship: fr });
        }

        const frAcceptMatch = pathname.match(/^\/api\/friends\/([^/]+)\/accept$/);
        if (frAcceptMatch && method === 'POST') {
          const fr = db.findFriendshipById(frAcceptMatch[1]);
          if (!fr || fr.addressee_id !== authedUser.id || fr.status !== 'pending') {
            return sendJson(res, 404, { error: 'Bekleyen arkadaşlık isteği bulunamadı.' });
          }
          db.acceptFriendRequest(fr.id);
          const accepterName = authedUser.displayName || authedUser.username;
          const notif = db.createNotification({
            userId: fr.requester_id,
            type: 'friend_accepted',
            fromUserId: authedUser.id,
            title: 'Arkadaşlık İsteği Kabul Edildi',
            body: `${accepterName} (@${authedUser.username}) artık arkadaşın! İngilizce sohbete başlayabilirsiniz.`,
          });
          pushSseToUser(fr.requester_id, 'notification', notif);
          pushSseToUser(fr.requester_id, 'friends_updated', { reason: 'accepted' });
          return sendJson(res, 200, { ok: true });
        }

        const frNudgeMatch = pathname.match(/^\/api\/friends\/([^/]+)\/nudge$/);
        if (frNudgeMatch && method === 'POST') {
          const nrl = nudgeRateLimit(`nudge:${authedUser.id}`);
          if (!nrl.allowed) {
            return sendJson(res, 429, { error: 'Çok sık hatırlatma gönderdiniz, biraz bekleyin.' });
          }
          const targetId = frNudgeMatch[1];
          const fr = db.findFriendshipBetween(authedUser.id, targetId);
          if (!fr || fr.status !== 'accepted') {
            return sendJson(res, 403, { error: 'Yalnızca arkadaşlarınıza bildirim gönderebilirsiniz.' });
          }
          let body = {};
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            // optional body
          }
          const customNote = String(body.message || '').trim().slice(0, 120);
          const senderName = authedUser.displayName || authedUser.username;
          const notif = db.createNotification({
            userId: targetId,
            type: 'poke',
            fromUserId: authedUser.id,
            title: `${senderName} seni dürttü!`,
            body: customNote || 'Bugünkü İngilizce tekrarını unutma! Hadi birlikte çalışalım.',
          });
          pushSseToUser(targetId, 'notification', notif);
          return sendJson(res, 200, { ok: true });
        }

        const frDeleteMatch = pathname.match(/^\/api\/friends\/([^/]+)$/);
        if (frDeleteMatch && method === 'DELETE') {
          const fr = db.findFriendshipById(frDeleteMatch[1]);
          if (
            !fr ||
            (fr.requester_id !== authedUser.id && fr.addressee_id !== authedUser.id)
          ) {
            return sendJson(res, 404, { error: 'Arkadaşlık kaydı bulunamadı.' });
          }
          const peerId = fr.requester_id === authedUser.id ? fr.addressee_id : fr.requester_id;
          db.deleteFriendship(fr.id);
          pushSseToUser(peerId, 'friends_updated', { reason: 'removed' });
          return sendJson(res, 200, { ok: true });
        }

        // ===================================================================
        // NOTIFICATIONS ROUTES
        // ===================================================================
        if (pathname === '/api/notifications' && method === 'GET') {
          return sendJson(res, 200, db.listNotifications(authedUser.id));
        }

        if (pathname === '/api/notifications/read' && method === 'POST') {
          let body = {};
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            // optional
          }
          if (body.id) {
            db.markNotificationRead(String(body.id), authedUser.id);
          } else {
            db.markAllNotificationsRead(authedUser.id);
          }
          return sendJson(res, 200, { ok: true });
        }

        // ===================================================================
        // ENGLISH CHAT ROUTES (Global Lounge + Friend DMs)
        // ===================================================================
        if (pathname === '/api/chat/messages' && method === 'GET') {
          const peerId = url.searchParams.get('peerId');
          let roomId = 'global';
          if (peerId) {
            const fr = db.findFriendshipBetween(authedUser.id, peerId);
            if (!fr || fr.status !== 'accepted') {
              return sendJson(res, 403, { error: 'Özel mesaj için arkadaş olmalısınız.' });
            }
            roomId = makeDmRoomId(authedUser.id, peerId);
          }
          const messages = db.listChatMessages(roomId, 80);
          return sendJson(res, 200, { roomId, messages });
        }

        if (pathname === '/api/chat/messages' && method === 'POST') {
          const crl = chatRateLimit(`chat:${authedUser.id}`);
          if (!crl.allowed) {
            return sendJson(res, 429, { error: 'Çok hızlı mesaj gönderiyorsunuz.' });
          }

          let body;
          try {
            body = await readJsonBody(req, MAX_CHAT_BODY_BYTES);
          } catch (err) {
            if (err?.message === 'BODY_TOO_LARGE') {
              return sendJson(res, 413, { error: 'Görsel boyutu çok büyük (maks. 2 MB).' });
            }
            return sendJson(res, 400, { error: 'Geçersiz mesaj.' });
          }

          const content = String(body.content || '').trim();
          const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
          const peerId = body.peerId ? String(body.peerId).trim() : null;

          if (!content && !imageUrl) {
            return sendJson(res, 400, { error: 'Mesaj metni veya görsel zorunludur.' });
          }
          if (content.length > 600) {
            return sendJson(res, 400, { error: 'Mesaj en fazla 600 karakter olabilir.' });
          }
          if (content) {
            const engCheck = validateEnglishOnlyMessage(content);
            if (!engCheck.ok) {
              return sendJson(res, 400, {
                code: 'ENGLISH_ONLY',
                error:
                  'English only! Chat messages must be written in English. / Sohbette sadece İngilizce konuşulur.',
              });
            }
          }
          if (imageUrl && !isValidChatImage(imageUrl)) {
            return sendJson(res, 400, {
              error: 'Geçersiz görsel formatı veya boyutu. Yalnızca sıkıştırılmış JPEG/PNG/WebP desteklenir.',
            });
          }

          let roomId = 'global';
          if (peerId) {
            const fr = db.findFriendshipBetween(authedUser.id, peerId);
            if (!fr || fr.status !== 'accepted') {
              return sendJson(res, 403, { error: 'Özel mesaj için arkadaş olmalısınız.' });
            }
            roomId = makeDmRoomId(authedUser.id, peerId);
          }

          const msg = db.createChatMessage({
            roomId,
            senderId: authedUser.id,
            content,
            imageUrl,
          });

          if (peerId) {
            pushSseToUser(peerId, 'chat_message', msg);
            pushSseToUser(authedUser.id, 'chat_message', msg);
            const senderName = authedUser.displayName || authedUser.username;
            const notifPreview = imageUrl
              ? content
                ? `[Görsel] ${content}`
                : '[Görsel gönderdi]'
              : content;
            const notif = db.createNotification({
              userId: peerId,
              type: 'chat_message',
              fromUserId: authedUser.id,
              title: `${senderName} mesaj gönderdi`,
              body: notifPreview.length > 90 ? `${notifPreview.slice(0, 87)}...` : notifPreview,
            });
            pushSseToUser(peerId, 'notification', notif);
          } else {
            broadcastSse('chat_message', msg);
          }

          return sendJson(res, 201, { message: msg });
        }

        // DELETE /api/chat/messages/:id (Admin moderation OR sender deleting own message)
        const chatDelMatch = pathname.match(/^\/api\/chat\/messages\/([^/]+)$/);
        if (chatDelMatch && method === 'DELETE') {
          const msg = db.getChatMessageById(chatDelMatch[1]);
          if (!msg) return sendJson(res, 404, { error: 'Mesaj bulunamadı.' });
          if (authedUser.role !== 'admin' && msg.senderId !== authedUser.id) {
            return sendJson(res, 403, { error: 'Bu mesajı silme yetkiniz yok.' });
          }

          db.deleteChatMessage(msg.id);
          if (authedUser.role === 'admin' && msg.senderId !== authedUser.id) {
            db.logSecurityEvent({
              eventType: 'ADMIN_CHAT_DELETED',
              ip: clientIp,
              identifier: authedUser.username,
              details: `Mesaj silindi (${msg.roomId})`,
            });
          }

          broadcastSse('chat_message_deleted', { id: msg.id, roomId: msg.roomId });
          return sendJson(res, 200, { ok: true, id: msg.id });
        }

        // ===================================================================
        // ENGLISH-ONLY SOCIAL FEED ROUTES (Posts, Likes & Comments)
        // ===================================================================
        if (pathname === '/api/feed/posts' && method === 'GET') {
          return sendJson(res, 200, { posts: db.listFeedPosts(authedUser.id, 50) });
        }

        if (pathname === '/api/feed/posts' && method === 'POST') {
          const frl = chatRateLimit(`feed:${authedUser.id}`);
          if (!frl.allowed) {
            return sendJson(res, 429, { error: 'Çok hızlı paylaşım yapıyorsunuz.' });
          }
          let body;
          try {
            body = await readJsonBody(req, MAX_CHAT_BODY_BYTES);
          } catch (err) {
            if (err?.message === 'BODY_TOO_LARGE') {
              return sendJson(res, 413, { error: 'Görsel boyutu çok büyük (maks. 2 MB).' });
            }
            return sendJson(res, 400, { error: 'Geçersiz paylaşım verisi.' });
          }

          const content = String(body.content || '').trim();
          const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
          const category = VALID_FEED_CATEGORIES.has(String(body.category || ''))
            ? String(body.category)
            : 'daily';

          if (!content && !imageUrl) {
            return sendJson(res, 400, { error: 'Paylaşım metni veya görsel zorunludur.' });
          }
          if (content.length > 800) {
            return sendJson(res, 400, { error: 'Paylaşım en fazla 800 karakter olabilir.' });
          }
          if (content) {
            const engCheck = validateEnglishOnlyMessage(content);
            if (!engCheck.ok) {
              return sendJson(res, 400, {
                code: 'ENGLISH_ONLY',
                error:
                  'English only! Social feed posts must be written in English for practice.',
              });
            }
          }
          if (imageUrl && !isValidChatImage(imageUrl)) {
            return sendJson(res, 400, {
              error: 'Geçersiz görsel formatı. Yalnızca JPEG/PNG/WebP desteklenir.',
            });
          }

          const post = db.createFeedPost({
            authorId: authedUser.id,
            category,
            content,
            imageUrl,
          });
          broadcastSse('feed_updated', { type: 'post_created', postId: post.id });
          return sendJson(res, 201, { post });
        }

        const feedPostDelMatch = pathname.match(/^\/api\/feed\/posts\/([^/]+)$/);
        if (feedPostDelMatch && method === 'DELETE') {
          const post = db.getFeedPostById(feedPostDelMatch[1]);
          if (!post) return sendJson(res, 404, { error: 'Paylaşım bulunamadı.' });
          if (authedUser.role !== 'admin' && post.authorId !== authedUser.id) {
            return sendJson(res, 403, { error: 'Bu paylaşımı silme yetkiniz yok.' });
          }
          db.deleteFeedPost(post.id);
          broadcastSse('feed_updated', { type: 'post_deleted', postId: post.id });
          return sendJson(res, 200, { ok: true, id: post.id });
        }

        const feedLikeMatch = pathname.match(/^\/api\/feed\/posts\/([^/]+)\/like$/);
        if (feedLikeMatch && method === 'POST') {
          const post = db.getFeedPostById(feedLikeMatch[1]);
          if (!post) return sendJson(res, 404, { error: 'Paylaşım bulunamadı.' });
          const result = db.toggleFeedLike(post.id, authedUser.id);
          if (result.liked && post.authorId !== authedUser.id) {
            const senderName = authedUser.displayName || authedUser.username;
            const notif = db.createNotification({
              userId: post.authorId,
              type: 'feed_like',
              fromUserId: authedUser.id,
              title: `${senderName} gönderini beğendi`,
              body: post.content ? post.content.slice(0, 80) : '[Görsel gönderi]',
            });
            pushSseToUser(post.authorId, 'notification', notif);
          }
          return sendJson(res, 200, result);
        }

        const feedCommentMatch = pathname.match(/^\/api\/feed\/posts\/([^/]+)\/comments$/);
        if (feedCommentMatch && method === 'POST') {
          const post = db.getFeedPostById(feedCommentMatch[1]);
          if (!post) return sendJson(res, 404, { error: 'Paylaşım bulunamadı.' });
          let body;
          try {
            body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
          } catch {
            return sendJson(res, 400, { error: 'Geçersiz yorum.' });
          }
          const content = String(body.content || '').trim();
          if (!content || content.length > 400) {
            return sendJson(res, 400, { error: 'Yorum 1–400 karakter arasında olmalıdır.' });
          }
          const engCheck = validateEnglishOnlyMessage(content);
          if (!engCheck.ok) {
            return sendJson(res, 400, {
              code: 'ENGLISH_ONLY',
              error: 'English only! Comments must be written in English.',
            });
          }
          const comment = db.createFeedComment({
            postId: post.id,
            authorId: authedUser.id,
            content,
          });
          if (post.authorId !== authedUser.id) {
            const senderName = authedUser.displayName || authedUser.username;
            const notif = db.createNotification({
              userId: post.authorId,
              type: 'feed_comment',
              fromUserId: authedUser.id,
              title: `${senderName} gönderine yorum yaptı`,
              body: content.slice(0, 90),
            });
            pushSseToUser(post.authorId, 'notification', notif);
          }
          broadcastSse('feed_updated', { type: 'comment_created', postId: post.id });
          return sendJson(res, 201, { comment });
        }

        const feedCommentDelMatch = pathname.match(/^\/api\/feed\/comments\/([^/]+)$/);
        if (feedCommentDelMatch && method === 'DELETE') {
          const cmt = db.getFeedCommentById(feedCommentDelMatch[1]);
          if (!cmt) return sendJson(res, 404, { error: 'Yorum bulunamadı.' });
          if (authedUser.role !== 'admin' && cmt.authorId !== authedUser.id) {
            return sendJson(res, 403, { error: 'Bu yorumu silme yetkiniz yok.' });
          }
          db.deleteFeedComment(cmt.id);
          broadcastSse('feed_updated', { type: 'comment_deleted', postId: cmt.postId });
          return sendJson(res, 200, { ok: true, id: cmt.id });
        }

        // ===================================================================
        // ADMIN PANEL ROUTES
        // ===================================================================
        if (pathname.startsWith('/api/admin/')) {
          if (authedUser.role !== 'admin') {
            db.logSecurityEvent({
              eventType: 'ADMIN_ACCESS_DENIED',
              ip: clientIp,
              identifier: authedUser.username,
              details: `Yetkisiz admin erişimi: ${method} ${pathname}`,
            });
            return sendJson(res, 403, { error: 'Bu işlem için yönetici (Admin) yetkisi gereklidir.' });
          }

          if (pathname === '/api/admin/overview' && method === 'GET') {
            const users = db.listAllUsersWithStats();
            const invites = db.listInviteCodes();
            const lockouts = db.listActiveLockouts();
            const events = db.listSecurityEvents(60);
            const tickets = db.listAllTickets();
            const failed24h = db.countFailedAttemptsLast24h();

            return sendJson(res, 200, {
              stats: {
                totalUsers: users.length,
                activeUsers: users.filter((u) => !u.isDisabled).length,
                disabledUsers: users.filter((u) => u.isDisabled).length,
                totalSyncedCards: users.reduce((sum, u) => sum + u.cardsCount, 0),
                totalSyncedNotes: users.reduce((sum, u) => sum + u.notesCount, 0),
                activeLockouts: lockouts.length,
                failedAttempts24h: failed24h,
                openTickets: tickets.filter((t) => t.status !== 'resolved').length,
              },
              users,
              invites,
              lockouts,
              events,
              tickets,
            });
          }

          // PATCH /api/admin/tickets/:id (reply / update status -> notifies user!)
          const ticketPatchMatch = pathname.match(/^\/api\/admin\/tickets\/([^/]+)$/);
          if (ticketPatchMatch && method === 'PATCH') {
            const targetTicket = db.getTicketById(ticketPatchMatch[1]);
            if (!targetTicket) return sendJson(res, 404, { error: 'Ticket bulunamadı.' });

            let body;
            try {
              body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
            } catch {
              return sendJson(res, 400, { error: 'Geçersiz istek.' });
            }

            const validStatuses = new Set(['open', 'in_progress', 'resolved']);
            const nextStatus = validStatuses.has(String(body.status))
              ? String(body.status)
              : targetTicket.status;
            const nextReply =
              body.adminReply !== undefined
                ? String(body.adminReply).trim().slice(0, 1500)
                : targetTicket.adminReply;

            const updated = db.updateSupportTicket(targetTicket.id, {
              status: nextStatus,
              adminReply: nextReply,
            });

            const notif = db.createNotification({
              userId: targetTicket.userId,
              type: 'support_reply',
              fromUserId: authedUser.id,
              title: `Destek Talebin Güncellendi: ${targetTicket.subject}`,
              body:
                nextReply ||
                (nextStatus === 'resolved'
                  ? 'Talebin çözüldü olarak işaretlendi.'
                  : 'Talebin inceleniyor.'),
            });
            pushSseToUser(targetTicket.userId, 'notification', notif);

            return sendJson(res, 200, { ticket: updated });
          }

          const userPatchMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
          if (userPatchMatch && method === 'PATCH') {
            const targetId = userPatchMatch[1];
            const target = db.findUserById(targetId);
            if (!target) return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });

            let body;
            try {
              body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
            } catch {
              return sendJson(res, 400, { error: 'Geçersiz istek gövdesi.' });
            }

            const nextRole =
              body.role === 'admin' || body.role === 'user' ? body.role : target.role;
            const nextDisabled =
              typeof body.isDisabled === 'boolean' ? body.isDisabled : target.isDisabled;

            if (target.id === authedUser.id && (nextRole !== 'admin' || nextDisabled)) {
              return sendJson(res, 400, {
                error: 'Kendi admin yetkinizi kaldıramaz veya kendi hesabınızı devre dışı bırakamazsınız.',
              });
            }

            const updated = db.updateUserAdminFields(target.id, {
              role: nextRole,
              isDisabled: nextDisabled,
            });
            db.logSecurityEvent({
              eventType: nextDisabled ? 'USER_DISABLED' : 'USER_UPDATED',
              ip: clientIp,
              identifier: target.username,
              details: `Admin @${authedUser.username}: role=${nextRole}, disabled=${nextDisabled}`,
            });
            return sendJson(res, 200, { user: toPublicUser(updated) });
          }

          const userLogoutMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/logout$/);
          if (userLogoutMatch && method === 'POST') {
            const target = db.findUserById(userLogoutMatch[1]);
            if (!target) return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
            db.revokeAllSessions(target.id);
            db.logSecurityEvent({
              eventType: 'ADMIN_FORCE_LOGOUT',
              ip: clientIp,
              identifier: target.username,
              details: `Admin @${authedUser.username} tüm oturumları sonlandırdı`,
            });
            return sendJson(res, 200, { ok: true });
          }

          if (userPatchMatch && method === 'DELETE') {
            const targetId = userPatchMatch[1];
            if (targetId === authedUser.id) {
              return sendJson(res, 400, { error: 'Kendi hesabınızı admin panelinden silemezsiniz.' });
            }
            const target = db.findUserById(targetId);
            if (!target) return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
            db.deleteUser(targetId);
            db.logSecurityEvent({
              eventType: 'USER_DELETED',
              ip: clientIp,
              identifier: target.username,
              details: `Admin @${authedUser.username} tarafından silindi`,
            });
            return sendJson(res, 200, { ok: true });
          }

          if (pathname === '/api/admin/invites' && method === 'POST') {
            let body;
            try {
              body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
            } catch {
              return sendJson(res, 400, { error: 'Geçersiz istek gövdesi.' });
            }
            const normalized = normalizeInviteCode(body.code || '');
            if (normalized.length < 4 || normalized.length > 32 || !/^[A-Z0-9_-]+$/.test(normalized)) {
              return sendJson(res, 400, {
                error: 'Davet kodu 4–32 karakter (harf, rakam, _ veya -) olmalıdır.',
              });
            }
            const maxUses =
              body.maxUses === null || body.maxUses === undefined || body.maxUses === ''
                ? null
                : Math.max(1, Math.floor(Number(body.maxUses)));

            try {
              const created = db.createInviteCode({
                code: normalized,
                label: String(body.label || '').slice(0, 60),
                maxUses: Number.isFinite(maxUses) ? maxUses : null,
              });
              db.logSecurityEvent({
                eventType: 'INVITE_CREATED',
                ip: clientIp,
                identifier: authedUser.username,
                details: `Yeni kod: ${created.code} (limit: ${created.maxUses ?? 'sınırsız'})`,
              });
              return sendJson(res, 201, { invite: created });
            } catch {
              return sendJson(res, 409, { error: 'Bu davet kodu zaten mevcut.' });
            }
          }

          const inviteMatch = pathname.match(/^\/api\/admin\/invites\/([^/]+)$/);
          if (inviteMatch && method === 'PATCH') {
            let body;
            try {
              body = await readJsonBody(req, MAX_AUTH_BODY_BYTES);
            } catch {
              return sendJson(res, 400, { error: 'Geçersiz istek gövdesi.' });
            }
            const updated = db.setInviteCodeActive(inviteMatch[1], Boolean(body.isActive));
            if (!updated) return sendJson(res, 404, { error: 'Davet kodu bulunamadı.' });
            return sendJson(res, 200, { ok: true });
          }

          if (inviteMatch && method === 'DELETE') {
            db.deleteInviteCode(inviteMatch[1]);
            return sendJson(res, 200, { ok: true });
          }

          const lockMatch = pathname.match(/^\/api\/admin\/lockouts\/(.+)$/);
          if (lockMatch && method === 'DELETE') {
            const key = decodeURIComponent(lockMatch[1]);
            db.clearLockout(key);
            db.logSecurityEvent({
              eventType: 'LOCKOUT_CLEARED',
              ip: clientIp,
              identifier: authedUser.username,
              details: `Kilit kaldırıldı: ${key}`,
            });
            return sendJson(res, 200, { ok: true });
          }

          return sendJson(res, 404, { error: 'Admin uç noktası bulunamadı.' });
        }

        // ===================================================================
        // SYNC ROUTES
        // ===================================================================
        const srl = syncRateLimit(`sync:${authedUser.id}`);
        if (!srl.allowed) {
          return sendJson(
            res,
            429,
            { error: 'Senkronizasyon hız sınırı aşıldı. Kısa süre sonra tekrar deneyin.' },
            { 'Retry-After': String(srl.retryAfterSec) }
          );
        }

        if (pathname === '/api/sync' && method === 'GET') {
          const snap = db.getSnapshot(authedUser.id);
          return sendJson(res, 200, {
            snapshot: snap?.payload ?? null,
            updatedAt: snap?.updatedAt ?? null,
            version: snap?.version ?? 0,
          });
        }

        if (pathname === '/api/sync' && method === 'PUT') {
          let body;
          try {
            body = await readJsonBody(req, MAX_SYNC_BODY_BYTES);
          } catch (err) {
            if (err?.message === 'BODY_TOO_LARGE') {
              return sendJson(res, 413, { error: 'Yedek boyutu çok büyük (maks. 25 MB).' });
            }
            return sendJson(res, 400, { error: 'Geçersiz JSON verisi.' });
          }

          const snapshot = body.snapshot ?? body;
          const validationErr = validateSyncSnapshot(snapshot);
          if (validationErr) return sendJson(res, 400, { error: validationErr });

          const meta = db.saveSnapshot(authedUser.id, snapshot);
          return sendJson(res, 200, {
            ok: true,
            updatedAt: meta.updatedAt,
            version: meta.version,
          });
        }

        return sendJson(res, 404, { error: 'API uç noktası bulunamadı.' });
      }

      // =====================================================================
      // STATIC BUILT PWA SERVING (dist/)
      // =====================================================================
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, getBaseSecurityHeaders(false));
        res.end();
        return;
      }

      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const resolvedPath = path.resolve(distDir, relPath);
      const safeDistRoot = path.resolve(distDir);

      if (resolvedPath !== safeDistRoot && !resolvedPath.startsWith(safeDistRoot + path.sep)) {
        res.writeHead(403, getBaseSecurityHeaders(false));
        res.end('Forbidden');
        return;
      }

      let fileToServe = resolvedPath;
      if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
        fileToServe = path.join(safeDistRoot, 'index.html');
      }

      if (!fs.existsSync(fileToServe)) {
        res.writeHead(503, {
          ...getBaseSecurityHeaders(false),
          'Content-Type': 'text/plain; charset=utf-8',
        });
        res.end('LexiCore frontend derlemesi (dist/) bulunamadı. Önce "npm run build" çalıştırın.');
        return;
      }

      const ext = path.extname(fileToServe).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const baseName = path.basename(fileToServe);
      const isHtml = ext === '.html';

      let cacheControl = 'public, max-age=3600';
      if (baseName === 'sw.js' || isHtml) {
        cacheControl = 'no-cache, no-store, must-revalidate';
      } else if (pathname.startsWith('/assets/')) {
        cacheControl = 'public, max-age=31536000, immutable';
      }

      const stat = fs.statSync(fileToServe);
      res.writeHead(200, {
        ...getBaseSecurityHeaders(isHtml),
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Cache-Control': cacheControl,
      });

      if (method === 'HEAD') {
        res.end();
        return;
      }

      fs.createReadStream(fileToServe).pipe(res);
    } catch (err) {
      console.error('[LexiCore Server Error]', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'Sunucu hatası oluştu.' });
      }
    }
  });

  // Note: SSE connections stay open, so requestTimeout must be 0 (keep headersTimeout strict!)
  server.requestTimeout = 0;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;

  return {
    server,
    db,
    close() {
      clearInterval(sseHeartbeat);
      for (const clients of sseClients.values()) {
        for (const res of clients) {
          try {
            res.end();
          } catch {
            // ignore
          }
        }
      }
      sseClients.clear();
      return new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      });
    },
  };
}

const isDirectRun =
  (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) ||
  (process.env.pm_id !== undefined && !process.env.VITEST);

if (isDirectRun) {
  // Load .env automatically when running standalone outside Docker
  const envPath = path.join(ROOT_DIR, '.env');
  if (fs.existsSync(envPath)) {
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim();
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  }

  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '0.0.0.0';
  const { server } = createAppServer();
  server.listen(port, host, () => {
    console.log(`LexiCore VPS server running on http://${host}:${port}`);
    console.log('Profile, Friends, Notifications, English Chat, Tickets, SSE & Admin API active.');
  });
}
