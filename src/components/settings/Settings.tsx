import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  Upload,
  Smartphone,
  Volume2,
  Database,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  PlusCircle,
  Cloud,
  RefreshCw,
  LogOut,
  ShieldAlert,
  KeyRound,
  Camera,
  Check,
  LifeBuoy,
  Send,
  Trash2,
  Globe2,
  Info,
  ShieldCheck,
  Palette,
  Monitor,
  ImagePlus,
} from 'lucide-react';
import {
  addWordCard,
  db,
  exportBackupJSON,
  getLocalDateKey,
  importBackupJSON,
  restoreStarterDecks,
  updateSettings,
} from '../../db/db';
import type { UserSettings } from '../../types';
import type { PWAInstallState } from '../../hooks/usePWAInstall';
import {
  ApiError,
  changeAccountPassword,
  createSupportTicketApi,
  deleteMyAccount,
  fetchMyTickets,
  logoutAllAccountSessions,
  updateMyProfile,
  type AuthSession,
  type AuthUser,
  type SupportTicket,
  type SyncState,
} from '../../utils/api';
import { compressImageFile, ENGLISH_LEVELS, PRESET_AVATARS } from '../../utils/avatars';
import { getEnglishVoices, speakText } from '../../utils/speech';
import { UI_LANGUAGES, useI18n } from '../../utils/i18n';
import { APP_THEMES, PC_WALLPAPERS, useTheme } from '../../utils/theme';
import { PresetAvatarGlyph, UserAvatar } from '../common/UserAvatar';
import { IOSInstallModal } from '../layout/InstallBanner';

interface SettingsProps {
  settings: UserSettings;
  pwa: PWAInstallState;
  totalCards: number;
  totalDecks: number;
  session: AuthSession;
  syncState: SyncState;
  onManualSync: () => void;
  onProfileUpdated: (user: AuthUser) => void;
  onTokenRotated: (newToken: string) => void;
  onAccountDeleted: () => Promise<void>;
  onOpenAdmin?: () => void;
  onLogout: () => void;
}

const DAILY_GOAL_OPTIONS = [10, 20, 30, 50];
const TTS_RATE_OPTIONS = [0.75, 1.0, 1.25];

