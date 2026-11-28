import type { LexiCoreBackup } from '../types';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'user';
  displayName: string;
  avatar: string;
  avatarFrame?: string;
  profileBanner?: string;
  profileTheme?: string;
  statusText?: string;
  showcaseQuote?: string;
  bio: string;
  englishLevel: string;
  profileCompleted: boolean;
  createdAt: number;
  lastLoginAt?: number;
}

export interface PublicPeerProfile {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  avatarFrame?: string;
  profileBanner?: string;
  profileTheme?: string;
  statusText?: string;
  showcaseQuote?: string;
  bio: string;
  englishLevel: string;
  lastSeenAt: number | null;
}

export interface PublicSteamProfile extends PublicPeerProfile {
  role: 'admin' | 'user';
  createdAt: number;
  stats: {
    cardsCount: number;
    learnedCount: number;
    notesCount: number;
    streakCount: number;
    postsCount: number;
    friendsCount: number;
  };
}

export interface FeedComment {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  authorAvatarFrame?: string;
  authorLevel: string;
  content: string;
  createdAt: number;
}

export interface FeedPost {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  authorAvatarFrame?: string;
  authorBanner?: string;
  authorTheme?: string;
  authorStatus?: string;
  authorQuote?: string;
  authorBio?: string;
  authorLevel: string;
  category: 'daily' | 'it' | 'word' | 'question' | 'win' | string;
  content: string;
  imageUrl?: string;
  likesCount: number;
  likedByMe: boolean;
  comments: FeedComment[];
  createdAt: number;
}

export interface FriendshipEntry {
  friendshipId: string;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing';
  createdAt: number;
  peer: PublicPeerProfile;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: 'friend_request' | 'friend_accepted' | 'chat_message' | 'poke' | string;
  fromUserId: string | null;
  fromUsername: string | null;
  fromDisplayName: string | null;
  fromAvatar: string | null;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatar: string;
  senderAvatarFrame?: string;
  senderBanner?: string;
  senderTheme?: string;
  senderStatus?: string;
  senderQuote?: string;
  senderLevel: string;
  senderBio?: string;
  content: string;
  imageUrl?: string;
  createdAt: number;
}

export interface AdminUserRow {
  id: string;
  username: string;
  displayName?: string;
  avatar?: string;
  englishLevel?: string;
  email: string;
  inviteCode: string;
  role: 'admin' | 'user';
  isDisabled: boolean;
  createdAt: number;
  lastLoginAt: number | null;
  snapshotUpdatedAt: number | null;
  snapshotVersion: number;
  cardsCount: number;
  decksCount: number;
  notesCount: number;
  streakCount: number;
}

export interface AdminInviteCode {
  code: string;
  label: string;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  createdAt: number;
}

export interface AdminLockout {
  key: string;
  scope: string;
  failCount: number;
  lockedUntil: number;
  updatedAt: number;
}

export interface AdminSecurityEvent {
  id: number;
  eventType: string;
  ip: string;
  identifier: string;
  details: string;
  createdAt: number;
}

export interface SupportTicket {
  id: string;
  userId: string;
  category: 'bug' | 'feature' | 'account' | 'other' | string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | string;
  adminReply: string;
  createdAt: number;
  updatedAt: number;
}

export interface AdminSupportTicket extends SupportTicket {
  username: string;
  displayName: string;
  email: string;
  avatar: string;
}

export interface AdminOverviewResponse {
  stats: {
    totalUsers: number;
    activeUsers: number;
    disabledUsers: number;
    totalSyncedCards: number;
    totalSyncedNotes: number;
    activeLockouts: number;
    failedAttempts24h: number;
    openTickets: number;
  };
  users: AdminUserRow[];
  invites: AdminInviteCode[];
  lockouts: AdminLockout[];
  events: AdminSecurityEvent[];
  tickets: AdminSupportTicket[];
}

export interface AuthSession {
  token: string;
  user: AuthUser;
  lastSyncedAt: number | null;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

const SESSION_STORAGE_KEY = 'lexicore_auth_session_v1';
const LAST_USER_ID_KEY = 'lexicore_last_user_id_v1';

export function loadStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AuthSession): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  window.localStorage.setItem(LAST_USER_ID_KEY, session.user.id);
}

export function getLastUserId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(LAST_USER_ID_KEY);
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError('Sunucuya bağlanılamadı. İnternet veya VPS bağlantısını kontrol edin.', 0);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // non-json response
  }

  if (!response.ok) {
    const serverMsg =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null;
    const fallbackMsg =
      !serverMsg && (response.status === 500 || response.status === 502 || response.status === 504)
        ? 'API sunucusuna ulaşılamıyor (port 3001). Backend sunucusunun açık olduğundan emin olun.'
        : `Sunucu hatası (${response.status})`;
    throw new ApiError(serverMsg || fallbackMsg, response.status);
  }

  return data as T;
}

export async function registerAccount(input: {
  username: string;
  email: string;
  password: string;
  inviteCode: string;
}): Promise<{ token: string; user: AuthUser }> {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: input,
  });
}

