import React from 'react';
import {
  LayoutDashboard,
  Layers,
  ListChecks,
  FileSearch,
  Mic,
  BookMarked,
  NotebookPen,
  MessageSquare,
  ShieldCheck,
  Settings,
  WifiOff,
  Flame,
  Cloud,
  CloudOff,
  RefreshCw,
  LogOut,
  UserCircle2,
} from 'lucide-react';
import type { NavTab } from '../../types';
import type { PWAInstallState } from '../../hooks/usePWAInstall';
import type { AppNotification, AuthUser, SyncState } from '../../utils/api';
import { UserAvatar } from '../common/UserAvatar';
import { LanguageSwitcher, useI18n } from '../../utils/i18n';
import { useTheme } from '../../utils/theme';
import { InstallBanner } from './InstallBanner';
import { NotificationBell } from './NotificationBell';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOnline: boolean;
  pwa: PWAInstallState;
  dueCount: number;
  mistakeCount: number;
  notesCount: number;
  streak: number;
  user: AuthUser;
  syncState: SyncState;
  notifications: AppNotification[];
  unreadNotifs: number;
  onMarkAllNotifsRead: () => void;
  onManualSync: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

interface NavItem {
  id: NavTab;
  icon: React.FC<{ className?: string }>;
  group: 'learn' | 'social' | 'system';
  adminOnly?: boolean;
}

const DESKTOP_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', icon: LayoutDashboard, group: 'learn' },
  { id: 'review', icon: Layers, group: 'learn' },
  { id: 'quiz', icon: ListChecks, group: 'learn' },
  { id: 'context', icon: FileSearch, group: 'learn' },
  { id: 'shadowing', icon: Mic, group: 'learn' },
  { id: 'notes', icon: NotebookPen, group: 'learn' },
  { id: 'vocab', icon: BookMarked, group: 'learn' },
  { id: 'social', icon: MessageSquare, group: 'social' },
  { id: 'profile', icon: UserCircle2, group: 'social' },
  { id: 'admin', icon: ShieldCheck, group: 'system', adminOnly: true },
  { id: 'settings', icon: Settings, group: 'system' },
];

