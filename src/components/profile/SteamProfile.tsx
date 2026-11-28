import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Camera,
  Check,
  Edit3,
  Flame,
  BookOpen,
  MessageSquare,
  Users,
  NotebookPen,
  Award,
  Quote,
  Terminal,
  Sparkles,
  ShieldCheck,
  ImagePlus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Layers,
} from 'lucide-react';
import {
  ApiError,
  fetchPublicSteamProfile,
  updateMyProfile,
  type AuthUser,
  type PublicSteamProfile,
} from '../../utils/api';
import {
  compressImageFile,
  ENGLISH_LEVELS,
  PRESET_AVATARS,
} from '../../utils/avatars';
import {
  getSteamBannerStyle,
  getSteamProfileTheme,
  STEAM_AVATAR_FRAMES,
  STEAM_BANNERS,
  STEAM_PROFILE_THEMES,
} from '../../utils/theme';
import type { DashboardStats } from '../../hooks/useStats';
import { PresetAvatarGlyph, UserAvatar } from '../common/UserAvatar';
import { computeSteamLevel } from './SteamProfileModal';

interface SteamProfileProps {
  token: string;
  user: AuthUser;
  stats: DashboardStats;
  onProfileUpdated: (user: AuthUser) => void;
}

export const SteamProfile: React.FC<SteamProfileProps> = ({
  token,
  user,
  stats,
  onProfileUpdated,
}) => {
  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const bannerFileRef = useRef<HTMLInputElement | null>(null);
  const profileRootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!profileRootRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.steam-reveal',
        { opacity: 0, y: 16 },
        {
          opacity: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }, profileRootRef);
    return () => ctx.revert();
  }, []);

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(user.displayName || user.username);
  const [avatar, setAvatar] = useState(user.avatar || 'preset:fox');
  const [avatarFrame, setAvatarFrame] = useState(user.avatarFrame || 'frame:signal');
  const [profileBanner, setProfileBanner] = useState(
    user.profileBanner || 'banner:obsidian-ember'
  );
  const [profileTheme, setProfileTheme] = useState(user.profileTheme || 'orange');
  const [englishLevel, setEnglishLevel] = useState(user.englishLevel || 'B1');
  const [statusText, setStatusText] = useState(user.statusText || '');
  const [showcaseQuote, setShowcaseQuote] = useState(user.showcaseQuote || '');
  const [bio, setBio] = useState(user.bio || '');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [serverStats, setServerStats] = useState<PublicSteamProfile['stats'] | null>(null);

  useEffect(() => {
    fetchPublicSteamProfile(token, user.id)
      .then((res) => setServerStats(res.profile.stats))
      .catch(() => {});
  }, [token, user.id]);

  const activeAccent = getSteamProfileTheme(profileTheme);

  const combinedStats = {
    learnedCount: Math.max(stats.learnedCards, serverStats?.learnedCount || 0),
    streakCount: Math.max(stats.activeStreak, serverStats?.streakCount || 0),
    notesCount: Math.max(stats.notesCount, serverStats?.notesCount || 0),
    postsCount: serverStats?.postsCount || 0,
    friendsCount: serverStats?.friendsCount || 0,
    totalCards: stats.totalCards,
  };

  const { level, xpPercent } = computeSteamLevel(combinedStats);

  const badges = [
    {
      id: 'speaker',
      title: 'English Pioneer',
      desc: 'LexiCore English-Only topluluk üyesi',
      unlocked: true,
      color: activeAccent.accent,
    },
    {
      id: 'it-pro',
      title: 'IT Architect',
      desc: '48+ IT & Yazılım Pro kelime havuzu aktif',
      unlocked: combinedStats.totalCards >= 80,
      color: '#06B6D4',
    },
    {
      id: 'streak',
      title: 'Unstoppable Streak',
      desc: '3+ gün kesintisiz İngilizce çalışması',
      unlocked: combinedStats.streakCount >= 3,
      color: '#F59E0B',
    },
    {
      id: 'vocab',
      title: 'Vocab Grinder',
      desc: '20+ kelimeyi SM-2 ile öğrendi',
      unlocked: combinedStats.learnedCount >= 20,
      color: '#10B981',
    },
    {
      id: 'social',
      title: 'Social Contributor',
      desc: 'İngilizce sosyal akışta paylaşım yaptı',
      unlocked: combinedStats.postsCount >= 1,
      color: '#8B5CF6',
    },
    {
      id: 'notes',
      title: 'Knowledge Keeper',
      desc: 'Ders notları oluşturdu',
      unlocked: combinedStats.notesCount >= 1,
      color: '#EC4899',
    },
  ];

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, {
        maxDim: 256,
        quality: 0.84,
        squareCrop: true,
      });
      setAvatar(dataUrl);
    } catch {
      setFeedback({ type: 'err', text: 'Avatar görseli işlenemedi.' });
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, {
        maxDim: 1280,
        quality: 0.78,
        squareCrop: false,
      });
      if (dataUrl.length > 1_150_000) {
        const smaller = await compressImageFile(file, { maxDim: 900, quality: 0.68 });
        setProfileBanner(smaller);
      } else {
        setProfileBanner(dataUrl);
      }
    } catch {
      setFeedback({ type: 'err', text: 'Profil arka planı işlenemedi.' });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await updateMyProfile(token, {
        displayName: displayName.trim(),
        avatar,
        avatarFrame,
        profileBanner,
        profileTheme,
        englishLevel,
        statusText: statusText.trim(),
        showcaseQuote: showcaseQuote.trim(),
        bio: bio.trim(),
      });
      onProfileUpdated(res.user);
      setFeedback({ type: 'ok', text: 'Steam tarzı profilin kalıcı olarak kaydedildi!' });
      setEditing(false);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Profil kaydedilemedi.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={profileRootRef} className="space-y-5">
      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`animate-slide-up flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEAM PROFILE HERO SHOWCASE CARD (LIVE PREVIEW WHILE EDITING!)      */}
      {/* =================================================================== */}
      <section
        className="steam-reveal overflow-hidden rounded-3xl border bg-[#121216]/95 shadow-2xl shadow-black/50"
        style={{ borderColor: `${activeAccent.accent}44` }}
      >
        {/* Steam Banner Cover */}
        <div
          className="relative h-40 w-full sm:h-52"
          style={getSteamBannerStyle(profileBanner)}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-[#121216] via-[#121216]/25 to-transparent" />

          {/* Top-right Edit Toggle */}
          <div className="absolute right-3 top-3 flex items-center gap-2 sm:right-4 sm:top-4">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/60 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-black/80"
            >
              <Edit3 className="h-3.5 w-3.5" style={{ color: activeAccent.accent }} />
              {editing ? 'Önizlemeyi Kapat' : 'Profili Özelleştir (Steam)'}
            </button>
          </div>
        </div>

        {/* Profile Identity Row */}
        <div className="relative px-4 pb-6 sm:px-6">
          <div className="-mt-12 flex flex-col justify-between gap-4 sm:-mt-14 sm:flex-row sm:items-end">
            <div className="flex min-w-0 items-end gap-4">
              <div className="relative shrink-0">
                <UserAvatar
                  avatar={avatar}
                  frame={avatarFrame}
                  name={displayName || user.username}
                  size="xl"
                />
                <span
                  title="Online"
                  className="absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-[#121216] bg-emerald-400"
                />
              </div>

              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                    {displayName || user.username}
                  </h2>
                  <span
                    className="rounded-lg px-2 py-0.5 font-mono text-xs font-bold"
                    style={{ backgroundColor: activeAccent.soft, color: activeAccent.accent }}
                  >
                    {englishLevel}
                  </span>
                  {user.role === 'admin' && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      ADMIN
                    </span>
                  )}
                </div>
                <p className="mt-0.5 font-mono text-xs text-zinc-400">
                  @{user.username} • Member since {new Date(user.createdAt).getFullYear()}
                </p>
              </div>
            </div>

            {/* Steam XP Level Box */}
            <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-[#27272A] bg-[#09090B]/90 px-4 py-2.5">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-full font-mono text-base font-extrabold text-white"
                style={{
                  border: `2.5px solid ${activeAccent.accent}`,
                  backgroundColor: activeAccent.soft,
                }}
              >
                {level}
              </div>
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  LexiCore Level
                </div>
                <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.max(8, xpPercent)}%`, backgroundColor: activeAccent.accent }}
                  />
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-zinc-500">{xpPercent}/100 XP</div>
              </div>
            </div>
          </div>

          {/* Steam Custom Status Strip */}
          {statusText && (
            <div
              className="mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold text-zinc-100"
              style={{
                borderColor: `${activeAccent.accent}44`,
                backgroundColor: activeAccent.soft,
              }}
            >
              <Terminal className="h-4 w-4 shrink-0" style={{ color: activeAccent.accent }} />
              <span className="min-w-0 break-words">{statusText}</span>
            </div>
          )}

          {/* Main Steam Showcase Grid */}
          <div className="mt-5 grid gap-4 lg:grid-cols-3">
            {/* Left 2 cols: About Me + Showcase Quote + Stats */}
            <div className="space-y-4 lg:col-span-2">
              <div className="rounded-2xl border border-[#27272A] bg-[#09090B]/85 p-4">
                <div
                  className="font-mono text-[10px] font-bold uppercase tracking-widest"
                  style={{ color: activeAccent.accent }}
                >
                  Hakkımda / About Me
                </div>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-200 sm:text-sm">
                  {bio ||
                    'Henüz Hakkımda yazını doldurmadın. Yukarıdaki "Profili Özelleştir" butonundan kendini tanıtabilirsin.'}
                </p>
              </div>

              {showcaseQuote && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-[#27272A] bg-[#09090B]/85 p-4">
                  <Quote className="mt-0.5 h-4 w-4 shrink-0" style={{ color: activeAccent.accent }} />
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Featured English Quote / Word
                    </div>
                    <p className="mt-1 text-sm font-medium italic text-zinc-100">
                      “{showcaseQuote}”
                    </p>
                  </div>
                </div>
              )}

              {/* Stats Showcase */}
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                {[
                  { icon: BookOpen, label: 'Öğrenilen', value: combinedStats.learnedCount, color: '#10B981' },
                  { icon: Layers, label: 'Toplam Kart', value: combinedStats.totalCards, color: '#3B82F6' },
                  { icon: Flame, label: 'Seri', value: combinedStats.streakCount, color: '#FF4D00' },
                  { icon: NotebookPen, label: 'Notlar', value: combinedStats.notesCount, color: '#F59E0B' },
                  { icon: MessageSquare, label: 'Gönderi', value: combinedStats.postsCount, color: '#06B6D4' },
                  { icon: Users, label: 'Arkadaş', value: combinedStats.friendsCount, color: '#8B5CF6' },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <div
                      key={s.label}
                      className="rounded-2xl border border-[#27272A] bg-[#09090B]/85 p-3 text-center"
                    >
                      <Icon className="mx-auto h-4 w-4" style={{ color: s.color }} />
                      <div className="mt-1.5 font-mono text-base font-extrabold text-white">
                        {s.value}
                      </div>
                      <div className="truncate text-[10px] text-zinc-500">{s.label}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right col: Steam Badges Showcase */}
            <div className="rounded-2xl border border-[#27272A] bg-[#09090B]/85 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  <Award className="h-3.5 w-3.5" style={{ color: activeAccent.accent }} />
                  Rozetler ({badges.filter((b) => b.unlocked).length}/{badges.length})
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {badges.map((b) => (
                  <div
                    key={b.id}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 transition ${
                      b.unlocked
                        ? 'border-[#27272A] bg-[#141418]'
                        : 'border-[#27272A]/50 bg-[#09090B] opacity-40'
                    }`}
                  >
                    <div
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: b.unlocked ? `${b.color}22` : '#18181B',
                        color: b.unlocked ? b.color : '#71717A',
                      }}
                    >
                      <Award className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">{b.title}</div>
                      <div className="truncate text-[10px] text-zinc-500">{b.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* STEAM PROFILE CUSTOMIZER STUDIO (BANNERS, FRAMES, THEMES, BIO)      */}
      {/* =================================================================== */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="card-surface animate-slide-up space-y-6 rounded-3xl p-4 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#27272A] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#FF4D00]" />
              <h3 className="text-base font-extrabold text-white">
                Steam Profil Stüdyosu (Canlı Önizleme)
              </h3>
            </div>
            <span className="font-mono text-[10px] text-zinc-500">
              Seçtiklerin yukarıda anında önizlenir
            </span>
          </div>

          {/* 1. Steam Banner Picker + Custom Banner Upload */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                1. Profil Arka Planı (Steam Banner)
              </label>
              <button
                type="button"
                onClick={() => bannerFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-[#FF4D00] hover:text-white"
              >
                <ImagePlus className="h-3.5 w-3.5 text-[#FF4D00]" />
                Kendi Banner Görselini Yükle
              </button>
              <input
                ref={bannerFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleBannerUpload(e)}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STEAM_BANNERS.map((b) => {
                const selected = profileBanner === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setProfileBanner(b.id)}
                    className={`relative h-16 overflow-hidden rounded-xl border text-left transition ${
                      selected
                        ? 'border-[#FF4D00] ring-2 ring-[#FF4D00]/50'
                        : 'border-[#27272A] hover:border-zinc-500'
                    }`}
                    style={{ background: b.background }}
                  >
                    <span className="absolute bottom-1.5 left-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {b.label}
                    </span>
                    {selected && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF4D00] text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Steam Avatar Frame Picker */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-300">
              2. Avatar Çerçevesi (Steam Points Shop Tarzı)
            </label>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {STEAM_AVATAR_FRAMES.map((fr) => {
                const selected = avatarFrame === fr.id;
                return (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => setAvatarFrame(fr.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition ${
                      selected
                        ? 'border-[#FF4D00] bg-[#FF4D00]/10 text-white'
                        : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:border-zinc-500'
                    }`}
                  >
                    <span
                      className={`h-7 w-7 rounded-lg bg-[#18181B] ${fr.ringClass}`}
                      style={{
                        border: fr.id === 'frame:none' ? '1px solid #3f3f46' : undefined,
                      }}
                    />
                    <span className="max-w-full truncate text-[10px] font-semibold">
                      {fr.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Avatar & Profile Theme Color */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  3. Profil Fotoğrafı / Avatar
                </label>
                <button
                  type="button"
                  onClick={() => avatarFileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:border-[#FF4D00]"
                >
                  <Camera className="h-3.5 w-3.5 text-[#FF4D00]" />
                  Fotoğraf Yükle
                </button>
                <input
                  ref={avatarFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleAvatarUpload(e)}
                  className="hidden"
                />
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {PRESET_AVATARS.map((p) => {
                  const selected = avatar === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setAvatar(p.id)}
                      className={`relative flex aspect-square items-center justify-center rounded-xl transition ${
                        selected
                          ? 'ring-2 ring-[#FF4D00]'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{
                        background: `linear-gradient(145deg, ${p.bgFrom}, ${p.bgTo})`,
                        boxShadow: `inset 0 0 0 1px ${p.accent}44`,
                      }}
                    >
                      <PresetAvatarGlyph preset={p} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                4. Profil Renk Teması
              </label>
              <div className="grid grid-cols-3 gap-2">
                {STEAM_PROFILE_THEMES.map((pt) => {
                  const selected = profileTheme === pt.id;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setProfileTheme(pt.id)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                        selected
                          ? 'border-white/40 bg-[#18181B] text-white'
                          : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full"
                        style={{ backgroundColor: pt.accent }}
                      />
                      <span>{pt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4. Name, Level, Status, Quote & Bio */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold text-zinc-400">Görünen İsim *</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-zinc-400">İngilizce Seviyen</label>
              <select
                value={englishLevel}
                onChange={(e) => setEnglishLevel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 font-mono text-xs text-white focus:border-[#FF4D00] focus:outline-none"
              >
                {ENGLISH_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    CEFR {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-zinc-400">
                Steam Durumu (Status / Aktivite)
              </label>
              <input
                type="text"
                maxLength={80}
                value={statusText}
                onChange={(e) => setStatusText(e.target.value)}
                placeholder="Örn: Grinding IT English & System Design"
                className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-zinc-400">
                Vitrin İngilizce Sözü / Favori Kelimen
              </label>
              <input
                type="text"
                maxLength={180}
                value={showcaseQuote}
                onChange={(e) => setShowcaseQuote(e.target.value)}
                placeholder="Örn: Consistency beats intensity every single day."
                className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-zinc-400">
                  Hakkımda (Bio)
                </label>
                <span className="font-mono text-[10px] text-zinc-500">{bio.length}/240</span>
              </div>
              <textarea
                rows={3}
                maxLength={240}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Kendinden, IT ilgi alanlarından ve İngilizce hedeflerinden bahset..."
                className="mt-1 w-full resize-none rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs leading-relaxed text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-xl border border-[#27272A] bg-[#09090B] px-4 py-2.5 text-xs font-bold text-zinc-300 hover:text-white"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FF4D00] px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#FF621F] disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Kaydediliyor...
                </>
              ) : (
                'Steam Profilini Kaydet'
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