export async function loginAccount(input: {
  identifier: string;
  password: string;
}): Promise<{
  token: string;
  user: AuthUser;
  hasSnapshot: boolean;
  snapshotUpdatedAt: number | null;
}> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: input,
  });
}

export async function fetchCurrentUser(token: string): Promise<{
  user: AuthUser;
  hasSnapshot: boolean;
  snapshotUpdatedAt: number | null;
  snapshotVersion: number;
}> {
  return apiRequest('/api/auth/me', { method: 'GET', token });
}

export async function pullCloudSnapshot(token: string): Promise<{
  snapshot: LexiCoreBackup | null;
  updatedAt: number | null;
  version: number;
}> {
  return apiRequest('/api/sync', { method: 'GET', token });
}

export async function pushCloudSnapshot(
  token: string,
  snapshot: LexiCoreBackup
): Promise<{ ok: boolean; updatedAt: number; version: number }> {
  return apiRequest('/api/sync', {
    method: 'PUT',
    token,
    body: { snapshot },
  });
}

export async function changeAccountPassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; token: string }> {
  return apiRequest('/api/auth/change-password', {
    method: 'POST',
    token,
    body: { currentPassword, newPassword },
  });
}

export async function logoutAllAccountSessions(token: string): Promise<{ ok: boolean }> {
  return apiRequest('/api/auth/logout-all', {
    method: 'POST',
    token,
  });
}

export async function deleteMyAccount(token: string, password: string): Promise<{ ok: boolean }> {
  return apiRequest('/api/account', {
    method: 'DELETE',
    token,
    body: { password },
  });
}

export async function fetchMyTickets(token: string): Promise<{ tickets: SupportTicket[] }> {
  return apiRequest('/api/tickets', { method: 'GET', token });
}

