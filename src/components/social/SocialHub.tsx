import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Users,
  Send,
  Search,
  UserPlus,
  Check,
  X,
  BellRing,
  Volume2,
  Sparkles,
  Globe2,
  BookOpen,
  WifiOff,
  Loader2,
  Trash2,
  ImagePlus,
  Rss,
} from 'lucide-react';
import {
  acceptFriendRequest,
  ApiError,
  deleteChatMessageApi,
  fetchChatMessages,
  fetchFriends,
  nudgeFriend,
  removeFriendship,
  searchUsersApi,
  sendChatMessage,
  sendFriendRequest,
  type AuthUser,
  type ChatMessage,
  type FriendshipEntry,
  type PublicPeerProfile,
} from '../../utils/api';
import { compressImageFile } from '../../utils/avatars';
import { validateEnglishOnlyMessage } from '../../utils/englishGuard';
import { useI18n } from '../../utils/i18n';
import { lookupInOfflineLexicon, type LexiconWord } from '../../utils/lexicon';
import { speakText } from '../../utils/speech';
import { UserAvatar } from '../common/UserAvatar';
import { SteamProfileModal } from '../profile/SteamProfileModal';
import { EnglishFeed } from './EnglishFeed';

interface SocialHubProps {
  token: string;
  currentUser: AuthUser;
  isOnline: boolean;
  ttsRate: number;
  ttsVoiceName: string;
  incomingChatMessage: ChatMessage | null;
  deletedChatMessageId: string | null;
  friendsRefreshTick: number;
  feedRefreshTick: number;
}

const ENGLISH_ICEBREAKERS = [
  'What is one habit you are trying to build this month?',
  'If you could work remotely from any city in the world, where would you go?',
  'What movie or series helped your English listening the most?',
  'Explain your favorite piece of technology in two simple English sentences!',
  'What is a mistake you made recently that taught you something useful?',
  'Describe your ideal weekend without using the word "good" or "nice"!',
];

