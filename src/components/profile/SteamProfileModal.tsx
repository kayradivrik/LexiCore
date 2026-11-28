import React, { useEffect, useState } from 'react';
import {
  X,
  Award,
  Flame,
  BookOpen,
  MessageSquare,
  Users,
  Quote,
  Loader2,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  fetchPublicSteamProfile,
  type PublicSteamProfile,
} from '../../utils/api';
import {
  getSteamBannerStyle,
  getSteamProfileTheme,
} from '../../utils/theme';
import { UserAvatar } from '../common/UserAvatar';

interface SteamProfileModalProps {
  token: string;
  userId: string;
  fallback?: {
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
  };
  onClose: () => void;
}

export function computeSteamLevel(stats: {
  learnedCount: number;
  streakCount: number;
  postsCount: number;
  notesCount: number;
}): { level: number; xpPercent: number } {
  const xp =
    stats.learnedCount * 15 +
    stats.streakCount * 40 +
    stats.postsCount * 25 +
    stats.notesCount * 20;
  const level = Math.max(1, Math.floor(xp / 100) + 1);
  const xpPercent = xp % 100;
  return { level, xpPercent };
}

export const SteamProfileModal: React.FC<SteamProfileModalProps> = ({
  token,
  userId,
  fallback,
  onClose,
}) => {
  const [profile, setProfile] = useState<PublicSteamProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPublicSteamProfile(token, userId)
      .then((res) => {
        if (active) setProfile(res.profile);
      })
      .catch(() => {
        // fallback used
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, userId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const data = profile ?? {
    id: userId,
    username: fallback?.username || 'user',
    displayName: fallback?.displayName || 'User',
    avatar: fallback?.avatar || 'preset:fox',
    avatarFrame: fallback?.avatarFrame || 'frame:none',
    profileBanner: fallback?.profileBanner || 'banner:obsidian-ember',
    profileTheme: fallback?.profileTheme || 'orange',
    statusText: fallback?.statusText || '',
    showcaseQuote: fallback?.showcaseQuote || '',
    bio: fallback?.bio || '',
    englishLevel: fallback?.englishLevel || 'B1',
    role: 'user' as const,
    createdAt: Date.now(),
    lastSeenAt: null,
    stats: {
      cardsCount: 0,
      learnedCount: 0,
      notesCount: 0,
      streakCount: 0,
      postsCount: 0,
      friendsCount: 0,
    },
  };

  const pTheme = getSteamProfileTheme(data.profileTheme);
  const { level } = computeSteamLevel(data.stats);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#27272A] bg-[#121215] shadow-2xl"
      >
        {/* Steam Banner */}
        <div
          className="relative h-32 w-full sm:h-40"
          style={getSteamBannerStyle(data.profileBanner)}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-xs hover:bg-black/80"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Steam Level Badge */}
          <div className="absolute bottom-3 right-3 flex items-center gap-2 rounded-xl border border-white/15 bg-black/65 px-2.5 py-1.5 backdrop-blur-xs">
            <span className="font-mono text-[10px] uppercase text-zinc-400">Level</span>
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-extrabold text-white"
              style={{ border: `2px solid ${pTheme.accent}`, backgroundColor: pTheme.soft }}
            >
              {level}
            </span>
          </div>
        </div>

        {/* Avatar + Header */}
        <div className="px-5 pb-5">
          <div className="-mt-10 flex items-end gap-3.5">
            <div className="relative shrink-0">
              <UserAvatar
                avatar={data.avatar}
                frame={data.avatarFrame}
                name={data.displayName}
                size="xl"
              />
              <span className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-[#121215] bg-emerald-400" />
            </div>

            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="truncate text-lg font-extrabold text-white">{data.displayName}</h3>
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                  style={{ backgroundColor: pTheme.soft, color: pTheme.accent }}
                >
                  {data.englishLevel}
                </span>
                {data.role === 'admin' && (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    ADMIN
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500">@{data.username}</p>
            </div>
          </div>

          {/* Steam Custom Status */}
          {data.statusText && (
            <div
              className="mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium text-zinc-200"
              style={{ borderColor: `${pTheme.accent}44`, backgroundColor: pTheme.soft }}
            >
              <Terminal className="h-3.5 w-3.5 shrink-0" style={{ color: pTheme.accent }} />
              <span className="truncate">{data.statusText}</span>
            </div>
          )}

          {/* Bio / Hakkımda */}
          <div className="mt-3 rounded-2xl border border-[#27272A] bg-[#09090B] p-3.5">
            <div
              className="font-mono text-[10px] font-bold uppercase tracking-wider"
              style={{ color: pTheme.accent }}
            >
              Hakkımda / About
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-300">
              {data.bio || 'Henüz bir Hakkımda açıklaması eklenmemiş.'}
            </p>
          </div>

          {/* Featured English Showcase Quote */}
          {data.showcaseQuote && (
            <div className="mt-2.5 flex items-start gap-2 rounded-2xl border border-[#27272A] bg-[#09090B] p-3">
              <Quote className="mt-0.5 h-4 w-4 shrink-0" style={{ color: pTheme.accent }} />
              <p className="text-xs italic text-zinc-200">“{data.showcaseQuote}”</p>
            </div>
          )}

          {/* Steam Showcase Stats */}
          {loading ? (
            <div className="mt-4 flex items-center justify-center py-3 text-xs text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#FF4D00]" />
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-2.5">
                <BookOpen className="mx-auto h-3.5 w-3.5 text-emerald-400" />
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {data.stats.learnedCount}
                </div>
                <div className="text-[10px] text-zinc-500">Öğrenilen</div>
              </div>
              <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-2.5">
                <Flame className="mx-auto h-3.5 w-3.5 text-[#FF4D00]" />
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {data.stats.streakCount}
                </div>
                <div className="text-[10px] text-zinc-500">Seri</div>
              </div>
              <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-2.5">
                <MessageSquare className="mx-auto h-3.5 w-3.5 text-sky-400" />
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {data.stats.postsCount}
                </div>
                <div className="text-[10px] text-zinc-500">Gönderi</div>
              </div>
              <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-2.5">
                <Users className="mx-auto h-3.5 w-3.5 text-violet-400" />
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {data.stats.friendsCount}
                </div>
                <div className="text-[10px] text-zinc-500">Arkadaş</div>
              </div>
            </div>
          )}

          {/* Badges Strip */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#27272A] bg-[#18181B] px-2 py-1 text-[10px] font-semibold text-zinc-300">
              <Award className="h-3 w-3" style={{ color: pTheme.accent }} />
              English Speaker
            </span>
            {data.stats.learnedCount >= 10 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                <Award className="h-3 w-3" />
                Vocab Grinder
              </span>
            )}
            {data.stats.postsCount >= 1 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[10px] font-semibold text-sky-300">
                <Award className="h-3 w-3" />
                Social Contributor
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