export const Settings: React.FC<SettingsProps> = ({
  settings,
  pwa,
  totalCards,
  totalDecks,
  session,
  syncState,
  onManualSync,
  onProfileUpdated,
  onTokenRotated,
  onAccountDeleted,
  onOpenAdmin,
  onLogout,
}) => {
  const { lang, setLang, t } = useI18n();
  const {
    prefs: themePrefs,
    setThemeId,
    setWallpaperId,
    setCustomWallpaper,
    setWallpaperDim,
    resetTheme,
  } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const wallpaperFileRef = useRef<HTMLInputElement | null>(null);
  const [settingsTab, setSettingsTab] = useState<'account' | 'view' | 'study' | 'data' | 'help'>(
    'account'
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [showInstallModal, setShowInstallModal] = useState(false);

  // Profile Editor State
  const [profileName, setProfileName] = useState(
    session.user.displayName || session.user.username
  );
  const [profileAvatar, setProfileAvatar] = useState(session.user.avatar || 'preset:fox');
  const [profileLevel, setProfileLevel] = useState(session.user.englishLevel || 'B1');
  const [profileBio, setProfileBio] = useState(session.user.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Account security (password change & delete account)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [updatingPwd, setUpdatingPwd] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Support / Bug Report Tickets
  const [ticketCategory, setTicketCategory] = useState<'bug' | 'feature' | 'account' | 'other'>('bug');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);

  useEffect(() => {
    fetchMyTickets(session.token)
      .then((res) => setMyTickets(res.tickets))
      .catch(() => {});
  }, [session.token]);

  // Manual quick-add card state
  const [newWord, setNewWord] = useState('');
  const [newTranslation, setNewTranslation] = useState('');
  const [newDefinition, setNewDefinition] = useState('');
  const [newSentence, setNewSentence] = useState('');
  const [newDeckId, setNewDeckId] = useState('deck-context-mined');

  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const reviewLogCount = useLiveQuery(() => db.reviewLogs.count(), []) ?? 0;

  useEffect(() => {
    const loadVoices = () => setVoices(getEnglishVoices());
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      };
    }
  }, []);

  const handleExport = async () => {
    try {
      const backup = await exportBackupJSON();
      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lexicore-backup-${getLocalDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg({
        type: 'success',
        text: `Yedek indirildi (${backup.cards.length} kart, ${backup.reviewLogs.length} tekrar kaydı).`,
      });
    } catch {
      setStatusMsg({ type: 'error', text: 'Yedek dosyası oluşturulurken bir hata oluştu.' });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = await importBackupJSON(text, importMode);
      setStatusMsg({
        type: 'success',
        text: `Geri yükleme tamamlandı: ${summary.decks} deste, ${summary.cards} kart, ${summary.reviewLogs} tekrar kaydı.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Yedek dosyası içe aktarılamadı.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRestoreSeeds = async () => {
    const count = await restoreStarterDecks();
    setStatusMsg({
      type: 'success',
      text: `${count} yerleşik başlangıç kartı başarıyla geri yüklendi.`,
    });
  };

  const handleAddCustomCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim() || !newSentence.trim()) return;
    await addWordCard({
      deckId: newDeckId,
      word: newWord,
      translation: newTranslation || newWord,
      definition: newDefinition || newTranslation || newWord,
      contextSentence: newSentence,
      source: 'manual',
    });
    setNewWord('');
    setNewTranslation('');
    setNewDefinition('');
    setNewSentence('');
    setStatusMsg({ type: 'success', text: 'Yeni kart yerel veritabanına eklendi.' });
  };

  const handleInstallAction = async () => {
    if (pwa.isInstallable) {
      await pwa.promptInstall();
    } else {
      setShowInstallModal(true);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) return;
    setUpdatingPwd(true);
    try {
      const res = await changeAccountPassword(session.token, currentPassword, newPassword);
      onTokenRotated(res.token);
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg({
        type: 'success',
        text: 'Şifreniz güncellendi ve diğer tüm cihazlardaki eski oturumlar sonlandırıldı.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Şifre değiştirilemedi.',
      });
    } finally {
      setUpdatingPwd(false);
    }
  };

  const handleLogoutAll = async () => {
    if (
      !window.confirm(
        'Bu cihaz dahil giriş yapılmış TÜM cihazlardaki oturumları sonlandırmak istiyor musunuz?'
      )
    ) {
      return;
    }
    try {
      await logoutAllAccountSessions(session.token);
    } catch {
      // Even if offline, clear local session
    }
    onLogout();
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, {
        maxDim: 256,
        quality: 0.82,
        squareCrop: true,
      });
      setProfileAvatar(dataUrl);
    } catch {
      setStatusMsg({ type: 'error', text: 'Profil fotoğrafı işlenemedi.' });
    } finally {
      if (avatarFileRef.current) avatarFileRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await updateMyProfile(session.token, {
        displayName: profileName.trim(),
        avatar: profileAvatar,
        englishLevel: profileLevel,
        bio: profileBio.trim(),
      });
      onProfileUpdated(res.user);
      setStatusMsg({ type: 'success', text: t.settings.profileSavedMsg });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Profil güncellenemedi.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    setSendingTicket(true);
    try {
      const res = await createSupportTicketApi(session.token, {
        category: ticketCategory,
        subject: ticketSubject.trim(),
        message: ticketMessage.trim(),
      });
      setMyTickets((prev) => [res.ticket, ...prev]);
      setTicketSubject('');
      setTicketMessage('');
      setStatusMsg({
        type: 'success',
        text: 'Destek talebin / hata bildirimin yöneticiye anlık bildirimle iletildi!',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Destek talebi gönderilemedi.',
      });
    } finally {
      setSendingTicket(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletePassword) return;
    if (
      !window.confirm(
        'HESABINI KALICI OLARAK SİLMEK ÜZERESİN! Tüm kartların, ders notların, arkadaşların ve sunucu verilerin geri döndürülemez şekilde silinecek. Devam etmek istiyor musun?'
      )
    ) {
      return;
    }
    setDeletingAccount(true);
    try {
      await deleteMyAccount(session.token, deletePassword);
      await onAccountDeleted();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Hesap silinemedi.',
      });
      setDeletingAccount(false);
    }
  };

  return (
    <div
      data-active={settingsTab}
      className="settings-groups animate-fade-in mx-auto max-w-3xl space-y-4"
    >
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
          {t.settings.eyebrow}
        </p>
        <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
          {t.settings.title}
        </h2>
      </div>

      {/* Settings tabs: 5 short groups instead of one endless page */}
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {(
          [
            { id: 'account', label: 'Hesap' },
            { id: 'view', label: 'Görünüm' },
            { id: 'study', label: 'Çalışma' },
            { id: 'data', label: 'Veri' },
            { id: 'help', label: 'Yardım' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSettingsTab(tab.id)}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
              settingsTab === tab.id
                ? 'bg-[#FF4D00] text-white'
                : 'border border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Admin Direct Access Banner (only visible to Admins) */}
      {session.user.role === 'admin' && onOpenAdmin && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FF4D00]/45 bg-[#FF4D00]/10 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">Yönetici (Admin) Paneli</div>
              <div className="text-xs text-zinc-300">
                Kullanıcılar, davet kodları, destek talepleri ve brute-force güvenlik kayıtları
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="rounded-xl bg-[#FF4D00] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#FF621F]"
          >
            Admin Panelini Aç →
          </button>
        </section>
      )}

      {/* Interface Language Selector (Türkçe / Deutsch / Русский / English) */}
      <section data-grp="view" className="card-surface space-y-3 rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00]/15 text-[#FF4D00]">
            <Globe2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white">{t.settings.langSectionTitle}</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
              {t.settings.langSectionDesc}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {UI_LANGUAGES.map((item) => {
            const active = lang === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setLang(item.code)}
                className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition ${
                  active
                    ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                    : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                }`}
              >
                <span className="font-mono text-[10px] font-bold uppercase text-[#FF4D00]">
                  {item.short}
                </span>
                <span className="mt-0.5 text-xs font-bold">{item.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {statusMsg && (
        <div
          className={`animate-slide-up flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium ${
            statusMsg.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* PC / Desktop Wallpaper & Theme Studio */}
      <section data-grp="view" className="card-surface space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00]/15 text-[#FF4D00]">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
                <Palette className="h-4 w-4 text-[#FF4D00]" />
                PC Arka Plan & Uygulama Teması
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Bilgisayar ekranın için hazır arka plan dokuları, renk temaları veya kendi PC duvar
                kağıdını seç.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetTheme}
            className="rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1 text-[11px] font-semibold text-zinc-400 hover:text-white"
          >
            Sıfırla
          </button>
        </div>

        {/* 6 App Themes */}
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Tema Rengi
          </label>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {APP_THEMES.map((th) => {
              const active = themePrefs.themeId === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setThemeId(th.id)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                    active
                      ? 'border-white/40 bg-[#09090B] text-white'
                      : 'border-[#27272A] bg-[#09090B]/70 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full ring-2 ring-white/15"
                    style={{ backgroundColor: th.accent }}
                  />
                  <span className="truncate text-xs font-bold">{th.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 6 PC Wallpapers + Custom Upload */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              PC / Masaüstü Arka Planı
            </label>
            <button
              type="button"
              onClick={() => wallpaperFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-[#FF4D00] hover:text-white"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#FF4D00]" />
              PC’den Duvar Kağıdı Yükle
            </button>
            <input
              ref={wallpaperFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const dataUrl = await compressImageFile(f, { maxDim: 1600, quality: 0.78 });
                  setCustomWallpaper(dataUrl);
                  setStatusMsg({ type: 'success', text: 'Özel PC arka planın uygulandı!' });
                } catch {
                  setStatusMsg({ type: 'error', text: 'Duvar kağıdı yüklenemedi.' });
                }
              }}
              className="hidden"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PC_WALLPAPERS.map((wp) => {
              const active = themePrefs.wallpaperId === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => setWallpaperId(wp.id)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition ${
                    active
                      ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                      : 'border-[#27272A] bg-[#09090B]/70 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  <div className="text-xs font-bold">{wp.name}</div>
                  <div className="mt-0.5 truncate text-[10px] text-zinc-500">{wp.desc}</div>
                </button>
              );
            })}
          </div>

          {themePrefs.wallpaperId === 'custom' && themePrefs.customWallpaper && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5">
              <span className="text-xs font-semibold text-zinc-300">
                Özel Duvar Kağıdı Karartma: %{themePrefs.wallpaperDim}
              </span>
              <input
                type="range"
                min={50}
                max={94}
                value={themePrefs.wallpaperDim}
                onChange={(e) => setWallpaperDim(Number(e.target.value))}
                className="w-40 accent-[#FF4D00]"
              />
            </div>
          )}
        </div>
      </section>

      {/* 0. Profil & Fotoğraf Ayarları */}
      <section data-grp="account" className="card-surface space-y-4 rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <UserAvatar avatar={profileAvatar} name={profileName} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-extrabold text-white">{profileName}</h3>
                <span className="rounded bg-[#FF4D00]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FF4D00]">
                  {profileLevel}
                </span>
              </div>
              <p className="truncate text-xs text-zinc-400">
                @{session.user.username} · {session.user.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => avatarFileRef.current?.click()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs font-bold text-zinc-200 hover:border-[#FF4D00] hover:text-white"
          >
            <Camera className="h-3.5 w-3.5 text-[#FF4D00]" />
            Fotoğraf Yükle
          </button>
          <input
            ref={avatarFileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarUpload}
            className="hidden"
          />
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {PRESET_AVATARS.map((p) => {
              const selected = profileAvatar === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  title={p.label}
                  onClick={() => setProfileAvatar(p.id)}
                  className={`relative flex aspect-square items-center justify-center rounded-xl transition ${
                    selected
                      ? 'ring-2 ring-[#FF4D00] ring-offset-1 ring-offset-[#18181B]'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{
                    background: `linear-gradient(145deg, ${p.bgFrom}, ${p.bgTo})`,
                    boxShadow: `inset 0 0 0 1px ${p.accent}44`,
                  }}
                >
                  <PresetAvatarGlyph preset={p} />
                  {selected && (
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#FF4D00] text-white">
                      <Check className="h-2 w-2" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              required
              minLength={2}
              maxLength={32}
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder={t.settings.displayNamePlaceholder}
              className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
            />
            <select
              value={profileLevel}
              onChange={(e) => setProfileLevel(e.target.value)}
              className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 font-mono text-xs text-white focus:border-[#FF4D00] focus:outline-none"
            >
              {ENGLISH_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t.settings.levelPrefix} {l}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-zinc-400">
                {t.settings.aboutMeLabel}
              </label>
              <span className="font-mono text-[10px] text-zinc-500">{profileBio.length}/240</span>
            </div>
            <textarea
              rows={3}
              maxLength={240}
              value={profileBio}
              onChange={(e) => setProfileBio(e.target.value)}
              placeholder={t.settings.aboutMePlaceholder}
              className="mt-1 w-full resize-none rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs leading-relaxed text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-xl bg-[#FF4D00] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#FF621F] disabled:opacity-50"
          >
            {savingProfile ? t.settings.savingProfileBtn : t.settings.saveProfileBtn}
          </button>
        </form>
      </section>

      {/* 0.5. VPS Cloud Sync & Account Security Panel */}
      <section data-grp="account" className="card-surface rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00]/15 text-[#FF4D00]">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-white">Bulut Senkronizasyon</h3>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                    syncState === 'synced'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : syncState === 'syncing'
                        ? 'bg-[#FF4D00]/20 text-[#FF4D00]'
                        : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {syncState === 'synced'
                    ? 'VPS Eşitlendi'
                    : syncState === 'syncing'
                      ? 'Eşitleniyor...'
                      : syncState === 'error'
                        ? 'Eşitleme Hatası'
                        : 'Çevrimdışı'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">{session.user.email}</p>
              {session.lastSyncedAt && (
                <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                  Son eşitleme: {new Date(session.lastSyncedAt).toLocaleString('tr-TR')}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncState === 'syncing'}
              onClick={onManualSync}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 text-xs font-bold text-zinc-200 transition hover:border-[#FF4D00] hover:text-white disabled:opacity-50 sm:flex-none"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#FF4D00] ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
              Şimdi Eşitle
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Çıkış
            </button>
          </div>
        </div>

        {/* Account Security: Password Change & Revoke All Devices */}
        <div className="mt-4 border-t border-[#27272A] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-200">
              <KeyRound className="h-3.5 w-3.5 text-[#FF4D00]" />
              Şifre Değiştir & Oturum Güvenliği
            </span>
            <button
              type="button"
              onClick={() => void handleLogoutAll()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:underline"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Tüm Cihazlardan Çıkış Yap
            </button>
          </div>

          <form onSubmit={handleChangePassword} className="mt-3 grid gap-2 sm:grid-cols-3">
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Mevcut şifre"
              className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Yeni şifre (8+ krk, harf+rakam)"
              className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
            />
            <button
              type="submit"
              disabled={updatingPwd}
              className="rounded-xl bg-zinc-100 px-3 py-2 text-xs font-bold text-[#09090B] transition hover:bg-white disabled:opacity-50"
            >
              {updatingPwd ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
            </button>
          </form>
        </div>
      </section>

      {/* 1. JSON Export & Import Backup (Zero-Server Sync) */}
      <section data-grp="data" className="card-surface rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-white">
              <Database className="h-4 w-4 text-[#FF4D00]" />
              Cihazlar Arası JSON Yedekleme
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Tüm kelimeleriniz, SM-2 istatistikleriniz, seriniz ve ayarlarınız yalnızca bu
              cihazdaki IndexedDB alanında saklanır. Sunucu gerekmeden `.json` olarak dışa aktarıp
              başka cihazda geri yükleyebilirsiniz.
            </p>
          </div>
        </div>

        {/* Local DB Stats */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-[#27272A] bg-[#09090B] p-3 text-center font-mono">
          <div>
            <div className="text-lg font-bold text-white">{totalDecks}</div>
            <div className="text-[10px] text-zinc-500">Deste</div>
          </div>
          <div>
            <div className="text-lg font-bold text-[#FF4D00]">{totalCards}</div>
            <div className="text-[10px] text-zinc-500">Kelime Kartı</div>
          </div>
          <div>
            <div className="text-lg font-bold text-emerald-400">{reviewLogCount}</div>
            <div className="text-[10px] text-zinc-500">Tekrar Logu</div>
          </div>
        </div>

        {/* Export / Import Controls */}
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span>İçe Aktarma Modu:</span>
            <button
              type="button"
              onClick={() => setImportMode('replace')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                importMode === 'replace'
                  ? 'bg-[#FF4D00]/20 text-[#FF4D00] ring-1 ring-[#FF4D00]/40'
                  : 'bg-[#09090B] text-zinc-400 ring-1 ring-[#27272A]'
              }`}
            >
              Tam Geri Yükle (Üzerine Yaz)
            </button>
            <button
              type="button"
              onClick={() => setImportMode('merge')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                importMode === 'merge'
                  ? 'bg-[#FF4D00]/20 text-[#FF4D00] ring-1 ring-[#FF4D00]/40'
                  : 'bg-[#09090B] text-zinc-400 ring-1 ring-[#27272A]'
              }`}
            >
              Mevcutla Birleştir
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#FF4D00] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98]"
            >
              <Download className="h-4 w-4" />
              İlerlemeyi Dışa Aktar (.json)
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-4 py-3 text-xs font-bold text-zinc-200 transition hover:border-zinc-500 hover:text-white active:scale-[0.98]"
            >
              <Upload className="h-4 w-4 text-[#FF4D00]" />
              Yedekten Geri Yükle (.json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>
      </section>

      {/* 2. Study & Audio Preferences */}
      <section data-grp="study" className="card-surface space-y-5 rounded-2xl p-5">
        <h3 className="text-base font-bold text-white">Çalışma ve Ses Ayarları</h3>

        {/* Daily Goal */}
        <div>
          <label className="text-xs font-semibold text-zinc-300">
            Günlük Tekrar Hedefi (Kart/Gün)
          </label>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {DAILY_GOAL_OPTIONS.map((goal) => (
              <button
                key={goal}
                type="button"
                onClick={() => updateSettings({ dailyGoal: goal })}
                className={`rounded-xl border py-2.5 font-mono text-sm font-bold transition ${
                  settings.dailyGoal === goal
                    ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-[#FF4D00]'
                    : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                }`}
              >
                {goal}
              </button>
            ))}
          </div>
        </div>

        {/* TTS Rate */}
        <div>
          <label className="text-xs font-semibold text-zinc-300">
            Varsayılan Sesli Okuma (TTS) Hızı
          </label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {TTS_RATE_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => updateSettings({ ttsRate: rate })}
                className={`rounded-xl border py-2 font-mono text-xs font-bold transition ${
                  settings.ttsRate === rate
                    ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-[#FF4D00]'
                    : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                }`}
              >
                {rate.toFixed(2).replace('.00', '.0')}x
              </button>
            ))}
          </div>
        </div>

        {/* TTS Voice Picker */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="tts-voice" className="text-xs font-semibold text-zinc-300">
              İngilizce TTS Sesi (Cihaz İçi)
            </label>
            <button
              type="button"
              onClick={() =>
                speakText('LexiCore works completely offline on your device.', {
                  rate: settings.ttsRate,
                  voiceName: settings.ttsVoiceName,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF4D00] hover:underline"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Sesi Test Et
            </button>
          </div>
          <select
            id="tts-voice"
            value={settings.ttsVoiceName}
            onChange={(e) => updateSettings({ ttsVoiceName: e.target.value })}
            className="mt-2 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-zinc-200 focus:border-[#FF4D00] focus:outline-none"
          >
            <option value="">Otomatik (En İyi İngilizce Ses)</option>
            {voices.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>

        {/* Toggle Switches */}
        <div className="space-y-3 border-t border-[#27272A] pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-zinc-200">
                Çeviriyi kartta varsayılan olarak açık göster
              </div>
              <div className="text-[11px] text-zinc-500">
                Kapalıyken aktif hatırlama için önce cümleyi görürsünüz.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showTranslationByDefault}
              onChange={(e) =>
                updateSettings({ showTranslationByDefault: e.target.checked })
              }
              className="h-5 w-5 accent-[#FF4D00]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-zinc-200">
                Yeni karta geçince telaffuzu otomatik çal
              </div>
              <div className="text-[11px] text-zinc-500">
                Kulaklık takılıyken dinleyerek hızlı tekrar yapmanızı sağlar.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoPlayAudio}
              onChange={(e) => updateSettings({ autoPlayAudio: e.target.checked })}
              className="h-5 w-5 accent-[#FF4D00]"
            />
          </label>
        </div>
      </section>

      {/* 3. PWA Installation Status */}
      <section data-grp="data" className="card-surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00]/15 text-[#FF4D00]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">PWA Kurulum Durumu</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              {pwa.isInstalled
                ? 'Uygulama cihazınızda tam ekran (standalone) modda kurulu.'
                : 'iOS veya Android ana ekranına kurarak çevrimdışı uygulama gibi kullanın.'}
            </p>
          </div>
        </div>

        {pwa.isInstalled ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            Kurulu
          </span>
        ) : (
          <button
            type="button"
            onClick={handleInstallAction}
            className="shrink-0 rounded-xl bg-[#FF4D00] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#FF621F]"
          >
            Uygulamayı Telefona Kur
          </button>
        )}
      </section>

      {/* 4. Quick Add Custom Card */}
      <section data-grp="study" className="card-surface rounded-2xl p-5">
        <h3 className="flex items-center gap-2 text-base font-bold text-white">
          <PlusCircle className="h-4 w-4 text-[#FF4D00]" />
          Manuel Kart Ekle
        </h3>
        <form onSubmit={handleAddCustomCard} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="İngilizce kelime veya kalıp *"
            className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
          />
          <input
            type="text"
            value={newTranslation}
            onChange={(e) => setNewTranslation(e.target.value)}
            placeholder="Türkçe anlamı"
            className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
          />
          <input
            type="text"
            value={newDefinition}
            onChange={(e) => setNewDefinition(e.target.value)}
            placeholder="İngilizce tanım (isteğe bağlı)"
            className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
          />
          <select
            value={newDeckId}
            onChange={(e) => setNewDeckId(e.target.value)}
            className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-zinc-200 focus:border-[#FF4D00] focus:outline-none"
          >
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <textarea
            rows={2}
            required
            value={newSentence}
            onChange={(e) => setNewSentence(e.target.value)}
            placeholder="Kelimenin geçtiği örnek İngilizce cümle *"
            className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none sm:col-span-2"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={handleRestoreSeeds}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2 text-xs font-semibold text-zinc-400 transition hover:border-zinc-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Hazır Desteleri Geri Yükle
            </button>

            <button
              type="submit"
              className="rounded-xl bg-zinc-100 px-5 py-2 text-xs font-bold text-[#09090B] transition hover:bg-white active:scale-[0.98]"
            >
              Kartı Kaydet
            </button>
          </div>
        </form>
      </section>

      {/* 5. Destek & Hata Bildir (Support Tickets -> Live Admin Notification) */}
      <section data-grp="help" className="card-surface space-y-4 rounded-2xl p-5">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <LifeBuoy className="h-4 w-4 text-[#FF4D00]" />
            Destek & Hata Bildir (Ticket)
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            Uygulamada bir sorunla karşılaşırsan veya önerin varsa buradan ticket aç; yöneticiye
            anında bildirim gider.
          </p>
        </div>

        <form onSubmit={handleSendTicket} className="space-y-3">
          <div className="grid gap-2.5 sm:grid-cols-3">
            <select
              value={ticketCategory}
              onChange={(e) =>
                setTicketCategory(e.target.value as 'bug' | 'feature' | 'account' | 'other')
              }
              className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-zinc-200 focus:border-[#FF4D00] focus:outline-none"
            >
              <option value="bug">Hata / Problem Bildir</option>
              <option value="feature">Özellik Önerisi</option>
              <option value="account">Hesap / Giriş Sorunu</option>
              <option value="other">Diğer</option>
            </select>
            <input
              type="text"
              required
              minLength={3}
              maxLength={100}
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Konu başlığı *"
              className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none sm:col-span-2"
            />
          </div>

          <textarea
            rows={3}
            required
            minLength={8}
            maxLength={1500}
            value={ticketMessage}
            onChange={(e) => setTicketMessage(e.target.value)}
            placeholder="Yaşadığın sorunu veya önerini detaylıca yaz... *"
            className="w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
          />

          <button
            type="submit"
            disabled={sendingTicket}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FF4D00] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#FF621F] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {sendingTicket ? 'Gönderiliyor...' : 'Destek Talebi / Hata Gönder'}
          </button>
        </form>

        {myTickets.length > 0 && (
          <div className="space-y-2 border-t border-[#27272A] pt-3">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
              Geçmiş Taleplerim ({myTickets.length})
            </div>
            {myTickets.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-[#27272A] bg-[#09090B] p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-white">{t.subject}</strong>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                      t.status === 'resolved'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : t.status === 'in_progress'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-[#FF4D00]/15 text-[#FF4D00]'
                    }`}
                  >
                    {t.status === 'resolved'
                      ? 'Çözüldü'
                      : t.status === 'in_progress'
                        ? 'İnceleniyor'
                        : 'Açık'}
                  </span>
                </div>
                <p className="mt-1 text-zinc-400">{t.message}</p>
                {t.adminReply && (
                  <div className="mt-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-2 text-emerald-200">
                    <strong className="text-emerald-300">Yönetici Yanıtı:</strong> {t.adminReply}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5.5. LexiCore Hakkında (About Section) */}
      <section data-grp="help" className="card-surface space-y-4 rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B]">
              <span className="font-mono text-sm font-extrabold text-white">
                L<span className="text-[#FF4D00]">C</span>
              </span>
            </div>
            <div>
              <h3 className="flex items-center gap-1.5 text-base font-bold text-white">
                <Info className="h-4 w-4 text-[#FF4D00]" />
                {t.settings.aboutAppTitle}
              </h3>
              <p className="font-mono text-[10px] text-zinc-500">
                LexiCore PWA • v2.0 • TR / DE / RU / EN
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-zinc-300">{t.settings.aboutAppMission}</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#FF4D00]/30 bg-[#FF4D00]/5 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#FF4D00]">
              <Globe2 className="h-3.5 w-3.5" />
              {t.settings.aboutAppRuleTitle}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">
              {t.settings.aboutAppRuleDesc}
            </p>
          </div>
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              {t.settings.aboutAppPrivacyTitle}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
              {t.settings.aboutAppPrivacyDesc}
            </p>
          </div>
        </div>

        <div className="border-t border-[#27272A] pt-3 font-mono text-[10.5px] text-zinc-500">
          {t.settings.aboutAppStack}
        </div>
      </section>

      {/* 6. Tehlikeli Bölge — Hesabımı Kalıcı Olarak Sil */}
      <section data-grp="account" className="rounded-2xl border border-rose-500/35 bg-rose-500/5 p-5">
        <h3 className="flex items-center gap-2 text-base font-bold text-rose-300">
          <Trash2 className="h-4 w-4" />
          Hesabımı Kalıcı Olarak Sil
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-zinc-400">
          Bu işlem hesabını, sunucudaki tüm yedeklerini, ders notlarını, arkadaşlıklarını ve
          sohbet geçmişini kalıcı olarak siler. Onaylamak için mevcut şifreni gir:
        </p>

        <form onSubmit={handleDeleteAccount} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            required
            autoComplete="current-password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Onay için mevcut şifreni gir"
            className="flex-1 rounded-xl border border-rose-500/30 bg-[#09090B] px-3.5 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-rose-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={deletingAccount || !deletePassword}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deletingAccount ? 'Siliniyor...' : 'Hesabımı Sil'}
          </button>
        </form>
      </section>

      {showInstallModal && (
        <IOSInstallModal onClose={() => setShowInstallModal(false)} isIOS={pwa.isIOS} />
      )}
    </div>
  );
};
