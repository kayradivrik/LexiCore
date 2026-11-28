import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Volume2,
  Trash2,
  ImagePlus,
  Send,
  X,
  BookOpen,
  Loader2,
  Sparkles,
  Code2,
  HelpCircle,
  Trophy,
  Globe2,
} from 'lucide-react';
import {
  ApiError,
  createFeedCommentApi,
  createFeedPostApi,
  deleteFeedCommentApi,
  deleteFeedPostApi,
  fetchFeedPosts,
  toggleFeedLikeApi,
  type AuthUser,
  type FeedPost,
} from '../../utils/api';
import { compressImageFile } from '../../utils/avatars';
import { validateEnglishOnlyMessage } from '../../utils/englishGuard';
import { useI18n } from '../../utils/i18n';
import { lookupInOfflineLexicon, type LexiconWord } from '../../utils/lexicon';
import { speakText } from '../../utils/speech';
import { UserAvatar } from '../common/UserAvatar';

interface EnglishFeedProps {
  token: string;
  currentUser: AuthUser;
  isOnline: boolean;
  ttsRate: number;
  ttsVoiceName: string;
  feedRefreshTick: number;
  onInspectUser: (user: {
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
  }) => void;
  onOpenLightbox: (url: string) => void;
}

const FEED_CATEGORIES = [
  { id: 'daily', label: 'Daily English', icon: Globe2, color: '#FF4D00' },
  { id: 'it', label: 'IT & Tech', icon: Code2, color: '#06B6D4' },
  { id: 'word', label: 'Word of the Day', icon: Sparkles, color: '#F59E0B' },
  { id: 'question', label: 'Ask in English', icon: HelpCircle, color: '#8B5CF6' },
  { id: 'win', label: 'Milestone', icon: Trophy, color: '#10B981' },
];

