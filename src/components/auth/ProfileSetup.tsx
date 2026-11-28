import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Sparkles,
  Loader2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import {
  ApiError,
  updateMyProfile,
  type AuthUser,
} from '../../utils/api';
import {
  compressImageFile,
  ENGLISH_LEVELS,
  PRESET_AVATARS,
} from '../../utils/avatars';
import { PresetAvatarGlyph, UserAvatar } from '../common/UserAvatar';
import { LanguageSwitcher, useI18n } from '../../utils/i18n';

interface ProfileSetupProps {
  token: string;
  user: AuthUser;
  onCompleted: (updatedUser: AuthUser) => void;
}

export const ProfileSetup: React.FC<ProfileSetupProps> = ({
  token,
  user,
  onCompleted,
}) => {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(user.displayName || user.username);
  const [avatar, setAvatar] = useState(user.avatar || 'preset:fox');
  const [englishLevel, setEnglishLevel] = useState(user.englishLevel || 'B1');
  const [bio, setBio] = useState(user.bio || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressImageFile(file, {
        maxDim: 256,
        quality: 0.82,
        squareCrop: true,
      });
      setAvatar(dataUrl);
    } catch {
      setError(t.profile.photoErr);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await updateMyProfile(token, {
        displayName: displayName.trim(),
        avatar,
        englishLevel,
        bio: bio.trim(),
      });
      onCompleted(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.profile.saveErr);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] px-3 py-6 text-zinc-100 sm:px-4">
      <div className="w-full max-w-lg space-y-5">
        <div className="flex justify-center">
          <LanguageSwitcher />
        </div>

        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF4D00]/35 bg-[#FF4D00]/10 px-3 py-1 font-mono text-[11px] font-bold text-[#FF4D00]">
            <Sparkles className="h-3.5 w-3.5" />
            {t.profile.welcome} @{user.username}
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white">
            {t.profile.title}
          </h1>
          <p className="mt-1 text-xs text-zinc-400">{t.profile.subtitle}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="card-surface space-y-5 rounded-3xl p-4 shadow-2xl shadow-black/50 sm:p-6"
        >
          {/* Live Avatar Preview + Custom Upload */}
          <div className="flex flex-col items-center gap-3">
            <UserAvatar avatar={avatar} name={displayName || user.username} size="xl" />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2 text-xs font-bold text-zinc-200 transition hover:border-[#FF4D00] hover:text-white"
              >
                <Camera className="h-3.5 w-3.5 text-[#FF4D00]" />
                {t.profile.uploadPhoto}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </div>
          </div>

          {/* 12 Default Preset Avatars */}
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {t.profile.presetsLabel}
            </label>
            <div className="mt-2 grid grid-cols-6 gap-2">
              {PRESET_AVATARS.map((p) => {
                const selected = avatar === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={p.label}
                    onClick={() => setAvatar(p.id)}
                    className={`relative flex aspect-square items-center justify-center rounded-xl transition active:scale-95 ${
                      selected
                        ? 'ring-2 ring-[#FF4D00] ring-offset-2 ring-offset-[#18181B]'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{
                      background: `linear-gradient(145deg, ${p.bgFrom}, ${p.bgTo})`,
                      boxShadow: `inset 0 0 0 1px ${p.accent}44`,
                    }}
                  >
                    <PresetAvatarGlyph preset={p} />
                    {selected && (
                      <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF4D00] text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Display Name */}
          <div>
            <label className="text-[11px] font-semibold text-zinc-400">
              {t.profile.displayNameLabel}
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={32}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t.profile.displayNamePlaceholder}
              className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-3 text-sm font-semibold text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
            />
          </div>

          {/* English Level */}
          <div>
            <label className="text-[11px] font-semibold text-zinc-400">
              {t.profile.levelLabel}
            </label>
            <div className="mt-1.5 grid grid-cols-6 gap-1.5">
              {ENGLISH_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setEnglishLevel(lvl)}
                  className={`rounded-xl border py-2 font-mono text-xs font-bold transition ${
                    englishLevel === lvl
                      ? 'border-[#FF4D00] bg-[#FF4D00]/20 text-[#FF4D00]'
                      : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Hakkımda / About Me */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-zinc-400">
                {t.profile.aboutMeLabel}
              </label>
              <span className="font-mono text-[10px] text-zinc-500">{bio.length}/240</span>
            </div>
            <textarea
              rows={3}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t.profile.aboutMePlaceholder}
              className="mt-1 w-full resize-none rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 text-xs leading-relaxed text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF4D00] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-[#FF4D00]/20 transition hover:bg-[#FF621F] active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t.profile.savingBtn}
              </>
            ) : (
              <>
                {t.profile.saveBtn}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
