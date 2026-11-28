import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { normalizeInviteCode } from './auth.mjs';

export function createDatabase(dbPath, options = {}) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      invite_code TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_disabled INTEGER NOT NULL DEFAULT 0,
      token_version INTEGER NOT NULL DEFAULT 1,
      display_name TEXT NOT NULL DEFAULT '',
      avatar TEXT NOT NULL DEFAULT 'preset:fox',
      avatar_frame TEXT NOT NULL DEFAULT 'frame:none',
      profile_banner TEXT NOT NULL DEFAULT 'banner:obsidian-ember',
      profile_theme TEXT NOT NULL DEFAULT 'orange',
      status_text TEXT NOT NULL DEFAULT '',
      showcase_quote TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      english_level TEXT NOT NULL DEFAULT 'B1',
      profile_completed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_login_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS user_snapshots (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      payload_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      version INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS invite_codes (
      code TEXT PRIMARY KEY,
      label TEXT NOT NULL DEFAULT '',
      max_uses INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_lockouts (
      key TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      fail_count INTEGER NOT NULL DEFAULT 0,
      first_fail_at INTEGER NOT NULL,
      locked_until INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS security_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      ip TEXT NOT NULL,
      identifier TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS friendships (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(requester_id, addressee_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      from_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT 'bug',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      admin_reply TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feed_posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT 'daily',
      content TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feed_likes (
      post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS feed_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_security_events_created ON security_events(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_chat_room_created ON chat_messages(room_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tickets_created ON support_tickets(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_posts_created ON feed_posts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_comments_post ON feed_comments(post_id, created_at ASC);
  `);

  // Safe migrations for existing DBs
  const cols = db.prepare(`PRAGMA table_info(users)`).all();
  const colNames = new Set(cols.map((c) => c.name));
  const migrations = [
    ['token_version', `ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;`],
    ['role', `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';`],
    ['is_disabled', `ALTER TABLE users ADD COLUMN is_disabled INTEGER NOT NULL DEFAULT 0;`],
    ['display_name', `ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT '';`],
    ['avatar', `ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT 'preset:fox';`],
    ['avatar_frame', `ALTER TABLE users ADD COLUMN avatar_frame TEXT NOT NULL DEFAULT 'frame:none';`],
    ['profile_banner', `ALTER TABLE users ADD COLUMN profile_banner TEXT NOT NULL DEFAULT 'banner:obsidian-ember';`],
    ['profile_theme', `ALTER TABLE users ADD COLUMN profile_theme TEXT NOT NULL DEFAULT 'orange';`],
    ['status_text', `ALTER TABLE users ADD COLUMN status_text TEXT NOT NULL DEFAULT '';`],
    ['showcase_quote', `ALTER TABLE users ADD COLUMN showcase_quote TEXT NOT NULL DEFAULT '';`],
    ['bio', `ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT '';`],
    ['english_level', `ALTER TABLE users ADD COLUMN english_level TEXT NOT NULL DEFAULT 'B1';`],
    ['profile_completed', `ALTER TABLE users ADD COLUMN profile_completed INTEGER NOT NULL DEFAULT 0;`],
  ];
  for (const [name, sql] of migrations) {
    if (!colNames.has(name)) db.exec(sql);
  }

  const chatCols = db.prepare(`PRAGMA table_info(chat_messages)`).all();
  const chatColNames = new Set(chatCols.map((c) => c.name));
  if (!chatColNames.has('image_url')) {
    db.exec(`ALTER TABLE chat_messages ADD COLUMN image_url TEXT NOT NULL DEFAULT '';`);
  }

  // Seed default invite codes
  const seedInviteSource =
    options.inviteCodes || process.env.INVITE_CODES || 'LEXİCORE2027';
  const seedCodes = Array.from(
    new Set(
      (Array.isArray(seedInviteSource)
        ? seedInviteSource
        : String(seedInviteSource).split(',')
      )
        .map(normalizeInviteCode)
        .filter(Boolean)
    )
  );

  const insertSeedInviteStmt = db.prepare(`
    INSERT OR IGNORE INTO invite_codes (code, label, max_uses, used_count, is_active, created_at)
    VALUES (?, ?, NULL, 0, 1, ?)
  `);
  const nowSeed = Date.now();
  for (const code of seedCodes) {
    insertSeedInviteStmt.run(code, 'Varsayılan Davet Kodu', nowSeed);
  }

  const USER_COLS = `id, username, email, password_hash, invite_code, role, is_disabled, token_version, display_name, avatar, avatar_frame, profile_banner, profile_theme, status_text, showcase_quote, bio, english_level, profile_completed, created_at, last_login_at`;

  const insertUserStmt = db.prepare(`
    INSERT INTO users (id, username, email, password_hash, invite_code, role, is_disabled, token_version, display_name, avatar, avatar_frame, profile_banner, profile_theme, status_text, showcase_quote, bio, english_level, profile_completed, created_at, last_login_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, 1, '', 'preset:fox', 'frame:none', 'banner:obsidian-ember', 'orange', '', '', '', 'B1', 0, ?, ?)
  `);

  const findByEmailOrUsernameStmt = db.prepare(`
    SELECT ${USER_COLS} FROM users WHERE email = ? OR username = ? LIMIT 1
  `);

  const findByIdStmt = db.prepare(`
    SELECT ${USER_COLS} FROM users WHERE id = ? LIMIT 1
  `);

  const updateProfileStmt = db.prepare(`
    UPDATE users
    SET display_name = ?, avatar = ?, avatar_frame = ?, profile_banner = ?, profile_theme = ?, status_text = ?, showcase_quote = ?, bio = ?, english_level = ?, profile_completed = 1
    WHERE id = ?
  `);

  const searchUsersStmt = db.prepare(`
    SELECT id, username, display_name, avatar, avatar_frame, profile_banner, profile_theme, status_text, showcase_quote, bio, english_level, last_login_at
    FROM users
    WHERE is_disabled = 0 AND id != ?
      AND (username LIKE ? OR display_name LIKE ?)
    ORDER BY last_login_at DESC
    LIMIT 20
  `);

  const listUsersStmt = db.prepare(`
    SELECT
      u.id, u.username, u.email, u.invite_code, u.role, u.is_disabled,
      u.display_name, u.avatar, u.english_level, u.profile_completed,
      u.created_at, u.last_login_at,
      s.updated_at AS snapshot_updated_at, s.version AS snapshot_version, s.payload_json AS snapshot_payload
    FROM users u
    LEFT JOIN user_snapshots s ON s.user_id = u.id
    ORDER BY u.created_at DESC
  `);

  const updateLoginStmt = db.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`);
  const bumpTokenVersionStmt = db.prepare(
    `UPDATE users SET token_version = token_version + 1 WHERE id = ?`
  );
  const updatePasswordStmt = db.prepare(
    `UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?`
  );
  const updateUserAdminFieldsStmt = db.prepare(`
    UPDATE users
    SET role = ?, is_disabled = ?, token_version = CASE WHEN ? = 1 THEN token_version + 1 ELSE token_version END
    WHERE id = ?
  `);
  const deleteUserStmt = db.prepare(`DELETE FROM users WHERE id = ?`);

  const getSnapshotStmt = db.prepare(`
    SELECT user_id, payload_json, updated_at, version FROM user_snapshots WHERE user_id = ? LIMIT 1
  `);
  const upsertSnapshotStmt = db.prepare(`
    INSERT INTO user_snapshots (user_id, payload_json, updated_at, version)
    VALUES (?, ?, ?, 1)
    ON CONFLICT(user_id) DO UPDATE SET
      payload_json = excluded.payload_json,
      updated_at = excluded.updated_at,
      version = user_snapshots.version + 1
  `);
  const countUsersStmt = db.prepare(`SELECT COUNT(*) AS cnt FROM users`);

  // Invite codes
  const getInviteStmt = db.prepare(`
    SELECT code, label, max_uses, used_count, is_active, created_at FROM invite_codes WHERE code = ? LIMIT 1
  `);
  const listInvitesStmt = db.prepare(`
    SELECT code, label, max_uses, used_count, is_active, created_at FROM invite_codes ORDER BY created_at DESC
  `);
  const createInviteStmt = db.prepare(`
    INSERT INTO invite_codes (code, label, max_uses, used_count, is_active, created_at) VALUES (?, ?, ?, 0, 1, ?)
  `);
  const incrementInviteUseStmt = db.prepare(
    `UPDATE invite_codes SET used_count = used_count + 1 WHERE code = ?`
  );
  const setInviteActiveStmt = db.prepare(`UPDATE invite_codes SET is_active = ? WHERE code = ?`);
  const deleteInviteStmt = db.prepare(`DELETE FROM invite_codes WHERE code = ?`);

  // Lockouts
  const getLockoutStmt = db.prepare(`
    SELECT key, scope, fail_count, first_fail_at, locked_until, updated_at FROM auth_lockouts WHERE key = ? LIMIT 1
  `);
  const upsertLockoutStmt = db.prepare(`
    INSERT INTO auth_lockouts (key, scope, fail_count, first_fail_at, locked_until, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      fail_count = excluded.fail_count,
      first_fail_at = excluded.first_fail_at,
      locked_until = excluded.locked_until,
      updated_at = excluded.updated_at
  `);
  const deleteLockoutStmt = db.prepare(`DELETE FROM auth_lockouts WHERE key = ?`);
  const listActiveLockoutsStmt = db.prepare(`
    SELECT key, scope, fail_count, locked_until, updated_at
    FROM auth_lockouts WHERE locked_until > ? ORDER BY locked_until DESC LIMIT 100
  `);

  // Security Audit Logs
  const insertSecurityEventStmt = db.prepare(`
    INSERT INTO security_events (event_type, ip, identifier, details, created_at) VALUES (?, ?, ?, ?, ?)
  `);
  const listSecurityEventsStmt = db.prepare(`
    SELECT id, event_type, ip, identifier, details, created_at FROM security_events ORDER BY created_at DESC LIMIT ?
  `);
  const countRecentSecurityEventsStmt = db.prepare(`
    SELECT COUNT(*) AS cnt FROM security_events
    WHERE created_at >= ? AND event_type IN ('LOGIN_FAIL', 'LOGIN_LOCKED', 'INVITE_REJECTED', 'IP_BANNED')
  `);
  const pruneOldSecurityEventsStmt = db.prepare(`
    DELETE FROM security_events WHERE id NOT IN (SELECT id FROM security_events ORDER BY id DESC LIMIT 1000)
  `);

  // Friendships
  const findFriendshipBetweenStmt = db.prepare(`
    SELECT id, requester_id, addressee_id, status, created_at, updated_at
    FROM friendships
    WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)
    LIMIT 1
  `);
  const findFriendshipByIdStmt = db.prepare(`
    SELECT id, requester_id, addressee_id, status, created_at, updated_at FROM friendships WHERE id = ? LIMIT 1
  `);
  const insertFriendshipStmt = db.prepare(`
    INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
    VALUES (?, ?, ?, 'pending', ?, ?)
  `);
  const acceptFriendshipStmt = db.prepare(`
    UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?
  `);
  const deleteFriendshipStmt = db.prepare(`DELETE FROM friendships WHERE id = ?`);
  const listUserFriendshipsStmt = db.prepare(`
    SELECT
      f.id, f.requester_id, f.addressee_id, f.status, f.created_at, f.updated_at,
      u.id AS peer_id, u.username AS peer_username, u.display_name AS peer_display_name,
      u.avatar AS peer_avatar, u.avatar_frame AS peer_avatar_frame,
      u.profile_banner AS peer_banner, u.profile_theme AS peer_theme,
      u.status_text AS peer_status, u.showcase_quote AS peer_quote,
      u.bio AS peer_bio, u.english_level AS peer_level, u.last_login_at AS peer_last_seen
    FROM friendships f
    JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
    WHERE (f.requester_id = ? OR f.addressee_id = ?) AND u.is_disabled = 0
    ORDER BY f.updated_at DESC
  `);

  // Notifications
  const insertNotifStmt = db.prepare(`
    INSERT INTO notifications (id, user_id, type, from_user_id, title, body, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `);
  const listNotifsStmt = db.prepare(`
    SELECT
      n.id, n.user_id, n.type, n.from_user_id, n.title, n.body, n.is_read, n.created_at,
      u.username AS from_username, u.display_name AS from_display_name, u.avatar AS from_avatar
    FROM notifications n
    LEFT JOIN users u ON u.id = n.from_user_id
    WHERE n.user_id = ?
    ORDER BY n.created_at DESC
    LIMIT 40
  `);
  const countUnreadNotifsStmt = db.prepare(`
    SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0
  `);
  const markAllNotifsReadStmt = db.prepare(`
    UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0
  `);
  const markOneNotifReadStmt = db.prepare(`
    UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?
  `);

  // Chat Messages
  const insertChatStmt = db.prepare(`
    INSERT INTO chat_messages (id, room_id, sender_id, content, image_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const listChatStmt = db.prepare(`
    SELECT
      m.id, m.room_id, m.sender_id, m.content, m.image_url, m.created_at,
      u.username AS sender_username, u.display_name AS sender_display_name,
      u.avatar AS sender_avatar, u.avatar_frame AS sender_avatar_frame,
      u.profile_banner AS sender_banner, u.profile_theme AS sender_theme,
      u.status_text AS sender_status, u.showcase_quote AS sender_quote,
      u.english_level AS sender_level, u.bio AS sender_bio
    FROM chat_messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.room_id = ?
    ORDER BY m.created_at DESC
    LIMIT ?
  `);
  const pruneRoomChatStmt = db.prepare(`
    DELETE FROM chat_messages WHERE room_id = ? AND id NOT IN (
      SELECT id FROM chat_messages WHERE room_id = ? ORDER BY created_at DESC LIMIT 300
    )
  `);
  const getChatMessageByIdStmt = db.prepare(`
    SELECT id, room_id, sender_id, content, created_at FROM chat_messages WHERE id = ? LIMIT 1
  `);
  const deleteChatMessageStmt = db.prepare(`DELETE FROM chat_messages WHERE id = ?`);

  // Support Tickets
  const insertTicketStmt = db.prepare(`
    INSERT INTO support_tickets (id, user_id, category, subject, message, status, admin_reply, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'open', '', ?, ?)
  `);
  const listUserTicketsStmt = db.prepare(`
    SELECT id, user_id, category, subject, message, status, admin_reply, created_at, updated_at
    FROM support_tickets
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 50
  `);
  const listAllTicketsStmt = db.prepare(`
    SELECT
      t.id, t.user_id, t.category, t.subject, t.message, t.status, t.admin_reply, t.created_at, t.updated_at,
      u.username, u.display_name, u.email, u.avatar
    FROM support_tickets t
    JOIN users u ON u.id = t.user_id
    ORDER BY CASE WHEN t.status = 'open' THEN 0 WHEN t.status = 'in_progress' THEN 1 ELSE 2 END, t.created_at DESC
    LIMIT 100
  `);
  const getTicketByIdStmt = db.prepare(`
    SELECT id, user_id, category, subject, message, status, admin_reply, created_at, updated_at
    FROM support_tickets WHERE id = ? LIMIT 1
  `);
  const updateTicketStmt = db.prepare(`
    UPDATE support_tickets SET status = ?, admin_reply = ?, updated_at = ? WHERE id = ?
  `);
  const listAdminIdsStmt = db.prepare(`
    SELECT id FROM users WHERE role = 'admin' AND is_disabled = 0
  `);

  // Social Feed Statements
  const insertFeedPostStmt = db.prepare(`
    INSERT INTO feed_posts (id, author_id, category, content, image_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const listFeedPostsStmt = db.prepare(`
    SELECT
      p.id, p.author_id, p.category, p.content, p.image_url, p.created_at,
      u.username AS author_username, u.display_name AS author_display_name,
      u.avatar AS author_avatar, u.avatar_frame AS author_avatar_frame,
      u.profile_banner AS author_banner, u.profile_theme AS author_theme,
      u.status_text AS author_status, u.showcase_quote AS author_quote,
      u.bio AS author_bio, u.english_level AS author_level,
      (SELECT COUNT(*) FROM feed_likes fl WHERE fl.post_id = p.id) AS likes_count,
      (SELECT COUNT(*) FROM feed_likes fl WHERE fl.post_id = p.id AND fl.user_id = ?) AS liked_by_me
    FROM feed_posts p
    JOIN users u ON u.id = p.author_id
    WHERE u.is_disabled = 0
    ORDER BY p.created_at DESC
    LIMIT ?
  `);
  const getFeedPostByIdStmt = db.prepare(`
    SELECT id, author_id, category, content, image_url, created_at FROM feed_posts WHERE id = ? LIMIT 1
  `);
  const deleteFeedPostStmt = db.prepare(`DELETE FROM feed_posts WHERE id = ?`);
  const checkFeedLikeStmt = db.prepare(
    `SELECT 1 AS ok FROM feed_likes WHERE post_id = ? AND user_id = ? LIMIT 1`
  );
  const insertFeedLikeStmt = db.prepare(
    `INSERT OR IGNORE INTO feed_likes (post_id, user_id, created_at) VALUES (?, ?, ?)`
  );
  const deleteFeedLikeStmt = db.prepare(
    `DELETE FROM feed_likes WHERE post_id = ? AND user_id = ?`
  );
  const countFeedLikesStmt = db.prepare(
    `SELECT COUNT(*) AS cnt FROM feed_likes WHERE post_id = ?`
  );
  const insertFeedCommentStmt = db.prepare(`
    INSERT INTO feed_comments (id, post_id, author_id, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const listFeedCommentsStmt = db.prepare(`
    SELECT
      c.id, c.post_id, c.author_id, c.content, c.created_at,
      u.username AS author_username, u.display_name AS author_display_name,
      u.avatar AS author_avatar, u.avatar_frame AS author_avatar_frame,
      u.english_level AS author_level
    FROM feed_comments c
    JOIN users u ON u.id = c.author_id
    WHERE c.post_id = ? AND u.is_disabled = 0
    ORDER BY c.created_at ASC
    LIMIT 60
  `);
  const getFeedCommentByIdStmt = db.prepare(
    `SELECT id, post_id, author_id FROM feed_comments WHERE id = ? LIMIT 1`
  );
  const deleteFeedCommentStmt = db.prepare(`DELETE FROM feed_comments WHERE id = ?`);
  const countUserPostsStmt = db.prepare(`SELECT COUNT(*) AS cnt FROM feed_posts WHERE author_id = ?`);
  const countUserFriendsStmt = db.prepare(
    `SELECT COUNT(*) AS cnt FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`
  );

  function mapUserRow(row) {
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      passwordHash: row.password_hash,
      inviteCode: row.invite_code,
      role: row.role === 'admin' ? 'admin' : 'user',
      isDisabled: Boolean(row.is_disabled),
      tokenVersion: Number(row.token_version || 1),
      displayName: row.display_name || '',
      avatar: row.avatar || 'preset:fox',
      avatarFrame: row.avatar_frame || 'frame:none',
      profileBanner: row.profile_banner || 'banner:obsidian-ember',
      profileTheme: row.profile_theme || 'orange',
      statusText: row.status_text || '',
      showcaseQuote: row.showcase_quote || '',
      bio: row.bio || '',
      englishLevel: row.english_level || 'B1',
      profileCompleted: Boolean(row.profile_completed),
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
    };
  }

  return {
    raw: db,

    createUser({ username, email, passwordHash, inviteCode, role = 'user' }) {
      const now = Date.now();
      const id = `usr_${crypto.randomBytes(12).toString('hex')}`;
      insertUserStmt.run(id, username, email, passwordHash, inviteCode, role, now, now);
      return {
        id,
        username,
        email,
        role,
        isDisabled: false,
        tokenVersion: 1,
        displayName: '',
        avatar: 'preset:fox',
        avatarFrame: 'frame:none',
        profileBanner: 'banner:obsidian-ember',
        profileTheme: 'orange',
        statusText: '',
        showcaseQuote: '',
        bio: '',
        englishLevel: 'B1',
        profileCompleted: false,
        createdAt: now,
        lastLoginAt: now,
      };
    },

    findUserByIdentifier(identifier) {
      const clean = String(identifier || '').trim();
      if (!clean) return null;
      return mapUserRow(findByEmailOrUsernameStmt.get(clean, clean));
    },

    findUserById(id) {
      return mapUserRow(findByIdStmt.get(id));
    },

    updateUserProfile(
      userId,
      {
        displayName,
        avatar,
        avatarFrame = 'frame:none',
        profileBanner = 'banner:obsidian-ember',
        profileTheme = 'orange',
        statusText = '',
        showcaseQuote = '',
        bio,
        englishLevel,
      }
    ) {
      updateProfileStmt.run(
        displayName,
        avatar,
        avatarFrame,
        profileBanner,
        profileTheme,
        statusText,
        showcaseQuote,
        bio,
        englishLevel,
        userId
      );
      return mapUserRow(findByIdStmt.get(userId));
    },

    searchUsers(excludeUserId, query) {
      const pattern = `%${String(query || '').trim()}%`;
      return searchUsersStmt.all(excludeUserId, pattern, pattern).map((r) => ({
        id: r.id,
        username: r.username,
        displayName: r.display_name || r.username,
        avatar: r.avatar || 'preset:fox',
        avatarFrame: r.avatar_frame || 'frame:none',
        profileBanner: r.profile_banner || 'banner:obsidian-ember',
        profileTheme: r.profile_theme || 'orange',
        statusText: r.status_text || '',
        showcaseQuote: r.showcase_quote || '',
        bio: r.bio || '',
        englishLevel: r.english_level || 'B1',
        lastSeenAt: r.last_login_at,
      }));
    },

    getPublicProfileWithStats(userId) {
      const user = mapUserRow(findByIdStmt.get(userId));
      if (!user || user.isDisabled) return null;
      const snap = getSnapshotStmt.get(userId);
      let cardsCount = 0;
      let learnedCount = 0;
      let notesCount = 0;
      let streakCount = 0;
      if (snap?.payload_json) {
        try {
          const parsed = JSON.parse(snap.payload_json);
          const cards = Array.isArray(parsed.cards) ? parsed.cards : [];
          cardsCount = cards.length;
          learnedCount = cards.filter((c) => Number(c.repetition || 0) >= 1).length;
          notesCount = Array.isArray(parsed.notes) ? parsed.notes.length : 0;
          streakCount = Number(parsed.settings?.streakCount || 0);
        } catch {
          // ignore
        }
      }
      const postsCount = Number(countUserPostsStmt.get(userId)?.cnt || 0);
      const friendsCount = Number(countUserFriendsStmt.get(userId, userId)?.cnt || 0);
      return {
        id: user.id,
        username: user.username,
        displayName: user.displayName || user.username,
        avatar: user.avatar,
        avatarFrame: user.avatarFrame,
        profileBanner: user.profileBanner,
        profileTheme: user.profileTheme,
        statusText: user.statusText,
        showcaseQuote: user.showcaseQuote,
        bio: user.bio,
        englishLevel: user.englishLevel,
        role: user.role,
        createdAt: user.createdAt,
        lastSeenAt: user.lastLoginAt,
        stats: {
          cardsCount,
          learnedCount,
          notesCount,
          streakCount,
          postsCount,
          friendsCount,
        },
      };
    },

    listAllUsersWithStats() {
      const rows = listUsersStmt.all();
      return rows.map((row) => {
        let cardsCount = 0;
        let decksCount = 0;
        let notesCount = 0;
        let streakCount = 0;
        if (row.snapshot_payload) {
          try {
            const snap = JSON.parse(row.snapshot_payload);
            cardsCount = Array.isArray(snap.cards) ? snap.cards.length : 0;
            decksCount = Array.isArray(snap.decks) ? snap.decks.length : 0;
            notesCount = Array.isArray(snap.notes) ? snap.notes.length : 0;
            streakCount = Number(snap.settings?.streakCount || 0);
          } catch {
            // ignore
          }
        }
        return {
          id: row.id,
          username: row.username,
          displayName: row.display_name || row.username,
          avatar: row.avatar || 'preset:fox',
          englishLevel: row.english_level || 'B1',
          email: row.email,
          inviteCode: row.invite_code,
          role: row.role === 'admin' ? 'admin' : 'user',
          isDisabled: Boolean(row.is_disabled),
          createdAt: row.created_at,
          lastLoginAt: row.last_login_at,
          snapshotUpdatedAt: row.snapshot_updated_at ?? null,
          snapshotVersion: Number(row.snapshot_version || 0),
          cardsCount,
          decksCount,
          notesCount,
          streakCount,
        };
      });
    },

    touchLogin(userId) {
      updateLoginStmt.run(Date.now(), userId);
    },

    revokeAllSessions(userId) {
      bumpTokenVersionStmt.run(userId);
      const updated = findByIdStmt.get(userId);
      return Number(updated?.token_version || 1);
    },

    updatePassword(userId, newPasswordHash) {
      updatePasswordStmt.run(newPasswordHash, userId);
      const updated = findByIdStmt.get(userId);
      return Number(updated?.token_version || 1);
    },

    updateUserAdminFields(userId, { role, isDisabled }) {
      const disabledInt = isDisabled ? 1 : 0;
      updateUserAdminFieldsStmt.run(role, disabledInt, disabledInt, userId);
      return mapUserRow(findByIdStmt.get(userId));
    },

    deleteUser(userId) {
      deleteUserStmt.run(userId);
    },

    getSnapshot(userId) {
      const row = getSnapshotStmt.get(userId);
      if (!row) return null;
      return {
        payload: JSON.parse(row.payload_json),
        updatedAt: row.updated_at,
        version: row.version,
      };
    },

    saveSnapshot(userId, payload) {
      const now = Date.now();
      const serialized = JSON.stringify(payload);
      upsertSnapshotStmt.run(userId, serialized, now);
      const updated = getSnapshotStmt.get(userId);
      return {
        updatedAt: updated.updated_at,
        version: updated.version,
      };
    },

    getUsersCount() {
      const row = countUsersStmt.get();
      return Number(row?.cnt || 0);
    },

    // --- Invite Code Management ---
    validateAndGetInviteCode(rawInput) {
      const normalized = normalizeInviteCode(rawInput);
      if (!normalized) return null;
      const row = getInviteStmt.get(normalized);
      if (!row || !row.is_active) return null;
      if (row.max_uses !== null && row.used_count >= row.max_uses) return null;
      return {
        code: row.code,
        label: row.label,
        maxUses: row.max_uses,
        usedCount: row.used_count,
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
      };
    },

    incrementInviteUsage(code) {
      incrementInviteUseStmt.run(normalizeInviteCode(code));
    },

    listInviteCodes() {
      return listInvitesStmt.all().map((row) => ({
        code: row.code,
        label: row.label,
        maxUses: row.max_uses,
        usedCount: row.used_count,
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
      }));
    },

    createInviteCode({ code, label = '', maxUses = null }) {
      const normalized = normalizeInviteCode(code);
      const now = Date.now();
      createInviteStmt.run(normalized, String(label || '').trim(), maxUses, now);
      return {
        code: normalized,
        label: String(label || '').trim(),
        maxUses,
        usedCount: 0,
        isActive: true,
        createdAt: now,
      };
    },

    setInviteCodeActive(code, isActive) {
      const normalized = normalizeInviteCode(code);
      setInviteActiveStmt.run(isActive ? 1 : 0, normalized);
      return getInviteStmt.get(normalized);
    },

    deleteInviteCode(code) {
      deleteInviteStmt.run(normalizeInviteCode(code));
    },

    // --- Persistent Brute-Force Lockouts ---
    checkLockout(key) {
      const row = getLockoutStmt.get(key);
      if (!row) return { locked: false, retryAfterSec: 0, failCount: 0 };
      const now = Date.now();
      if (row.locked_until > now) {
        return {
          locked: true,
          retryAfterSec: Math.ceil((row.locked_until - now) / 1000),
          failCount: row.fail_count,
        };
      }
      return { locked: false, retryAfterSec: 0, failCount: row.fail_count };
    },

    recordAuthFailure(key, scope, { windowMs, threshold, lockMs, severeThreshold, severeLockMs }) {
      const now = Date.now();
      const existing = getLockoutStmt.get(key);
      let failCount = 1;
      let firstFailAt = now;

      if (existing && now - existing.first_fail_at < windowMs) {
        failCount = existing.fail_count + 1;
        firstFailAt = existing.first_fail_at;
      }

      let lockedUntil = existing?.locked_until > now ? existing.locked_until : 0;
      if (severeThreshold && failCount >= severeThreshold) {
        lockedUntil = now + severeLockMs;
      } else if (failCount >= threshold) {
        lockedUntil = now + lockMs;
      }

      upsertLockoutStmt.run(key, scope, failCount, firstFailAt, lockedUntil, now);
      return {
        failCount,
        locked: lockedUntil > now,
        retryAfterSec: lockedUntil > now ? Math.ceil((lockedUntil - now) / 1000) : 0,
      };
    },

    clearLockout(key) {
      deleteLockoutStmt.run(key);
    },

    listActiveLockouts() {
      return listActiveLockoutsStmt.all(Date.now()).map((r) => ({
        key: r.key,
        scope: r.scope,
        failCount: r.fail_count,
        lockedUntil: r.locked_until,
        updatedAt: r.updated_at,
      }));
    },

    // --- Security Audit Log ---
    logSecurityEvent({ eventType, ip, identifier = '', details = '' }) {
      insertSecurityEventStmt.run(
        String(eventType),
        String(ip || 'unknown').slice(0, 64),
        String(identifier || '').slice(0, 120),
        String(details || '').slice(0, 240),
        Date.now()
      );
      if (Math.random() < 0.05) pruneOldSecurityEventsStmt.run();
    },

    listSecurityEvents(limit = 60) {
      return listSecurityEventsStmt.all(limit).map((r) => ({
        id: r.id,
        eventType: r.event_type,
        ip: r.ip,
        identifier: r.identifier,
        details: r.details,
        createdAt: r.created_at,
      }));
    },

    countFailedAttemptsLast24h() {
      const since = Date.now() - 24 * 60 * 60 * 1000;
      const row = countRecentSecurityEventsStmt.get(since);
      return Number(row?.cnt || 0);
    },

    // --- Friendships ---
    findFriendshipBetween(userA, userB) {
      return findFriendshipBetweenStmt.get(userA, userB, userB, userA) || null;
    },

    findFriendshipById(id) {
      return findFriendshipByIdStmt.get(id) || null;
    },

    createFriendRequest(requesterId, addresseeId) {
      const now = Date.now();
      const id = `fr_${crypto.randomBytes(10).toString('hex')}`;
      insertFriendshipStmt.run(id, requesterId, addresseeId, now, now);
      return { id, requesterId, addresseeId, status: 'pending', createdAt: now };
    },

    acceptFriendRequest(friendshipId) {
      acceptFriendshipStmt.run(Date.now(), friendshipId);
    },

    deleteFriendship(friendshipId) {
      deleteFriendshipStmt.run(friendshipId);
    },

    listUserFriendships(userId) {
      const rows = listUserFriendshipsStmt.all(userId, userId, userId);
      return rows.map((r) => ({
        friendshipId: r.id,
        status: r.status,
        direction: r.requester_id === userId ? 'outgoing' : 'incoming',
        createdAt: r.created_at,
        peer: {
          id: r.peer_id,
          username: r.peer_username,
          displayName: r.peer_display_name || r.peer_username,
          avatar: r.peer_avatar || 'preset:fox',
          avatarFrame: r.peer_avatar_frame || 'frame:none',
          profileBanner: r.peer_banner || 'banner:obsidian-ember',
          profileTheme: r.peer_theme || 'orange',
          statusText: r.peer_status || '',
          showcaseQuote: r.peer_quote || '',
          bio: r.peer_bio || '',
          englishLevel: r.peer_level || 'B1',
          lastSeenAt: r.peer_last_seen,
        },
      }));
    },

    // --- Notifications ---
    createNotification({ userId, type, fromUserId = null, title, body }) {
      const now = Date.now();
      const id = `ntf_${crypto.randomBytes(10).toString('hex')}`;
      insertNotifStmt.run(id, userId, type, fromUserId, title, body, now);
      const fromUser = fromUserId ? mapUserRow(findByIdStmt.get(fromUserId)) : null;
      return {
        id,
        userId,
        type,
        fromUserId,
        fromUsername: fromUser?.username ?? null,
        fromDisplayName: fromUser ? fromUser.displayName || fromUser.username : null,
        fromAvatar: fromUser?.avatar ?? null,
        title,
        body,
        isRead: false,
        createdAt: now,
      };
    },

    listNotifications(userId) {
      const rows = listNotifsStmt.all(userId);
      const unreadCount = Number(countUnreadNotifsStmt.get(userId)?.cnt || 0);
      return {
        unreadCount,
        items: rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          type: r.type,
          fromUserId: r.from_user_id,
          fromUsername: r.from_username ?? null,
          fromDisplayName: r.from_display_name || r.from_username || null,
          fromAvatar: r.from_avatar ?? null,
          title: r.title,
          body: r.body,
          isRead: Boolean(r.is_read),
          createdAt: r.created_at,
        })),
      };
    },

    markAllNotificationsRead(userId) {
      markAllNotifsReadStmt.run(userId);
    },

    markNotificationRead(notifId, userId) {
      markOneNotifReadStmt.run(notifId, userId);
    },

    // --- English Chat Messages ---
    createChatMessage({ roomId, senderId, content, imageUrl = '' }) {
      const now = Date.now();
      const id = `msg_${crypto.randomBytes(10).toString('hex')}`;
      insertChatStmt.run(id, roomId, senderId, content, imageUrl, now);
      if (Math.random() < 0.08) pruneRoomChatStmt.run(roomId, roomId);
      const sender = mapUserRow(findByIdStmt.get(senderId));
      return {
        id,
        roomId,
        senderId,
        senderUsername: sender?.username || 'user',
        senderDisplayName: sender ? sender.displayName || sender.username : 'User',
        senderAvatar: sender?.avatar || 'preset:fox',
        senderAvatarFrame: sender?.avatarFrame || 'frame:none',
        senderBanner: sender?.profileBanner || 'banner:obsidian-ember',
        senderTheme: sender?.profileTheme || 'orange',
        senderStatus: sender?.statusText || '',
        senderQuote: sender?.showcaseQuote || '',
        senderLevel: sender?.englishLevel || 'B1',
        senderBio: sender?.bio || '',
        content,
        imageUrl: imageUrl || '',
        createdAt: now,
      };
    },

    listChatMessages(roomId, limit = 80) {
      const rows = listChatStmt.all(roomId, limit);
      return rows
        .map((r) => ({
          id: r.id,
          roomId: r.room_id,
          senderId: r.sender_id,
          senderUsername: r.sender_username,
          senderDisplayName: r.sender_display_name || r.sender_username,
          senderAvatar: r.sender_avatar || 'preset:fox',
          senderAvatarFrame: r.sender_avatar_frame || 'frame:none',
          senderBanner: r.sender_banner || 'banner:obsidian-ember',
          senderTheme: r.sender_theme || 'orange',
          senderStatus: r.sender_status || '',
          senderQuote: r.sender_quote || '',
          senderLevel: r.sender_level || 'B1',
          senderBio: r.sender_bio || '',
          content: r.content,
          imageUrl: r.image_url || '',
          createdAt: r.created_at,
        }))
        .reverse();
    },

    getChatMessageById(id) {
      const r = getChatMessageByIdStmt.get(id);
      if (!r) return null;
      return {
        id: r.id,
        roomId: r.room_id,
        senderId: r.sender_id,
        content: r.content,
        createdAt: r.created_at,
      };
    },

    deleteChatMessage(id) {
      deleteChatMessageStmt.run(id);
    },

    // --- Support Tickets & Bug Reports ---
    createSupportTicket({ userId, category, subject, message }) {
      const now = Date.now();
      const id = `tkt_${crypto.randomBytes(8).toString('hex')}`;
      insertTicketStmt.run(id, userId, category, subject, message, now, now);
      return {
        id,
        userId,
        category,
        subject,
        message,
        status: 'open',
        adminReply: '',
        createdAt: now,
        updatedAt: now,
      };
    },

    listUserTickets(userId) {
      return listUserTicketsStmt.all(userId).map((r) => ({
        id: r.id,
        userId: r.user_id,
        category: r.category,
        subject: r.subject,
        message: r.message,
        status: r.status,
        adminReply: r.admin_reply,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    },

    listAllTickets() {
      return listAllTicketsStmt.all().map((r) => ({
        id: r.id,
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name || r.username,
        email: r.email,
        avatar: r.avatar || 'preset:fox',
        category: r.category,
        subject: r.subject,
        message: r.message,
        status: r.status,
        adminReply: r.admin_reply,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    },

    getTicketById(id) {
      const r = getTicketByIdStmt.get(id);
      if (!r) return null;
      return {
        id: r.id,
        userId: r.user_id,
        category: r.category,
        subject: r.subject,
        message: r.message,
        status: r.status,
        adminReply: r.admin_reply,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    },

    updateSupportTicket(id, { status, adminReply }) {
      const now = Date.now();
      updateTicketStmt.run(status, adminReply, now, id);
      return this.getTicketById(id);
    },

    listAdminUserIds() {
      return listAdminIdsStmt.all().map((r) => r.id);
    },

    // --- English-Only Social Feed ---
    createFeedPost({ authorId, category = 'daily', content, imageUrl = '' }) {
      const now = Date.now();
      const id = `pst_${crypto.randomBytes(10).toString('hex')}`;
      insertFeedPostStmt.run(id, authorId, category, content, imageUrl, now);
      const author = mapUserRow(findByIdStmt.get(authorId));
      return {
        id,
        authorId,
        authorUsername: author?.username || 'user',
        authorDisplayName: author ? author.displayName || author.username : 'User',
        authorAvatar: author?.avatar || 'preset:fox',
        authorAvatarFrame: author?.avatarFrame || 'frame:none',
        authorBanner: author?.profileBanner || 'banner:obsidian-ember',
        authorTheme: author?.profileTheme || 'orange',
        authorStatus: author?.statusText || '',
        authorQuote: author?.showcaseQuote || '',
        authorBio: author?.bio || '',
        authorLevel: author?.englishLevel || 'B1',
        category,
        content,
        imageUrl: imageUrl || '',
        likesCount: 0,
        likedByMe: false,
        comments: [],
        createdAt: now,
      };
    },

    listFeedPosts(viewerUserId, limit = 50) {
      const rows = listFeedPostsStmt.all(viewerUserId, limit);
      return rows.map((r) => ({
        id: r.id,
        authorId: r.author_id,
        authorUsername: r.author_username,
        authorDisplayName: r.author_display_name || r.author_username,
        authorAvatar: r.author_avatar || 'preset:fox',
        authorAvatarFrame: r.author_avatar_frame || 'frame:none',
        authorBanner: r.author_banner || 'banner:obsidian-ember',
        authorTheme: r.author_theme || 'orange',
        authorStatus: r.author_status || '',
        authorQuote: r.author_quote || '',
        authorBio: r.author_bio || '',
        authorLevel: r.author_level || 'B1',
        category: r.category || 'daily',
        content: r.content,
        imageUrl: r.image_url || '',
        likesCount: Number(r.likes_count || 0),
        likedByMe: Boolean(r.liked_by_me),
        comments: listFeedCommentsStmt.all(r.id).map((c) => ({
          id: c.id,
          postId: c.post_id,
          authorId: c.author_id,
          authorUsername: c.author_username,
          authorDisplayName: c.author_display_name || c.author_username,
          authorAvatar: c.author_avatar || 'preset:fox',
          authorAvatarFrame: c.author_avatar_frame || 'frame:none',
          authorLevel: c.author_level || 'B1',
          content: c.content,
          createdAt: c.created_at,
        })),
        createdAt: r.created_at,
      }));
    },

    getFeedPostById(id) {
      const r = getFeedPostByIdStmt.get(id);
      if (!r) return null;
      return {
        id: r.id,
        authorId: r.author_id,
        category: r.category,
        content: r.content,
        imageUrl: r.image_url || '',
        createdAt: r.created_at,
      };
    },

    deleteFeedPost(id) {
      deleteFeedPostStmt.run(id);
    },

    toggleFeedLike(postId, userId) {
      const exists = checkFeedLikeStmt.get(postId, userId);
      let liked = false;
      if (exists) {
        deleteFeedLikeStmt.run(postId, userId);
        liked = false;
      } else {
        insertFeedLikeStmt.run(postId, userId, Date.now());
        liked = true;
      }
      const likesCount = Number(countFeedLikesStmt.get(postId)?.cnt || 0);
      return { liked, likesCount };
    },

    createFeedComment({ postId, authorId, content }) {
      const now = Date.now();
      const id = `cmt_${crypto.randomBytes(9).toString('hex')}`;
      insertFeedCommentStmt.run(id, postId, authorId, content, now);
      const author = mapUserRow(findByIdStmt.get(authorId));
      return {
        id,
        postId,
        authorId,
        authorUsername: author?.username || 'user',
        authorDisplayName: author ? author.displayName || author.username : 'User',
        authorAvatar: author?.avatar || 'preset:fox',
        authorAvatarFrame: author?.avatarFrame || 'frame:none',
        authorLevel: author?.englishLevel || 'B1',
        content,
        createdAt: now,
      };
    },

    getFeedCommentById(id) {
      const r = getFeedCommentByIdStmt.get(id);
      if (!r) return null;
      return { id: r.id, postId: r.post_id, authorId: r.author_id };
    },

    deleteFeedComment(id) {
      deleteFeedCommentStmt.run(id);
    },

    close() {
      db.close();
    },
  };
}