export const EnglishFeed: React.FC<EnglishFeedProps> = ({
  token,
  currentUser,
  isOnline,
  ttsRate,
  ttsVoiceName,
  feedRefreshTick,
  onInspectUser,
  onOpenLightbox,
}) => {
  const { t } = useI18n();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState<string>('all');

  // New Post Composer
  const [category, setCategory] = useState<string>('daily');
  const [content, setContent] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Word Lookup + Comments
  const [wordPopup, setWordPopup] = useState<LexiconWord | null>(null);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentSending, setCommentSending] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    if (!isOnline) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetchFeedPosts(token);
      setPosts(res.posts);
    } catch {
      // ignore offline
    } finally {
      setLoading(false);
    }
  }, [token, isOnline]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts, feedRefreshTick]);

  const draftCheck = content.trim() ? validateEnglishOnlyMessage(content) : { ok: true as const };

  const attachImage = async (file: File | Blob) => {
    if (!file.type || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setError('Yalnızca PNG, JPEG veya WebP görsel eklenebilir.');
      return;
    }
    setCompressing(true);
    setError(null);
    try {
      let dataUrl = await compressImageFile(file, { maxDim: 1200, quality: 0.78 });
      if (dataUrl.length > 1_350_000) {
        dataUrl = await compressImageFile(file, { maxDim: 860, quality: 0.68 });
      }
      setPendingImage(dataUrl);
    } catch {
      setError('Görsel sıkıştırılamadı.');
    } finally {
      setCompressing(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = content.trim();
    if ((!clean && !pendingImage) || posting || !isOnline) return;
    if (clean && !validateEnglishOnlyMessage(clean).ok) {
      setError(t.social.englishOnlyBlocked);
      return;
    }
    setPosting(true);
    setError(null);
    try {
      const res = await createFeedPostApi(token, {
        category,
        content: clean,
        imageUrl: pendingImage,
      });
      setPosts((prev) => [res.post, ...prev.filter((p) => p.id !== res.post.id)]);
      setContent('');
      setPendingImage(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Paylaşım gönderilemedi.');
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (postId: string) => {
    if (!isOnline) return;
    try {
      const res = await toggleFeedLikeApi(token, postId);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, likedByMe: res.liked, likesCount: res.likesCount } : p
        )
      );
    } catch {
      // ignore
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await deleteFeedPostApi(token, postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch {
      // ignore
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (commentDrafts[postId] || '').trim();
    if (!text || !isOnline) return;
    if (!validateEnglishOnlyMessage(text).ok) {
      setError(t.social.englishOnlyBlocked);
      return;
    }
    setCommentSending(postId);
    setError(null);
    try {
      const res = await createFeedCommentApi(token, postId, text);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments: [...p.comments, res.comment] } : p
        )
      );
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Yorum gönderilemedi.');
    } finally {
      setCommentSending(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    try {
      await deleteFeedCommentApi(token, commentId);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
            : p
        )
      );
    } catch {
      // ignore
    }
  };

  const handleWordClick = async (rawToken: string) => {
    const clean = rawToken.toLowerCase().replace(/[^a-z'-]/g, '');
    if (clean.length < 2) return;
    const hit = await lookupInOfflineLexicon(clean);
    if (hit) setWordPopup(hit);
  };

  const filteredPosts =
    filterCat === 'all' ? posts : posts.filter((p) => p.category === filterCat);

  return (
    <div className="space-y-4">
      {/* English-Only Feed Composer */}
      <form
        onSubmit={handlePublish}
        className="card-surface space-y-3 rounded-3xl p-4 shadow-xl shadow-black/25"
      >
        <div className="flex items-start gap-3">
          <UserAvatar
            avatar={currentUser.avatar}
            frame={currentUser.avatarFrame}
            name={currentUser.displayName}
            size="md"
          />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {FEED_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      active
                        ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                        : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="h-3 w-3" style={{ color: cat.color }} />
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={3}
              maxLength={800}
              disabled={!isOnline}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onPaste={(e) => {
                const item = Array.from(e.clipboardData?.items || []).find((i) =>
                  i.type.startsWith('image/')
                );
                const blob = item?.getAsFile();
                if (blob) {
                  e.preventDefault();
                  void attachImage(blob);
                }
              }}
              placeholder="Share your daily English thought, an IT term you learned, or ask a question in English... (English Only)"
              className={`w-full resize-none rounded-2xl border bg-[#09090B] p-3 text-sm text-white placeholder-zinc-500 focus:outline-none ${
                !draftCheck.ok
                  ? 'border-rose-500 focus:border-rose-400'
                  : 'border-[#27272A] focus:border-[#FF4D00]'
              }`}
            />

            {!draftCheck.ok && (
              <p className="text-[11px] font-semibold text-rose-300">
                {t.social.englishOnlyBlocked}
              </p>
            )}

            {pendingImage && (
              <div className="relative inline-block overflow-hidden rounded-2xl border border-[#27272A]">
                <img
                  src={pendingImage}
                  alt="Preview"
                  className="max-h-48 w-auto rounded-2xl object-contain"
                />
                <button
                  type="button"
                  onClick={() => setPendingImage(null)}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {error && <p className="text-xs font-semibold text-rose-400">{error}</p>}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void attachImage(f);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={!isOnline || compressing}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:border-[#FF4D00] hover:text-white"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[#FF4D00]" />
                  {compressing ? 'Sıkıştırılıyor...' : 'Görsel Ekle'}
                </button>
                <span className="hidden font-mono text-[10px] text-zinc-500 sm:inline">
                  ENGLISH ONLY FEED • {content.length}/800
                </span>
              </div>

              <button
                type="submit"
                disabled={
                  posting ||
                  compressing ||
                  !isOnline ||
                  !draftCheck.ok ||
                  (!content.trim() && !pendingImage)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF4D00] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#FF621F] disabled:opacity-40"
              >
                {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Paylaş
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Instant Offline 45k Word Lookup Banner */}
      {wordPopup && (
        <div className="flex items-start justify-between gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs">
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
            <p className="mt-1 text-zinc-200">{wordPopup.definition}</p>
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

      {/* Category Filter Pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFilterCat('all')}
          className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
            filterCat === 'all'
              ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
              : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
          }`}
        >
          Tümü ({posts.length})
        </button>
        {FEED_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setFilterCat(cat.id)}
            className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              filterCat === cat.id
                ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Posts Feed Stream */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#FF4D00]" />
          <span>İngilizce akış yükleniyor...</span>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="card-surface rounded-3xl p-8 text-center text-xs text-zinc-500">
          Bu kategoride henüz paylaşım yok. İlk İngilizce gönderini yukarıdan paylaş — örn:{' '}
          <span className="font-mono text-zinc-300">
            “Today I learned what idempotent APIs mean in backend engineering!”
          </span>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredPosts.map((post) => {
            const catMeta =
              FEED_CATEGORIES.find((c) => c.id === post.category) ?? FEED_CATEGORIES[0];
            const isMine = post.authorId === currentUser.id;
            const commentsOpen = Boolean(openComments[post.id]);
            const cDraft = commentDrafts[post.id] || '';
            const cCheck = cDraft.trim() ? validateEnglishOnlyMessage(cDraft) : { ok: true as const };

            return (
              <article
                key={post.id}
                className="card-surface space-y-3 rounded-3xl p-4 transition hover:border-zinc-700"
              >
                {/* Author Header */}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onInspectUser({
                        id: post.authorId,
                        displayName: post.authorDisplayName,
                        username: post.authorUsername,
                        avatar: post.authorAvatar,
                        avatarFrame: post.authorAvatarFrame,
                        profileBanner: post.authorBanner,
                        profileTheme: post.authorTheme,
                        statusText: post.authorStatus,
                        showcaseQuote: post.authorQuote,
                        englishLevel: post.authorLevel,
                        bio: post.authorBio || '',
                      })
                    }
                    className="flex min-w-0 items-center gap-2.5 text-left transition hover:opacity-90"
                  >
                    <UserAvatar
                      avatar={post.authorAvatar}
                      frame={post.authorAvatarFrame}
                      name={post.authorDisplayName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white hover:text-[#FF4D00]">
                          {post.authorDisplayName}
                        </span>
                        <span className="rounded bg-[#FF4D00]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FF4D00]">
                          {post.authorLevel}
                        </span>
                        <span
                          className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                          style={{
                            backgroundColor: `${catMeta.color}1e`,
                            color: catMeta.color,
                          }}
                        >
                          {catMeta.label}
                        </span>
                      </div>
                      <div className="font-mono text-[10.5px] text-zinc-500">
                        @{post.authorUsername} •{' '}
                        {new Date(post.createdAt).toLocaleString('tr-TR', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </button>

                  {(isMine || currentUser.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePost(post.id)}
                      title="Gönderiyi sil"
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Clickable English Post Body */}
                {post.content && (
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-100">
                    {post.content.split(/(\s+)/).map((tok, idx) =>
                      /^[A-Za-z]/.test(tok) ? (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => void handleWordClick(tok)}
                          className="inline rounded px-0.5 hover:bg-[#FF4D00]/20 hover:underline"
                        >
                          {tok}
                        </button>
                      ) : (
                        <React.Fragment key={idx}>{tok}</React.Fragment>
                      )
                    )}
                  </p>
                )}

                {/* Post Image */}
                {post.imageUrl && (
                  <button
                    type="button"
                    onClick={() => onOpenLightbox(post.imageUrl || '')}
                    className="block overflow-hidden rounded-2xl border border-[#27272A] bg-black/30"
                  >
                    <img
                      src={post.imageUrl}
                      alt="Gönderi görseli"
                      loading="lazy"
                      className="max-h-96 w-full cursor-zoom-in object-contain"
                    />
                  </button>
                )}

                {/* Action Bar: Like, Comment, Listen (TTS) */}
                <div className="flex items-center justify-between border-t border-[#27272A] pt-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLike(post.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
                        post.likedByMe
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'text-zinc-400 hover:bg-[#09090B] hover:text-zinc-200'
                      }`}
                    >
                      <Heart
                        className={`h-4 w-4 ${post.likedByMe ? 'fill-rose-500 text-rose-500' : ''}`}
                      />
                      <span className="font-mono">{post.likesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold text-zinc-400 transition hover:bg-[#09090B] hover:text-zinc-200"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span className="font-mono">{post.comments.length}</span>
                    </button>
                  </div>

                  {post.content && (
                    <button
                      type="button"
                      onClick={() =>
                        speakText(post.content, { rate: ttsRate, voiceName: ttsVoiceName })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:border-[#FF4D00] hover:text-white"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-[#FF4D00]" />
                      Dinle
                    </button>
                  )}
                </div>

                {/* Comments Drawer */}
                {commentsOpen && (
                  <div className="space-y-2.5 border-t border-[#27272A] pt-3">
                    {post.comments.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start justify-between gap-2 rounded-2xl border border-[#27272A]/80 bg-[#09090B] p-2.5"
                      >
                        <div className="flex min-w-0 items-start gap-2">
                          <UserAvatar
                            avatar={c.authorAvatar}
                            frame={c.authorAvatarFrame}
                            name={c.authorDisplayName}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <strong className="text-zinc-200">{c.authorDisplayName}</strong>
                              <span className="rounded bg-zinc-800 px-1 font-mono text-[9px] text-zinc-400">
                                {c.authorLevel}
                              </span>
                            </div>
                            <p className="mt-0.5 break-words text-xs text-zinc-300">{c.content}</p>
                          </div>
                        </div>
                        {(c.authorId === currentUser.id || currentUser.role === 'admin') && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteComment(post.id, c.id)}
                            className="shrink-0 p-1 text-zinc-600 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}

                    <form
                      onSubmit={(e) => void handleAddComment(post.id, e)}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={400}
                        value={cDraft}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder="Reply in English..."
                        className={`min-w-0 flex-1 rounded-xl border bg-[#09090B] px-3 py-2 text-xs text-white placeholder-zinc-600 focus:outline-none ${
                          !cCheck.ok
                            ? 'border-rose-500'
                            : 'border-[#27272A] focus:border-[#FF4D00]'
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={commentSending === post.id || !cDraft.trim() || !cCheck.ok}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00] text-white disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