// Mobile bottom bar: 6 super crisp thumb-friendly tabs safe down to 320px
const MOBILE_NAV_IDS: NavTab[] = ['dashboard', 'review', 'quiz', 'notes', 'social', 'vocab'];
const MOBILE_NAV_ITEMS: NavItem[] = MOBILE_NAV_IDS.map(
  (id) => DESKTOP_NAV_ITEMS.find((i) => i.id === id)!
);

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  isOnline,
  pwa,
  dueCount,
  mistakeCount,
  notesCount,
  streak,
  user,
  syncState,
  notifications,
  unreadNotifs,
  onMarkAllNotifsRead,
  onManualSync,
  onLogout,
  children,
}) => {
  const { t } = useI18n();
  const { prefs } = useTheme();
  const isAdmin = user.role === 'admin';
  const visibleDesktopItems = DESKTOP_NAV_ITEMS.filter((i) => !i.adminOnly || isAdmin);

  const navLabel = (id: NavTab) => t.nav[id];
  const navShortLabel = (id: NavTab) => t.nav[`${id}Short` as keyof typeof t.nav];

  const wpClass =
    prefs.wallpaperId === 'grid'
      ? 'lc-wp-grid'
      : prefs.wallpaperId === 'aurora'
        ? 'lc-wp-aurora'
        : prefs.wallpaperId === 'stars'
          ? 'lc-wp-stars'
          : prefs.wallpaperId === 'hex'
            ? 'lc-wp-hex'
            : prefs.wallpaperId === 'circuit'
              ? 'lc-wp-circuit'
              : '';

  const customWpStyle: React.CSSProperties | undefined =
    prefs.wallpaperId === 'custom' && prefs.customWallpaper
      ? {
          backgroundImage: `linear-gradient(rgba(9, 9, 11, ${prefs.wallpaperDim / 100}), rgba(9, 9, 11, ${prefs.wallpaperDim / 100})), url("${prefs.customWallpaper}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
        }
      : undefined;

  return (
    <div
      style={customWpStyle}
      className={`flex min-h-screen w-full max-w-full overflow-x-clip bg-[var(--lc-bg)] text-zinc-100 ${wpClass}`}
    >
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--lc-border)] bg-[var(--lc-bg)]/90 backdrop-blur-md md:flex">
        <div className="flex h-16 items-center gap-3 border-b border-[var(--lc-border)] px-5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#18181B]"
            style={{ boxShadow: '0 0 20px -4px var(--lc-glow)' }}
          >
            <span className="font-mono text-sm font-extrabold tracking-tight text-white">
              L<span className="text-[#FF4D00]">C</span>
            </span>
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight text-white">LexiCore</div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              {t.shell.offlinePwa}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto p-3" aria-label="Ana menü">
          {(['learn', 'social', 'system'] as const).map((groupKey) => {
            const groupItems = visibleDesktopItems.filter((i) => i.group === groupKey);
            if (groupItems.length === 0) return null;
            const groupHeading =
              groupKey === 'learn'
                ? 'LEARNING'
                : groupKey === 'social'
                  ? 'COMMUNITY'
                  : 'SYSTEM';
            return (
              <div key={groupKey} className="space-y-1">
                <div className="px-3 pb-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.16em] text-zinc-600">
                  {groupHeading}
                </div>
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTab(item.id)}
                      className={`group relative flex w-full items-center justify-between rounded-xl px-3.5 py-2 text-[13px] font-medium transition ${
                        active
                          ? 'bg-[#FF4D00]/15 text-white ring-1 ring-[#FF4D00]/35'
                          : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-[#FF4D00]" />
                      )}
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 transition ${
                            active ? 'text-[#FF4D00]' : 'text-zinc-500 group-hover:text-zinc-300'
                          }`}
                        />
                        {navLabel(item.id)}
                      </span>
                      {item.id === 'review' && dueCount > 0 && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                            active ? 'bg-[#FF4D00] text-white' : 'bg-[#27272A] text-zinc-300'
                          }`}
                        >
                          {dueCount}
                        </span>
                      )}
                      {item.id === 'quiz' && mistakeCount > 0 && (
                        <span className="rounded-md bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-rose-300">
                          {mistakeCount} {t.shell.mistakesSuffix}
                        </span>
                      )}
                      {item.id === 'admin' && (
                        <span className="rounded-md bg-[#FF4D00]/20 px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold text-[#FF4D00]">
                          ADMIN
                        </span>
                      )}
                      {item.id === 'notes' && notesCount > 0 && (
                        <span className="rounded-md bg-[#27272A] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-zinc-300">
                          {notesCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-[#27272A] p-4">
          <div className="flex justify-center">
            <LanguageSwitcher compact />
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#27272A] bg-[#18181B] px-2.5 py-2">
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              title="Steam Profilimi Aç"
              className="flex min-w-0 flex-1 items-center gap-2 text-left transition hover:opacity-90"
            >
              <UserAvatar
                avatar={user.avatar}
                frame={user.avatarFrame}
                name={user.displayName || user.username}
                size="sm"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-white">
                  {user.displayName || user.username}
                </div>
                <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-zinc-400">
                  {syncState === 'syncing' ? (
                    <>
                      <RefreshCw className="h-3 w-3 animate-spin text-[#FF4D00]" />
                      {t.shell.syncing}
                    </>
                  ) : syncState === 'synced' ? (
                    <>
                      <Cloud className="h-3 w-3 text-emerald-400" />
                      {t.shell.synced}
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3 w-3 text-amber-400" />
                      {t.shell.local}
                    </>
                  )}
                </div>
              </div>
            </button>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={onManualSync}
                title={t.shell.syncTooltip}
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={onLogout}
                title={t.shell.logoutTooltip}
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#27272A] bg-[#18181B] px-3 py-2">
            <span className="flex items-center gap-2 text-xs text-zinc-400">
              <Flame className="h-4 w-4 text-[#FF4D00]" />
              {t.shell.streakTitle}
            </span>
            <span className="font-mono text-sm font-bold text-white">
              {streak} {t.shell.days}
            </span>
          </div>

          {!isOnline && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>{t.shell.offlineMode}</span>
            </div>
          )}

          {pwa.canShowInstallCTA && <InstallBanner pwa={pwa} compact />}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 max-w-full flex-1 flex-col">
        <header className="glass-bar safe-top sticky top-0 z-30 border-b border-[#27272A]/80 px-3 py-2.5 sm:px-4 md:px-8">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className="flex min-w-0 items-center gap-2 text-left md:hidden"
            >
              <UserAvatar
                avatar={user.avatar}
                frame={user.avatarFrame}
                name={user.displayName || user.username}
                size="sm"
              />
              <span className="truncate text-sm font-bold tracking-tight text-white">
                LexiCore
              </span>
            </button>

            <div className="hidden items-center gap-2.5 md:flex">
              <h1 className="text-sm font-semibold text-zinc-200">{navLabel(activeTab)}</h1>
              <span className="text-zinc-700">/</span>
              <span className="font-mono text-xs text-zinc-500">
                {user.displayName || user.username} ({user.englishLevel})
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {!isOnline && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-300 sm:px-2.5 sm:text-xs"
                >
                  <WifiOff className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden min-[380px]:inline">{t.shell.offlineShort}</span>
                </span>
              )}

              <span className="inline-flex items-center gap-1 rounded-full border border-[#27272A] bg-[#18181B] px-2 py-1 font-mono text-[11px] font-semibold text-zinc-200 md:hidden">
                <Flame className="h-3 w-3 text-[#FF4D00]" />
                {streak}
              </span>

              <div className="hidden min-[380px]:block md:hidden">
                <InstallBanner pwa={pwa} compact />
              </div>

              <NotificationBell
                unreadCount={unreadNotifs}
                items={notifications}
                onMarkAllRead={onMarkAllNotifsRead}
                onOpenSocial={() => onSelectTab('social')}
              />

              {isAdmin && (
                <button
                  type="button"
                  aria-label="Admin Panel"
                  title="Admin Panel"
                  onClick={() => onSelectTab('admin')}
                  className={`inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 font-mono text-[10.5px] font-extrabold transition ${
                    activeTab === 'admin'
                      ? 'border-[#FF4D00] bg-[#FF4D00] text-white'
                      : 'border-[#FF4D00]/45 bg-[#FF4D00]/15 text-[#FF4D00] hover:bg-[#FF4D00]/25'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Admin</span>
                </button>
              )}

              <button
                type="button"
                aria-label="Ayarlar"
                onClick={() => onSelectTab('settings')}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition md:hidden ${
                  activeTab === 'settings'
                    ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-[#FF4D00]'
                    : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
                }`}
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="pb-nav-safe mx-auto w-full min-w-0 max-w-5xl flex-1 overflow-x-clip px-3 pt-4 sm:px-4 md:px-8 md:pb-10 md:pt-7">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (6 crisp thumb-friendly tabs safe at 320px) */}
      <nav
        aria-label="Mobil alt menü"
        className="glass-bar safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-[#27272A] md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-6 px-0.5 pt-1.5">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 transition active:scale-95 ${
                  active ? 'text-[#FF4D00]' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <div className="relative">
                  <Icon className="h-[19px] w-[19px] sm:h-5 sm:w-5" />
                  {item.id === 'review' && dueCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#FF4D00] px-0.5 font-mono text-[8.5px] font-bold text-white sm:-right-2.5 sm:h-4 sm:min-w-[16px] sm:px-1 sm:text-[9px]">
                      {dueCount > 99 ? '99+' : dueCount}
                    </span>
                  )}
                  {item.id === 'quiz' && mistakeCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-rose-600 px-0.5 font-mono text-[8.5px] font-bold text-white sm:-right-2.5 sm:h-4 sm:min-w-[16px] sm:px-1 sm:text-[9px]">
                      {mistakeCount > 99 ? '99+' : mistakeCount}
                    </span>
                  )}
                </div>
                <span className="max-w-full truncate text-[9.5px] font-semibold leading-tight tracking-tight sm:text-[10px]">
                  {navShortLabel(item.id)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
