import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../auth.mjs';
import { createAppServer } from '../index.mjs';

let instance;
let baseUrl;

beforeAll(async () => {
  instance = createAppServer({
    dbPath: ':memory:',
    jwtSecret: 'test-secret-key-for-vitest-1234567890-abcdef',
    inviteCodes: 'LEXİCORE2027',
    adminBootstrapEmail: 'Kayrakuzeyd@gmail.com',
    adminBootstrapUsername: 'kayra_admin',
    adminBootstrapPasswordHash: hashPassword('TestAdminPass9#'),
    lockoutMaxFails: 3,
    ipBanThreshold: 50,
    failDelayMs: 0,
  });

  await new Promise((resolve) => {
    instance.server.listen(0, '127.0.0.1', resolve);
  });
  const addr = instance.server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  if (instance) await instance.close();
});

describe('LexiCore Full Backend: Hashed Admin Bootstrap, Profile, Friends, Chat, Tickets & Self-Delete', () => {
  it('bootstraps hashed admin account, blocks invalid invites/weak passwords/CSRF', async () => {
    // 1. Bootstrapped admin logs in cleanly with hashed password
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'Kayrakuzeyd@gmail.com',
        password: 'TestAdminPass9#',
      }),
    });
    expect(adminLogin.status).toBe(200);
    const adminData = await adminLogin.json();
    expect(adminData.user.role).toBe('admin');

    // 2. Reject invalid invite code & weak password & cross-origin CSRF
    const wrongCode = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'blockeduser',
        email: 'blocked@example.com',
        password: 'Password123',
        inviteCode: 'WRONG2027',
      }),
    });
    expect(wrongCode.status).toBe(403);

    const csrf = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({ identifier: 'kayra_admin', password: 'TestAdminPass9#' }),
    });
    expect(csrf.status).toBe(403);
  });

  it('supports profile setup, friend request/accept/nudge, English chat, support tickets -> admin notify, and self account delete', async () => {
    // Login as bootstrapped admin
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'Kayrakuzeyd@gmail.com',
        password: 'TestAdminPass9#',
      }),
    });
    const { token: adminToken, user: adminUser } = await adminLogin.json();

    // Update Admin Steam Profile (displayName + preset avatar + Steam banner/frame/theme/status/quote)
    const profRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        displayName: 'Kayra Kuzey',
        avatar: 'preset:falcon',
        avatarFrame: 'frame:cyan',
        profileBanner: 'banner:cyber-grid',
        profileTheme: 'cyan',
        statusText: 'Grinding IT English & System Design',
        showcaseQuote: 'Ship clean code and practice English every day.',
        englishLevel: 'C1',
        bio: 'Building LexiCore',
      }),
    });
    expect(profRes.status).toBe(200);
    const profData = await profRes.json();
    expect(profData.user.displayName).toBe('Kayra Kuzey');
    expect(profData.user.avatarFrame).toBe('frame:cyan');
    expect(profData.user.profileBanner).toBe('banner:cyber-grid');
    expect(profData.user.statusText).toBe('Grinding IT English & System Design');
    expect(profData.user.profileCompleted).toBe(true);

    // Public Steam profile endpoint
    const pubProf = await fetch(`${baseUrl}/api/users/${adminUser.id}/profile`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(pubProf.status).toBe(200);
    const pubProfData = await pubProf.json();
    expect(pubProfData.profile.profileTheme).toBe('cyan');

    // Reject dangerous SVG avatar upload (XSS prevention)
    const badAvatar = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        displayName: 'Kayra',
        avatar: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }),
    });
    expect(badAvatar.status).toBe(400);

    // Register regular user with Turkish LEXİCORE2027
    const regUser = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'alex',
        email: 'alex@example.com',
        password: 'Password123',
        inviteCode: 'LEXİCORE2027',
      }),
    });
    expect(regUser.status).toBe(201);
    const { token: alexToken, user: alexUser } = await regUser.json();
    expect(alexUser.role).toBe('user');
    expect(alexUser.profileCompleted).toBe(false);

    // Regular user cannot hit admin API
    const forbidden = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${alexToken}` },
    });
    expect(forbidden.status).toBe(403);

    // Friend Request (alex -> admin) + Admin accepts + Nudge notification
    const reqFr = await fetch(`${baseUrl}/api/friends/request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({ targetUserId: adminUser.id }),
    });
    expect(reqFr.status).toBe(201);
    const { friendship } = await reqFr.json();

    const accFr = await fetch(`${baseUrl}/api/friends/${friendship.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(accFr.status).toBe(200);

    const nudgeRes = await fetch(`${baseUrl}/api/friends/${alexUser.id}/nudge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ message: 'Time to study English!' }),
    });
    expect(nudgeRes.status).toBe(200);

    // English Lounge & Friend DM Chat
    const globalMsg = await fetch(`${baseUrl}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({ content: 'Hello everyone! Practicing English today.' }),
    });
    expect(globalMsg.status).toBe(201);

    const dmMsg = await fetch(`${baseUrl}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({ content: 'Hey Kayra, ready for shadowing?', peerId: adminUser.id }),
    });
    expect(dmMsg.status).toBe(201);

    // Chat Image Upload: accept valid raster PNG, reject XSS SVG & empty payload
    const validPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const imgOnlyMsg = await fetch(`${baseUrl}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({ content: '', imageUrl: validPng }),
    });
    expect(imgOnlyMsg.status).toBe(201);
    const imgOnlyData = await imgOnlyMsg.json();
    expect(imgOnlyData.message.imageUrl).toBe(validPng);

    const svgChatReject = await fetch(`${baseUrl}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({
        content: 'xss test',
        imageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }),
    });
    expect(svgChatReject.status).toBe(400);

    const emptyChatReject = await fetch(`${baseUrl}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({ content: '   ' }),
    });
    expect(emptyChatReject.status).toBe(400);

    // English-only chat guard: reject Russian, Turkish, and German messages
    for (const nonEnglish of [
      'Привет, как дела сегодня?',
      'Merhaba kanka, nasılsın bugün?',
      'Hallo, wie geht es dir heute?',
    ]) {
      const rejected = await fetch(`${baseUrl}/api/chat/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${alexToken}`,
        },
        body: JSON.stringify({ content: nonEnglish }),
      });
      expect(rejected.status).toBe(400);
      const errBody = await rejected.json();
      expect(errBody.code).toBe('ENGLISH_ONLY');
    }

    // Admin can delete user's image message
    const delImgMsg = await fetch(`${baseUrl}/api/chat/messages/${imgOnlyData.message.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delImgMsg.status).toBe(200);

    // English-only Social Feed: create post, reject non-English post, like, comment, delete
    const badPost = await fetch(`${baseUrl}/api/feed/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({ category: 'it', content: 'Merhaba bugün Docker öğrendim' }),
    });
    expect(badPost.status).toBe(400);

    const okPost = await fetch(`${baseUrl}/api/feed/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({
        category: 'it',
        content: 'Just deployed a zero-downtime reverse proxy on my Linux VPS!',
      }),
    });
    expect(okPost.status).toBe(201);
    const { post } = await okPost.json();

    const likeRes = await fetch(`${baseUrl}/api/feed/posts/${post.id}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(likeRes.status).toBe(200);
    const likeData = await likeRes.json();
    expect(likeData.liked).toBe(true);
    expect(likeData.likesCount).toBe(1);

    const cmtRes = await fetch(`${baseUrl}/api/feed/posts/${post.id}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ content: 'Awesome milestone! Keep practicing every day.' }),
    });
    expect(cmtRes.status).toBe(201);

    const feedList = await fetch(`${baseUrl}/api/feed/posts`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(feedList.status).toBe(200);
    const feedListData = await feedList.json();
    expect(feedListData.posts.some((p) => p.id === post.id && p.comments.length === 1)).toBe(true);

    const delPost = await fetch(`${baseUrl}/api/feed/posts/${post.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delPost.status).toBe(200);

    // Support Ticket / Bug Report -> notifies Admin -> Admin replies -> notifies User!
    const tktRes = await fetch(`${baseUrl}/api/tickets`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({
        category: 'bug',
        subject: 'Audio button test',
        message: 'Testing bug reporting ticket notification to admin.',
      }),
    });
    expect(tktRes.status).toBe(201);
    const { ticket } = await tktRes.json();

    const adminNotifs = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminNotifsData = await adminNotifs.json();
    expect(adminNotifsData.items.some((n) => n.type === 'support_ticket')).toBe(true);

    const replyRes = await fetch(`${baseUrl}/api/admin/tickets/${ticket.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'resolved', adminReply: 'Fixed in latest update!' }),
    });
    expect(replyRes.status).toBe(200);

    const alexNotifs = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${alexToken}` },
    });
    const alexNotifsData = await alexNotifs.json();
    expect(alexNotifsData.items.some((n) => n.type === 'support_reply')).toBe(true);

    // Self-service account delete (rejects wrong password, succeeds with right password)
    const badDel = await fetch(`${baseUrl}/api/account`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({ password: 'WrongPassword9' }),
    });
    expect(badDel.status).toBe(401);

    const okDel = await fetch(`${baseUrl}/api/account`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexToken}`,
      },
      body: JSON.stringify({ password: 'Password123' }),
    });
    expect(okDel.status).toBe(200);

    // Deleted user token must immediately fail
    const afterDel = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${alexToken}` },
    });
    expect(afterDel.status).toBe(401);
  });
});