export const SocialHub: React.FC<SocialHubProps> = ({
  token,
  currentUser,
  isOnline,
  ttsRate,
  ttsVoiceName,
  incomingChatMessage,
  deletedChatMessageId,
  friendsRefreshTick,
  feedRefreshTick,
}) => {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'feed' | 'chat' | 'friends'>('feed');
  const [activePeer, setActivePeer] = useState<PublicPeerProfile | null>(null); // null = Global English Lounge
  const [profileModalUser, setProfileModalUser] = useState<{
    id: string;
    displayName: string;
    username: string;
    avatar: string;
    avatarFrame?: string;
    profileBanner?: string;
    profileTheme?: string;
    statusText?: string;
    showcaseQuote?: string;
    englishLevel: string;
    bio: string;
  } | null>(null);

  // Friends state
  const [friends, setFriends] = useState<FriendshipEntry[]>([]);
  const [incoming, setIncoming] = useState<FriendshipEntry[]>([]);
  const [outgoing, setOutgoing] = useState<FriendshipEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicPeerProfile[]>([]);
  const [searching, setSearching] = useState(false);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [draft, setDraft] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [compressingImage, setCompressingImage] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [icebreaker, setIcebreaker] = useState<string | null>(null);
  const [wordPopup, setWordPopup] = useState<LexiconWord | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const loadFriendsList = useCallback(async () => {
    if (!isOnline) return;
    try {
      const res = await fetchFriends(token);
      setFriends(res.friends);
      setIncoming(res.incoming);
      setOutgoing(res.outgoing);
    } catch {
      // ignore offline
    }
  }, [token, isOnline]);

  const loadMessages = useCallback(async () => {
    if (!isOnline) return;
    setLoadingChat(true);
    try {
      const res = await fetchChatMessages(token, activePeer?.id ?? null);
      setMessages(res.messages);
    } catch {
      // ignore
    } finally {
      setLoadingChat(false);
    }
  }, [token, activePeer?.id, isOnline]);

  useEffect(() => {
    void loadFriendsList();
  }, [loadFriendsList, friendsRefreshTick]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  // Append incoming real-time SSE message if it belongs to the active room
  useEffect(() => {
    if (!incomingChatMessage) return;
    const expectedRoomId = activePeer
      ? currentUser.id < activePeer.id
        ? `dm:${currentUser.id}:${activePeer.id}`
        : `dm:${activePeer.id}:${currentUser.id}`
      : 'global';

    if (incomingChatMessage.roomId !== expectedRoomId) return;

    setMessages((prev) => {
      if (prev.some((m) => m.id === incomingChatMessage.id)) return prev;
      return [...prev, incomingChatMessage];
    });
  }, [incomingChatMessage, activePeer, currentUser.id]);

  // Remove deleted message in real time via SSE
  useEffect(() => {
    if (!deletedChatMessageId) return;
    setMessages((prev) => prev.filter((m) => m.id !== deletedChatMessageId));
  }, [deletedChatMessageId]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, subTab]);

  // Close lightbox with Escape
  useEffect(() => {
    if (!lightboxImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImage]);

  const attachImageFile = async (file: File | Blob) => {
    if (!file.type || !file.type.startsWith('image/')) {
      showFeedback('err', 'Yalnızca görsel dosyaları (PNG, JPEG, WebP) eklenebilir.');
      return;
    }
    if (file.type === 'image/svg+xml') {
      showFeedback('err', 'Güvenlik nedeniyle SVG dosyaları desteklenmiyor.');
      return;
    }
    setCompressingImage(true);
    try {
      let dataUrl = await compressImageFile(file, { maxDim: 1200, quality: 0.78 });
      if (dataUrl.length > 1_350_000) {
        dataUrl = await compressImageFile(file, { maxDim: 860, quality: 0.68 });
      }
      if (dataUrl.length > 1_380_000) {
        showFeedback('err', 'Görsel sıkıştırıldıktan sonra bile çok büyük. Daha küçük bir görsel seçin.');
        return;
      }
      setPendingImage(dataUrl);
    } catch {
      showFeedback('err', 'Görsel işlenemedi.');
    } finally {
      setCompressingImage(false);
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await attachImageFile(file);
  };

  const handleInputPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          void attachImageFile(blob);
          return;
        }
      }
    }
  };

  const handleDropImage = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (!isOnline) return;
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (file) void attachImageFile(file);
  };

  const draftEnglishCheck = draft.trim() ? validateEnglishOnlyMessage(draft) : { ok: true as const };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if ((!text && !pendingImage) || sending || compressingImage || !isOnline) return;
    if (text && !validateEnglishOnlyMessage(text).ok) {
      showFeedback('err', t.social.englishOnlyBlocked);
      return;
    }
    setSending(true);
    try {
      const res = await sendChatMessage(token, text, activePeer?.id ?? null, pendingImage);
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setDraft('');
      setPendingImage(null);
    } catch (err) {
      showFeedback('err', err instanceof ApiError ? err.message : 'Mesaj gönderilemedi.');
    } finally {
      setSending(false);
    }
  };

  const handleSearchUsers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !isOnline) return;
    setSearching(true);
    try {
      const res = await searchUsersApi(token, searchQuery.trim());
      setSearchResults(res.users);
    } catch (err) {
      showFeedback('err', err instanceof ApiError ? err.message : 'Arama yapılamadı.');
    } finally {
      setSearching(false);
    }
  };

  const handleSendFriendRequest = async (target: PublicPeerProfile) => {
    try {
      await sendFriendRequest(token, { targetUserId: target.id });
      showFeedback('ok', `${target.displayName} (@${target.username}) kişisine istek gönderildi!`);
      await loadFriendsList();
    } catch (err) {
      showFeedback('err', err instanceof ApiError ? err.message : 'İstek gönderilemedi.');
    }
  };

  const handleAccept = async (fr: FriendshipEntry) => {
    try {
      await acceptFriendRequest(token, fr.friendshipId);
      showFeedback('ok', `${fr.peer.displayName} artık arkadaşın!`);
      await loadFriendsList();
    } catch (err) {
      showFeedback('err', err instanceof ApiError ? err.message : 'İstek kabul edilemedi.');
    }
  };

  const handleRemove = async (fr: FriendshipEntry) => {
    try {
      await removeFriendship(token, fr.friendshipId);
      if (activePeer?.id === fr.peer.id) setActivePeer(null);
      await loadFriendsList();
    } catch (err) {
      showFeedback('err', err instanceof ApiError ? err.message : 'İşlem başarısız.');
    }
  };

  const handleNudge = async (peer: PublicPeerProfile) => {
    try {
      await nudgeFriend(token, peer.id);
      showFeedback('ok', `${peer.displayName} kişisine çalışma bildirimi gönderildi!`);
    } catch (err) {
      showFeedback('err', err instanceof ApiError ? err.message : 'Bildirim gönderilemedi.');
    }
  };

  const handleChatWordClick = async (rawToken: string) => {
    const clean = rawToken.toLowerCase().replace(/[^a-z'-]/g, '');
    if (clean.length < 2) return;
    const hit = await lookupInOfflineLexicon(clean);
    if (hit) setWordPopup(hit);
  };

  const handleDeleteMessage = async (msgId: string) => {
    try {
      await deleteChatMessageApi(token, msgId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
    } catch (err) {
      showFeedback('err', err instanceof ApiError ? err.message : 'Mesaj silinemedi.');
    }
  };

  return (
    <div className="animate-fade-in space-y-4">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
            {t.social.eyebrow}
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
            {t.social.title}
          </h2>
        </div>

        <div className="grid grid-cols-3 rounded-xl border border-[#27272A] bg-[#18181B] p-1">
          <button
            type="button"
            onClick={() => setSubTab('feed')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
              subTab === 'feed' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Rss className="h-3.5 w-3.5" />
            Akış
          </button>
          <button
            type="button"
            onClick={() => setSubTab('chat')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
              subTab === 'chat' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {t.social.chatTab}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('friends')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
              subTab === 'friends' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {t.social.friendsTab}
            {incoming.length > 0 && (
              <span className="rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] text-white">
                {incoming.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{t.social.offlineNotice}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`animate-slide-up rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 0: ENGLISH-ONLY SOCIAL FEED (Learn English Social Media)      */}
      {/* ================================================================= */}
      {subTab === 'feed' && (
        <EnglishFeed
          token={token}
          currentUser={currentUser}
          isOnline={isOnline}
          ttsRate={ttsRate}
          ttsVoiceName={ttsVoiceName}
          feedRefreshTick={feedRefreshTick}
          onInspectUser={(u) => setProfileModalUser(u)}
          onOpenLightbox={(url) => setLightboxImage(url)}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1: REAL-TIME ENGLISH CHAT ROOM & FRIEND DMs                   */}
      {/* ================================================================= */}
      {subTab === 'chat' && (
        <div className="space-y-3">
          {/* Room Switcher Strip */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActivePeer(null)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                activePeer === null
                  ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                  : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
              }`}
            >
              <Globe2 className="h-4 w-4 text-[#FF4D00]" />
              #english-lounge
            </button>

            {friends.map((fr) => {
              const active = activePeer?.id === fr.peer.id;
              return (
                <button
                  key={fr.friendshipId}
                  type="button"
                  onClick={() => setActivePeer(fr.peer)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                      : 'border-[#27272A] bg-[#18181B] text-zinc-300 hover:border-zinc-500'
                  }`}
                >
                  <UserAvatar avatar={fr.peer.avatar} name={fr.peer.displayName} size="xs" />
                  <span className="max-w-[110px] truncate">{fr.peer.displayName}</span>
                </button>
              );
            })}
          </div>

          {/* Chat Container */}
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                setDragActive(true);
              }
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setDragActive(false);
            }}
            onDrop={handleDropImage}
            className={`card-surface relative flex h-[540px] min-w-0 flex-col overflow-hidden rounded-3xl transition ${
              dragActive ? 'ring-2 ring-[#FF4D00]' : ''
            }`}
          >
            {dragActive && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#09090B]/85 backdrop-blur-xs">
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#FF4D00] bg-[#18181B] px-6 py-5 text-center">
                  <ImagePlus className="h-7 w-7 text-[#FF4D00]" />
                  <p className="text-sm font-bold text-white">Görseli sohbete bırak</p>
                  <p className="text-[11px] text-zinc-400">Otomatik sıkıştırılıp eklenecek</p>
                </div>
              </div>
            )}
            {/* Chat Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272A] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {activePeer ? (
                  <button
                    type="button"
                    onClick={() =>
                      setProfileModalUser({
                        id: activePeer.id,
                        displayName: activePeer.displayName,
                        username: activePeer.username,
                        avatar: activePeer.avatar,
                        avatarFrame: activePeer.avatarFrame,
                        profileBanner: activePeer.profileBanner,
                        profileTheme: activePeer.profileTheme,
                        statusText: activePeer.statusText,
                        showcaseQuote: activePeer.showcaseQuote,
                        englishLevel: activePeer.englishLevel,
                        bio: activePeer.bio || '',
                      })
                    }
                    title={t.social.viewProfileTooltip}
                    className="flex min-w-0 items-center gap-2.5 text-left transition hover:opacity-90"
                  >
                    <UserAvatar
                      avatar={activePeer.avatar}
                      frame={activePeer.avatarFrame}
                      name={activePeer.displayName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white">
                          {activePeer.displayName}
                        </span>
                        <span className="rounded bg-[#FF4D00]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FF4D00]">
                          {activePeer.englishLevel}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-500">@{activePeer.username} • DM</span>
                    </div>
                  </button>
                ) : (
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">#english-lounge</span>
                      <span className="rounded-full border border-[#FF4D00]/40 bg-[#FF4D00]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FF4D00]">
                        {t.social.englishOnlyBadge}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400">{t.social.tapWordHint}</div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  setIcebreaker(
                    ENGLISH_ICEBREAKERS[Math.floor(Math.random() * ENGLISH_ICEBREAKERS.length)]
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:border-[#FF4D00] hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#FF4D00]" />
                {t.social.icebreakerBtn}
              </button>
            </div>

            {/* Permanent English-Only Rule Micro-Banner */}
            <div className="border-b border-[#27272A]/80 bg-[#09090B]/60 px-4 py-1.5 text-[11px] text-zinc-400">
              <strong className="font-mono text-[#FF4D00]">ENGLISH ONLY:</strong>{' '}
              {t.social.englishOnlyRule}
            </div>

            {/* Icebreaker Prompt Banner */}
            {icebreaker && (
              <div className="flex items-center justify-between gap-2 border-b border-[#27272A] bg-[#FF4D00]/10 px-4 py-2 text-xs text-zinc-100">
                <span className="min-w-0 flex-1">
                  <strong className="text-[#FF4D00]">Konu:</strong> {icebreaker}
                </span>
                <button
                  type="button"
                  onClick={() => setIcebreaker(null)}
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Instant Offline Dictionary Word Popup */}
            {wordPopup && (
              <div className="flex items-start justify-between gap-2 border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                    <strong className="text-white">{wordPopup.word}</strong>
                    {wordPopup.ipa && (
                      <span className="font-mono text-[11px] text-[#FF4D00]">{wordPopup.ipa}</span>
                    )}
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                      {wordPopup.posTr}
                    </span>
                  </div>
                  <p className="mt-0.5 text-zinc-200">{wordPopup.definition}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWordPopup(null)}
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Messages Scroll Area */}
            <div className="flex-1 space-y-3 overflow-y-auto p-3.5 sm:p-4">
              {loadingChat ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-500">
                  <Loader2 className="h-4 w-4 animate-spin text-[#FF4D00]" />
                  <span>Mesajlar yükleniyor...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500">
                  Henüz mesaj yok. İlk İngilizce mesajı sen yaz — örn:{' '}
                  <span className="font-mono text-zinc-300">
                    “Hey everyone! How is your English practice going today?”
                  </span>
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.senderId === currentUser.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex items-start gap-2.5 ${isMine ? 'flex-row-reverse' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setProfileModalUser({
                            id: m.senderId,
                            displayName: m.senderDisplayName,
                            username: m.senderUsername,
                            avatar: m.senderAvatar,
                            avatarFrame: m.senderAvatarFrame,
                            profileBanner: m.senderBanner,
                            profileTheme: m.senderTheme,
                            statusText: m.senderStatus,
                            showcaseQuote: m.senderQuote,
                            englishLevel: m.senderLevel,
                            bio: isMine ? currentUser.bio : m.senderBio || '',
                          })
                        }
                        title={t.social.viewProfileTooltip}
                        className="shrink-0 rounded-xl transition hover:opacity-85 focus:outline-none"
                      >
                        <UserAvatar
                          avatar={m.senderAvatar}
                          frame={m.senderAvatarFrame}
                          name={m.senderDisplayName}
                          size="sm"
                        />
                      </button>
                      <div
                        className={`min-w-0 max-w-[82%] space-y-1 ${
                          isMine ? 'items-end text-right' : 'items-start text-left'
                        }`}
                      >
                        <div
                          className={`flex items-center gap-1.5 text-[11px] ${
                            isMine ? 'justify-end' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setProfileModalUser({
                                id: m.senderId,
                                displayName: m.senderDisplayName,
                                username: m.senderUsername,
                                avatar: m.senderAvatar,
                                avatarFrame: m.senderAvatarFrame,
                                profileBanner: m.senderBanner,
                                profileTheme: m.senderTheme,
                                statusText: m.senderStatus,
                                showcaseQuote: m.senderQuote,
                                englishLevel: m.senderLevel,
                                bio: isMine ? currentUser.bio : m.senderBio || '',
                              })
                            }
                            className="font-bold text-zinc-200 hover:text-[#FF4D00] hover:underline"
                          >
                            {m.senderDisplayName}
                          </button>
                          <span className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[9px] text-zinc-400">
                            {m.senderLevel}
                          </span>
                          <span className="font-mono text-[9.5px] text-zinc-600">
                            {new Date(m.createdAt).toLocaleTimeString('tr-TR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <div
                          className={`inline-flex max-w-full flex-col gap-2 rounded-2xl px-3 py-2.5 text-left text-xs leading-relaxed sm:text-sm ${
                            isMine
                              ? 'bg-[#FF4D00] text-white'
                              : 'border border-[#27272A] bg-[#09090B] text-zinc-100'
                          }`}
                        >
                          {m.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxImage(m.imageUrl || null)}
                              className="group relative block overflow-hidden rounded-xl border border-black/25 bg-black/20 focus:outline-none"
                              title="Görseli büyüt"
                            >
                              <img
                                src={m.imageUrl}
                                alt="Sohbet görseli"
                                loading="lazy"
                                className="max-h-60 w-auto max-w-full cursor-zoom-in rounded-xl object-contain transition group-hover:brightness-105"
                              />
                            </button>
                          )}

                          <div className="flex items-start justify-between gap-2">
                            {m.content ? (
                              <p className="min-w-0 break-words">
                                {m.content.split(/(\s+)/).map((tok, idx) =>
                                  /^[A-Za-z]/.test(tok) ? (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => void handleChatWordClick(tok)}
                                      className="inline rounded px-0.5 hover:bg-black/20 hover:underline"
                                    >
                                      {tok}
                                    </button>
                                  ) : (
                                    <React.Fragment key={idx}>{tok}</React.Fragment>
                                  )
                                )}
                              </p>
                            ) : (
                              <span className="text-[10px] opacity-75">Görsel</span>
                            )}

                            <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
                              {m.content && (
                                <button
                                  type="button"
                                  title="Mesajı sesli dinle"
                                  onClick={() =>
                                    speakText(m.content, { rate: ttsRate, voiceName: ttsVoiceName })
                                  }
                                  className={`opacity-70 transition hover:opacity-100 ${
                                    isMine ? 'text-white' : 'text-[#FF4D00]'
                                  }`}
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {(isMine || currentUser.role === 'admin') && (
                                <button
                                  type="button"
                                  title={
                                    currentUser.role === 'admin' && !isMine
                                      ? 'Mesajı sil (Admin moderasyon)'
                                      : 'Mesajı sil'
                                  }
                                  onClick={() => void handleDeleteMessage(m.id)}
                                  className={`opacity-65 transition hover:opacity-100 ${
                                    isMine
                                      ? 'text-white/90 hover:text-white'
                                      : 'text-zinc-500 hover:text-rose-400'
                                  }`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Pending Image Preview Strip */}
            {(pendingImage || compressingImage) && (
              <div className="flex items-center justify-between gap-2.5 border-t border-[#27272A] bg-[#141417] px-3 py-2">
                {compressingImage ? (
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <Loader2 className="h-4 w-4 animate-spin text-[#FF4D00]" />
                    <span>Görsel sıkıştırılıyor...</span>
                  </div>
                ) : (
                  pendingImage && (
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={pendingImage}
                        alt="Gönderilecek görsel"
                        className="h-12 w-12 shrink-0 rounded-lg border border-[#27272A] object-cover"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          Görsel hazır
                        </div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          ~{Math.max(1, Math.round((pendingImage.length * 0.75) / 1024))} KB •
                          İstersen açıklama ekle
                        </div>
                      </div>
                    </div>
                  )
                )}
                {pendingImage && !compressingImage && (
                  <button
                    type="button"
                    onClick={() => setPendingImage(null)}
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-rose-400"
                    aria-label="Görseli kaldır"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {/* Live English-Only Warning while typing non-English */}
            {!draftEnglishCheck.ok && (
              <div className="border-t border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-200">
                {t.social.englishOnlyBlocked}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-[#27272A] bg-[#09090B]/70 p-2.5 sm:p-3"
            >
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleImageFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={!isOnline || compressingImage}
                onClick={() => imageInputRef.current?.click()}
                title="Görsel ekle (veya Ctrl+V yapıştır)"
                aria-label="Görsel ekle"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#27272A] bg-[#18181B] text-zinc-300 transition hover:border-[#FF4D00] hover:text-white disabled:opacity-40"
              >
                <ImagePlus className="h-4 w-4" />
              </button>
              <input
                type="text"
                maxLength={600}
                disabled={!isOnline}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={handleInputPaste}
                placeholder={
                  pendingImage
                    ? t.social.placeholderCaption
                    : activePeer
                      ? `Write to ${activePeer.displayName} in English...`
                      : t.social.placeholderGlobal
                }
                className={`min-w-0 flex-1 rounded-xl border bg-[#18181B] px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none disabled:opacity-50 ${
                  !draftEnglishCheck.ok
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-[#27272A] focus:border-[#FF4D00]'
                }`}
              />
              <button
                type="submit"
                disabled={
                  sending ||
                  compressingImage ||
                  (!draft.trim() && !pendingImage) ||
                  !draftEnglishCheck.ok ||
                  !isOnline
                }
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00] text-white transition hover:bg-[#FF621F] active:scale-95 disabled:opacity-40"
                aria-label="Mesaj gönder"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Steam-Style User Profile Inspection Modal */}
      {profileModalUser && (
        <SteamProfileModal
          token={token}
          userId={profileModalUser.id}
          fallback={profileModalUser}
          onClose={() => setProfileModalUser(null)}
        />
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Kapat"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-[#18181B] text-white hover:border-[#FF4D00]"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Büyütülmüş sohbet görseli"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[94vw] rounded-2xl border border-[#27272A] object-contain shadow-2xl"
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: FRIENDS, SEARCH, REQUESTS & NUDGE NOTIFICATIONS            */}
      {/* ================================================================= */}
      {subTab === 'friends' && (
        <div className="space-y-4">
          {/* Search & Add Friends */}
          <div className="card-surface space-y-3 rounded-2xl p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              {t.social.friendsSearchTitle}
            </h3>
            <form onSubmit={handleSearchUsers} className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.social.friendsSearchPlaceholder}
                  className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-2.5 pl-9 pr-3 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={searching || !isOnline}
                className="shrink-0 rounded-xl bg-[#FF4D00] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#FF621F]"
              >
                {searching ? '...' : t.social.searchBtn}
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="space-y-2 pt-1">
                {searchResults.map((u) => {
                  const alreadyFriend = friends.some((f) => f.peer.id === u.id);
                  const alreadyPending =
                    incoming.some((f) => f.peer.id === u.id) ||
                    outgoing.some((f) => f.peer.id === u.id);
                  return (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#27272A] bg-[#09090B] p-3"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar avatar={u.avatar} name={u.displayName} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">
                              {u.displayName}
                            </span>
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-400">
                              {u.englishLevel}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-zinc-500">@{u.username}</div>
                        </div>
                      </div>
                      {alreadyFriend ? (
                        <span className="shrink-0 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                          Arkadaş
                        </span>
                      ) : alreadyPending ? (
                        <span className="shrink-0 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-400">
                          Bekliyor
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSendFriendRequest(u)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FF4D00] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#FF621F]"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Ekle
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Incoming Friend Requests */}
          {incoming.length > 0 && (
            <div className="card-surface space-y-2.5 rounded-2xl border-[#FF4D00]/40 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#FF4D00]">
                Gelen Arkadaşlık İstekleri ({incoming.length})
              </h3>
              {incoming.map((fr) => (
                <div
                  key={fr.friendshipId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#27272A] bg-[#09090B] p-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar avatar={fr.peer.avatar} name={fr.peer.displayName} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {fr.peer.displayName}
                      </div>
                      <div className="truncate text-[11px] text-zinc-500">@{fr.peer.username}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleAccept(fr)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Kabul Et
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemove(fr)}
                      className="rounded-lg border border-[#27272A] bg-[#18181B] p-1.5 text-zinc-400 hover:text-rose-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Accepted Friends List */}
          <div className="card-surface space-y-2.5 rounded-2xl p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              {t.social.myFriendsTitle} ({friends.length})
            </h3>
            {friends.length === 0 ? (
              <p className="py-4 text-center text-xs text-zinc-500">{t.social.noFriendsYet}</p>
            ) : (
              <div className="space-y-2">
                {friends.map((fr) => (
                  <div
                    key={fr.friendshipId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#27272A] bg-[#09090B] p-3"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setProfileModalUser({
                          id: fr.peer.id,
                          displayName: fr.peer.displayName,
                          username: fr.peer.username,
                          avatar: fr.peer.avatar,
                          avatarFrame: fr.peer.avatarFrame,
                          profileBanner: fr.peer.profileBanner,
                          profileTheme: fr.peer.profileTheme,
                          statusText: fr.peer.statusText,
                          showcaseQuote: fr.peer.showcaseQuote,
                          englishLevel: fr.peer.englishLevel,
                          bio: fr.peer.bio || '',
                        })
                      }
                      title={t.social.viewProfileTooltip}
                      className="flex min-w-0 items-center gap-2.5 text-left transition hover:opacity-90"
                    >
                      <UserAvatar
                        avatar={fr.peer.avatar}
                        frame={fr.peer.avatarFrame}
                        name={fr.peer.displayName}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-white">
                            {fr.peer.displayName}
                          </span>
                          <span className="rounded bg-[#FF4D00]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FF4D00]">
                            {fr.peer.englishLevel}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-zinc-500">
                          @{fr.peer.username}
                          {fr.peer.bio ? ` • ${fr.peer.bio}` : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActivePeer(fr.peer);
                          setSubTab('chat');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#FF4D00] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#FF621F]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        {t.social.messageBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleNudge(fr.peer)}
                        title={t.social.nudgeBtn}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#27272A] bg-[#18181B] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-[#FF4D00]"
                      >
                        <BellRing className="h-3.5 w-3.5 text-[#FF4D00]" />
                        {t.social.nudgeBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemove(fr)}
                        title="Arkadaşlıktan çıkar"
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {outgoing.length > 0 && (
            <div className="card-surface space-y-2 rounded-2xl p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                Gönderilen İstekler ({outgoing.length})
              </h3>
              {outgoing.map((fr) => (
                <div
                  key={fr.friendshipId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs"
                >
                  <span className="truncate text-zinc-300">
                    {fr.peer.displayName} (@{fr.peer.username})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRemove(fr)}
                    className="text-[11px] text-zinc-500 hover:text-rose-400"
                  >
                    İptal Et
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