export async function createSupportTicketApi(
  token: string,
  input: { category: string; subject: string; message: string }
): Promise<{ ticket: SupportTicket }> {
  return apiRequest('/api/tickets', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function adminUpdateTicket(
  token: string,
  ticketId: string,
  patch: { status?: string; adminReply?: string }
): Promise<{ ticket: SupportTicket }> {
  return apiRequest(`/api/admin/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

// =========================================================================
// ADMIN PANEL API
// =========================================================================

export async function fetchAdminOverview(token: string): Promise<AdminOverviewResponse> {
  return apiRequest('/api/admin/overview', { method: 'GET', token });
}

export async function adminUpdateUser(
  token: string,
  userId: string,
  patch: { role?: 'admin' | 'user'; isDisabled?: boolean }
): Promise<{ user: AuthUser }> {
  return apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export async function adminForceLogoutUser(
  token: string,
  userId: string
): Promise<{ ok: boolean }> {
  return apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/logout`, {
    method: 'POST',
    token,
  });
}

export async function adminDeleteUser(token: string, userId: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function adminCreateInviteCode(
  token: string,
  input: { code: string; label?: string; maxUses?: number | null }
): Promise<{ invite: AdminInviteCode }> {
  return apiRequest('/api/admin/invites', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function adminToggleInviteCode(
  token: string,
  code: string,
  isActive: boolean
): Promise<{ ok: boolean }> {
  return apiRequest(`/api/admin/invites/${encodeURIComponent(code)}`, {
    method: 'PATCH',
    token,
    body: { isActive },
  });
}

export async function adminDeleteInviteCode(
  token: string,
  code: string
): Promise<{ ok: boolean }> {
  return apiRequest(`/api/admin/invites/${encodeURIComponent(code)}`, {
    method: 'DELETE',
    token,
  });
}

export async function adminClearLockout(token: string, key: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/admin/lockouts/${encodeURIComponent(key)}`, {
    method: 'DELETE',
    token,
  });
}

// =========================================================================
// PROFILE, FRIENDS, NOTIFICATIONS, ENGLISH CHAT & LIVE SSE
// =========================================================================

export async function updateMyProfile(
  token: string,
  input: {
    displayName: string;
    avatar: string;
    avatarFrame?: string;
    profileBanner?: string;
    profileTheme?: string;
    statusText?: string;
    showcaseQuote?: string;
    bio?: string;
    englishLevel?: string;
  }
): Promise<{ user: AuthUser }> {
  return apiRequest('/api/profile', {
    method: 'PUT',
    token,
    body: input,
  });
}

export async function fetchPublicSteamProfile(
  token: string,
  userId: string
): Promise<{ profile: PublicSteamProfile }> {
  return apiRequest(`/api/users/${encodeURIComponent(userId)}/profile`, {
    method: 'GET',
    token,
  });
}

export async function fetchFeedPosts(token: string): Promise<{ posts: FeedPost[] }> {
  return apiRequest('/api/feed/posts', { method: 'GET', token });
}

export async function createFeedPostApi(
  token: string,
  input: { category: string; content: string; imageUrl?: string | null }
): Promise<{ post: FeedPost }> {
  return apiRequest('/api/feed/posts', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function deleteFeedPostApi(token: string, postId: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/feed/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function toggleFeedLikeApi(
  token: string,
  postId: string
): Promise<{ liked: boolean; likesCount: number }> {
  return apiRequest(`/api/feed/posts/${encodeURIComponent(postId)}/like`, {
    method: 'POST',
    token,
  });
}

export async function createFeedCommentApi(
  token: string,
  postId: string,
  content: string
): Promise<{ comment: FeedComment }> {
  return apiRequest(`/api/feed/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    token,
    body: { content },
  });
}

export async function deleteFeedCommentApi(
  token: string,
  commentId: string
): Promise<{ ok: boolean }> {
  return apiRequest(`/api/feed/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function searchUsersApi(
  token: string,
  query: string
): Promise<{ users: PublicPeerProfile[] }> {
  return apiRequest(`/api/users/search?q=${encodeURIComponent(query)}`, {
    method: 'GET',
    token,
  });
}

export async function fetchFriends(token: string): Promise<{
  friends: FriendshipEntry[];
  incoming: FriendshipEntry[];
  outgoing: FriendshipEntry[];
}> {
  return apiRequest('/api/friends', { method: 'GET', token });
}

export async function sendFriendRequest(
  token: string,
  input: { targetUserId?: string; username?: string }
): Promise<{ friendship: unknown }> {
  return apiRequest('/api/friends/request', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function acceptFriendRequest(
  token: string,
  friendshipId: string
): Promise<{ ok: boolean }> {
  return apiRequest(`/api/friends/${encodeURIComponent(friendshipId)}/accept`, {
    method: 'POST',
    token,
  });
}

export async function removeFriendship(
  token: string,
  friendshipId: string
): Promise<{ ok: boolean }> {
  return apiRequest(`/api/friends/${encodeURIComponent(friendshipId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function nudgeFriend(
  token: string,
  targetUserId: string,
  message?: string
): Promise<{ ok: boolean }> {
  return apiRequest(`/api/friends/${encodeURIComponent(targetUserId)}/nudge`, {
    method: 'POST',
    token,
    body: { message },
  });
}

export async function fetchNotifications(token: string): Promise<{
  unreadCount: number;
  items: AppNotification[];
}> {
  return apiRequest('/api/notifications', { method: 'GET', token });
}

export async function markNotificationsRead(
  token: string,
  id?: string
): Promise<{ ok: boolean }> {
  return apiRequest('/api/notifications/read', {
    method: 'POST',
    token,
    body: id ? { id } : {},
  });
}

export async function fetchChatMessages(
  token: string,
  peerId?: string | null
): Promise<{ roomId: string; messages: ChatMessage[] }> {
  const qs = peerId ? `?peerId=${encodeURIComponent(peerId)}` : '';
  return apiRequest(`/api/chat/messages${qs}`, { method: 'GET', token });
}

export async function sendChatMessage(
  token: string,
  content: string,
  peerId?: string | null,
  imageUrl?: string | null
): Promise<{ message: ChatMessage }> {
  const payload: Record<string, string> = { content };
  if (peerId) payload.peerId = peerId;
  if (imageUrl) payload.imageUrl = imageUrl;
  return apiRequest('/api/chat/messages', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function deleteChatMessageApi(
  token: string,
  messageId: string
): Promise<{ ok: boolean; id: string }> {
  return apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    token,
  });
}

/**
 * Triggers a native browser / PWA notification if the user has granted permission.
 */
export function showBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(title, {
            body,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
          })
        )
        .catch(() => {
          new Notification(title, { body, icon: '/icons/icon-192.png' });
        });
    } else {
      new Notification(title, { body, icon: '/icons/icon-192.png' });
    }
  } catch {
    // Ignore on platforms restricting direct Notification constructor
  }
}

/**
 * Opens a live Server-Sent Events (SSE) stream for real-time English chat & notifications.
 */
export function connectLiveEvents(
  token: string,
  handlers: {
    onNotification?: (notif: AppNotification) => void;
    onChatMessage?: (msg: ChatMessage) => void;
    onChatMessageDeleted?: (payload: { id: string; roomId: string }) => void;
    onFriendsUpdated?: () => void;
    onFeedUpdated?: () => void;
  }
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  const es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);

  es.addEventListener('notification', (ev) => {
    try {
      const notif = JSON.parse((ev as MessageEvent).data) as AppNotification;
      handlers.onNotification?.(notif);
    } catch {
      // ignore
    }
  });

  es.addEventListener('chat_message', (ev) => {
    try {
      const msg = JSON.parse((ev as MessageEvent).data) as ChatMessage;
      handlers.onChatMessage?.(msg);
    } catch {
      // ignore
    }
  });

  es.addEventListener('chat_message_deleted', (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data) as { id: string; roomId: string };
      handlers.onChatMessageDeleted?.(data);
    } catch {
      // ignore
    }
  });

  es.addEventListener('friends_updated', () => {
    handlers.onFriendsUpdated?.();
  });

  es.addEventListener('feed_updated', () => {
    handlers.onFeedUpdated?.();
  });

  return () => {
    es.close();
  };
}
